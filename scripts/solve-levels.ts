// Runs the bot on every level and records a winning input sequence (src/levels/data/<id>.solution.json).
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { compile } from '../src/engine/sim';
import { solve, replay, rle } from '../src/engine/solver';
import { TPS } from '../src/engine/constants';

const only = process.argv[2];
for (const f of readdirSync('src/levels/data').filter(f => f.endsWith('.json') && !f.includes('solution'))) {
  const L = JSON.parse(readFileSync('src/levels/data/' + f, 'utf8'));
  if (only && L.id !== only) continue;
  const C = compile(L);
  const K = +(process.env.K || 8);
  const t0 = Date.now();
  const sol = solve(C, K);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!sol.ok) { console.log(`${L.id}: FAILED (K=${K}) maxX=${sol.maxX.toFixed(0)} / ${C.endX} (${(100 * sol.maxX / C.endX).toFixed(1)}%), nodes ${sol.nodes}, ${secs}s`); process.exitCode = 1; continue; }
  const end = replay(C, sol);
  const missed = C.objs.filter(o => o.k === 'portal' && !end.used[o.i]).map(o => `${o.t}@${Math.round(o.x)}`);
  if (missed.length) { console.log(`${L.id}: bot skipped portals: ${missed.join(', ')}`); process.exitCode = 1; }
  const dur = (end.t / TPS).toFixed(1);
  console.log(`${L.id}: OK (K=${K}) ${sol.nodes} nodes, ${secs}s, run length ${dur}s, jumps ${end.jumps}, replay done=${end.done}`);
  writeFileSync(`src/levels/data/${L.id}.solution.json`, JSON.stringify({ K, rle: rle(sol.inputs) }));
}
