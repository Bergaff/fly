import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';
import React from 'react';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const dataPath=path.join(root,'src/data/door-responses.json');
const sha=()=>createHash('sha256').update(readFileSync(dataPath)).digest('hex');
const data=JSON.parse(readFileSync(dataPath,'utf8'));
const dom=new JSDOM('<!doctype html><html><body></body></html>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,HTMLElement:dom.window.HTMLElement,Node:dom.window.Node});
Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});
const {render,fireEvent,cleanup}=await import('@testing-library/react');
const vite=await createServer({configFile:path.join(root,'vite.config.ts'),server:{middlewareMode:true},appType:'custom'});
after(async()=>{cleanup();dom.window.close();await vite.close()});
test('DoOR source hashes, row alignment and deterministic conversion',()=>{
 assert.equal(data.entries.length,691);assert.equal(data.units.length,78);
 const source=path.join(root,'experiments/source-data/door');for(const [name,expected] of Object.entries(data.sourceSha256))assert.equal(createHash('sha256').update(readFileSync(path.join(source,name))).digest('hex'),expected);
 const before=sha();assert.equal(before,'bc51bfcfb463573c1686e1d272974902089cb2b2a6a76e4dc867e1d9962f4331');
 execFileSync('python',['tools/build-door-data.py'],{cwd:root});assert.equal(sha(),before);
 const sample=data.entries.find(e=>e.key==='MLFHJEHSLIIPHL-UHFFFAOYSA-N');assert.equal(sample.name,'isopentyl acetate');assert.equal(sample.values[data.units.indexOf('Or22a')],0.563130817663099);assert.equal(sample.values[data.units.indexOf('ac1A')],null);
 assert.equal(data.entries.find(e=>e.key==='SFR').values[data.units.indexOf('Or1a')],0);
 assert.equal(data.entries.reduce((n,e)=>n+e.values.filter(v=>v!==null).length,0),7379);
});
test('UI filters odor, reveals missing data, compares background and never fakes other modalities',async()=>{
 const view=await vite.ssrLoadModule('/src/views/sensory-lab-view.tsx');
 const r=render(React.createElement(view.default));
 assert.ok(r.getByText('Как муха реагирует на стимулы?'));
 fireEvent.click(r.getByLabelText('Показать неизвестные'));assert.ok(r.getAllByText('Нет данных').length>0);
 fireEvent.change(r.getByLabelText('Сравнить с'),{target:{value:'SFR'}});assert.ok(r.getByText('sfr (фон)'));
 fireEvent.change(r.getByLabelText('Найти вещество'),{target:{value:'benzaldehyde'}});assert.ok(r.getByText(/Найдено: [1-9]/));
 fireEvent.click(r.getByRole('button',{name:/Картинка/}));assert.ok(r.getByText('Что известно из экспериментов'));assert.ok(r.getByText(/Исходные ряды измерений/));assert.ok(r.getByRole('heading',{name:'Природные сцены и клетки L2'}));
 fireEvent.click(r.getByRole('button',{name:/Видео/}));assert.ok(r.getByRole('heading',{name:'Движущиеся природные панорамы'}));fireEvent.change(r.getByLabelText('Исследование'),{target:{value:'1'}});assert.ok(r.getByRole('heading',{name:'Движущиеся точки и приближение'}));
 fireEvent.click(r.getByRole('button',{name:/Звук/}));assert.ok(r.getByRole('heading',{name:'Реакции слуховых нейронов на песню'}));assert.ok(r.getByText(/Аудиозаписи и временные ряды пока не подключены/));
 fireEvent.click(r.getByRole('button',{name:/Вкус/}));assert.ok(r.getByRole('heading',{name:'Сахар и горькие вещества'}));assert.ok(r.getByRole('heading',{name:'Сахароза до и после горького вещества'}));assert.ok(r.getByText('0.676440'));assert.ok(r.getByText(/Среднее: 0.3607/));assert.ok(r.getByText(/Среднее: 0.2902/));fireEvent.change(r.getByLabelText('Исследование'),{target:{value:'1'}});assert.ok(r.getByText(/Это личинки, не взрослые мухи/));
 r.unmount();
});
test('local L1 recording loads matched stimulus and fly trace with seeking',{skip:!existsSync(path.join(root,'public/local-sensory/ketkar-l1.json'))},async()=>{
 const local=JSON.parse(readFileSync(path.join(root,'public/local-sensory/ketkar-l1.json'),'utf8'));
 const original=globalThis.fetch; globalThis.fetch=async()=>({ok:true,json:async()=>local});
 try {
  const {waitFor}=await import('@testing-library/react');
  const view=await vite.ssrLoadModule('/src/views/visual-recording.tsx');
  const r=render(React.createElement(view.default));
  await waitFor(()=>assert.ok(r.getByLabelText('Время эксперимента')));
  assert.ok(r.getByText(/0% от максимума/));assert.ok(r.getByText(/0.122 ΔF\/F₀/));
  fireEvent.change(r.getByLabelText('Время эксперимента'),{target:{value:'450'}});
  assert.ok(r.getByText(/100% от максимума/));assert.ok(r.getByText(/45.0 \/ 90.0/));
  fireEvent.change(r.getByLabelText('Показать'),{target:{value:'0'}});assert.equal(r.getAllByText(/Муха 552/).length,2);
  r.unmount();
 } finally {globalThis.fetch=original}
});
