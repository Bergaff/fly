'use strict';
// Deterministic Mulberry32. Each encoder has its own stream.
function random32(seed) {
  return () => {
    seed = seed + 0x6d2b79f5 | 0;
    let x = Math.imul(seed ^ seed >>> 15, seed | 1);
    x ^= x + Math.imul(x ^ x >>> 7, x | 61);
    return ((x ^ x >>> 14) >>> 0) / 4294967296;
  };
}

function topology(parts, swapSeed = null) {
  const rand = random32(swapSeed);
  let columns = 0, swaps = 0, common = 0;
  const rows = [];
  for (const {alpn, inputs} of parts) {
    const m = inputs.map(r => r.slice());
    if (swapSeed !== null) {
      const pairs = m.flatMap((r,i) => r.map((_,j) => [i,j]));
      const pick = () => pairs[Math.floor(rand()*pairs.length)];
      for (let t=0; t<20*pairs.length; t++) {
        const [i,a] = pick(), [j,b] = pick();
        const u=m[i][a], v=m[j][b];
        if (m[i].includes(v) || m[j].includes(u)) continue;
        m[i][a]=v; m[j][b]=u;
        swaps++;
      }
    }
    m.forEach((r,i) => {
      common += r.filter(v => inputs[i].includes(v)).length;
      rows.push(r.sort((a,b)=>a-b).map(v => columns+v));
    });
    columns+=alpn.length;
  }
  return {columns, rows, swaps, common};
}
if (typeof module !== 'undefined') {
  module.exports = {random32,topology};
  if (require.main===module) console.log(JSON.stringify(topology(
    require('./graph.json'),process.argv[2]===undefined ? null : Number(process.argv[2]))));
}
