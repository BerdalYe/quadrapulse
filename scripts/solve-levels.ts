// Runs the bot on every level and records winning input sequences:
//   rle      - a plain winning run
//   coinsRle - a winning run that also collects all 3 coins (proves every coin is collectible)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { compile } from '../src/engine/sim';
import { solve, replay, rle } from '../src/engine/solver';
import { TPS } from '../src/engine/constants';

const only = process.argv[2];
const K = +(process.env.K || 8);
for (const f of readdirSync('src/levels/data').filter(f => f.endsWith('.json') && !f.includes('solution') && f !== 'order.json')) {
  const L = JSON.parse(readFileSync('src/levels/data/' + f, 'utf8'));
  if (only && L.id !== only) continue;
  const C = compile(L);
  const t0 = Date.now();
  const sol = solve(C, K);
  if (!sol.ok) { console.log(`${L.id}: FAILED (K=${K}) at ${(100 * sol.maxX / C.endX).toFixed(1)}% (x=${sol.maxX.toFixed(0)}), nodes ${sol.nodes}`); process.exitCode = 1; continue; }
  const end = replay(C, sol);
  const missed = C.objs.filter(o => o.k === 'portal' && !end.used[o.i]).map(o => `${o.t}@${Math.round(o.x)}`);
  if (missed.length) { console.log(`${L.id}: bot skipped portals: ${missed.join(', ')}`); process.exitCode = 1; }
  const all = (1 << C.coinIds.length) - 1;
  const csol = solve(C, K, 4_000_000, all);
  const cend = csol.ok ? replay(C, csol) : null;
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  if (!csol.ok) {
    const coinX = C.coinIds.map(i => Math.round(C.objs[i].x));
    console.log(`${L.id}: OK but COINS FAILED (coins at x=${coinX.join(',')}) reached x=${csol.maxX.toFixed(0)}`);
    for (let i = 0; i < C.coinIds.length; i++) { const r = solve(C, K, 2_000_000, 1 << i); console.log(`   coin ${i + 1} alone: ${r.ok ? 'ok' : 'FAILED'}`); }
    process.exitCode = 1;
  }
  console.log(`${L.id}: OK (K=${K}) ${(end.t / TPS).toFixed(1)}s, jumps ${end.jumps}${cend ? `, all coins ok (${cend.coins.toString(2)})` : ''} [${secs}s]`);
  writeFileSync(`src/levels/data/${L.id}.solution.json`, JSON.stringify({ K, rle: rle(sol.inputs), coinsRle: csol.ok ? rle(csol.inputs) : null }));
}
