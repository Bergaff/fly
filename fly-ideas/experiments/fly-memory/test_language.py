import json
from pathlib import Path
import subprocess
import unittest
import torch
from language import Model, KINDS, HERE
from build import pack_model
import os

torch.set_num_threads(1)


class TestLanguage(unittest.TestCase):
    def test_causal(self):
        for kind in KINDS:
            model=Model(kind,17).eval()
            x=torch.randint(0,65,(2,64))
            y=x.clone()
            y[:,29:]=(x[:,29:]+1)%65
            with torch.no_grad():
                torch.testing.assert_close(model(x)[:,:29],model(y)[:,:29],atol=1e-5,rtol=1e-5)

    def test_same_trainable_initialization(self):
        torch.manual_seed(17)
        a=Model('fly',17)
        torch.manual_seed(17)
        b=Model('shuffle',17)
        self.assertFalse(torch.equal(a.proj,b.proj))
        for p,q in zip(a.parameters(),b.parameters(),strict=True):
            self.assertTrue(torch.equal(p,q))

    @unittest.skipUnless(os.getenv('CHECKPOINT'),'Set CHECKPOINT for JS parity')
    def test_inference(self):
        pack,model=pack_model(Path(os.environ['CHECKPOINT']))
        samples=['R','ROMEO:\nWhat is','A'*64]
        script="""
const {CharacterModel}=require('./predict');
const {topology}=require('./topology');
const [pack,inputs]=JSON.parse(require('fs').readFileSync(0,'utf8'));
const model=new CharacterModel(pack,topology(require('./graph.json')));
console.log(JSON.stringify(inputs.map(x=>Array.from(model.logits(x)))));
"""
        result=json.loads(subprocess.check_output(['node','-e',script],cwd=HERE,
                          input=json.dumps([pack,samples]).encode()))
        with torch.no_grad():
            for sample,actual in zip(samples,result):
                ids=torch.tensor([[pack['vocab'].index(c) for c in sample]])
                torch.testing.assert_close(model(ids)[0,-1],torch.tensor(actual),atol=.0001,rtol=.0001)


if __name__=='__main__':
    unittest.main()
