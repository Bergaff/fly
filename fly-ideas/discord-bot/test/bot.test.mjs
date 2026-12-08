import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runArena } from '../arena.mjs';
import { commands } from '../commands.mjs';
import { createStore, shouldReact } from '../storage.mjs';

test('arena uses real model and is deterministic', () => {
 const a = runArena('obstacle'); assert.deepEqual(a, runArena('obstacle')); assert.equal(a.goalReached,true); assert.equal(a.tick,128); assert.equal(a.adapter,'visual-reflex-graph-adapter-v3');
 assert.equal(runArena('food').goalReached,true); assert.throws(()=>runArena('bad'));
});
test('reactions are opt-in, rate limited and never respond to bots or DMs', () => {
 const base={enabled:true,bot:false,guild:'guild',channelId:'channel',lastAt:1000,now:601000,random:.1};
 assert.equal(shouldReact(base),true);
 for (const override of [{enabled:false},{bot:true},{guild:null},{now:600999},{random:.2}]) assert.equal(shouldReact({...base,...override}),false);
});
test('state persists and malformed data fails closed', () => {
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fly-bot-')), file=path.join(dir,'state.json');
 try { const store=createStore(file); store.data.channels['1:2']={enabled:true,lastAt:123}; store.save(); assert.equal(createStore(file).data.channels['1:2'].lastAt,123); fs.writeFileSync(file,'bad'); assert.throws(()=>createStore(file),/Не удалось прочитать/); }
 finally { fs.rmSync(dir,{recursive:true,force:true}); }
});
test('registered commands and reaction permissions', () => {
 assert.deepEqual(commands.map(c=>c.name), ['fly','fly-reactions']);
 assert.equal(commands[1].dm_permission,false); assert.equal(commands[1].default_member_permissions,'32');
 assert.deepEqual(commands[0].options.map(x=>x.name), ['status','feed','play','trace','help']);
});
