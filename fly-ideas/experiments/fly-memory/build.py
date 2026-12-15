"""Embed the compact seed-17 character generator and the key memory offline."""
import base64
import json
from pathlib import Path
import sys
import torch
from language import Model, HERE


def pack_model(checkpoint):
    saved=torch.load(checkpoint,map_location='cpu',weights_only=True)
    assert saved['kind']=='fly' and saved['seed']==17
    model=Model('fly',17)
    assert torch.equal(model.proj,saved['model']['proj'])
    model.load_state_dict(saved['model'])
    packed={}
    with torch.no_grad():
        for name,param in model.named_parameters():
            mat=param.view(param.shape[0],-1) if param.ndim==2 else param.view(1,-1)
            scale=mat.abs().amax(dim=1,keepdim=True).clamp(min=1e-10)/127
            q=(mat/scale).round().clamp(-127,127)
            mat.copy_(q*scale)
            packed[name]=dict(width=mat.shape[1],scale=scale.flatten().tolist(),
                              data=base64.b64encode((q+128).byte().numpy().tobytes()).decode())
    vocab=''.join(map(chr,saved['vocab']))
    return dict(vocab=vocab,weights=packed),model.eval()


def build(path,out):
    pack,_=pack_model(path)
    def read(name):
        return (HERE/name).read_text(encoding='utf8')
    content=read('demo.template.html')
    bundle='\n'.join(read(x) for x in ('topology.js','memory.js','predict.js'))
    content=content.replace('/*SCRIPTS*/',bundle)
    content=content.replace('/*GRAPH*/',read('graph.json').strip())
    content=content.replace('/*WEIGHTS*/',json.dumps(pack,separators=(',',':')))
    out.write_text(content,encoding='utf8')


if __name__=='__main__':
    build(Path(sys.argv[1]),Path(sys.argv[2]))
