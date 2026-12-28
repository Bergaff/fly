'use strict';
const fs=require('node:fs'),path=require('node:path');
const {hash}=require('./inputs'),{execute}=require('./run'),{analyze}=require('./analyze');
process.chdir(__dirname);
const base=path.join(__dirname,'local-runs');
fs.mkdirSync(base,{recursive:true});
const cache=path.join(base,'cache-'+hash(require('./selection.json')).slice(0,16));
const data=execute('test',cache),raw=JSON.stringify(data)+'\n';
const digest=hash(raw),target='ab537551cf68043aadbaa6531578f174248b69d2de3e2acc3d5dd12e8f5c4328';
const output=fs.mkdtempSync(path.join(base,'result-'));
fs.writeFileSync(path.join(output,'results.json'),raw);
const summary=analyze(data);
fs.writeFileSync(path.join(output,'analysis.json'),JSON.stringify(summary,null,2)+'\n');
const lines=['FlyBrain 3.0', 'Node.js '+process.version, 'SHA-256 '+digest,
  digest===target?'Совпадение с опубликованным расчётом.':'Есть различия с эталоном. Проверьте версии и исходные данные.',
  ...Object.entries(summary.overall).map(([m,r])=>m+'  320 = '+r.main.score.toFixed(2)+'%   960 = '+r.stress.score.toFixed(2)+'%')];
fs.writeFileSync(path.join(output,'report.txt'),'\ufeff'+lines.join('\r\n')+'\r\n');
console.log(lines.join('\n'),output);
if(digest!==target)process.exitCode=1;
