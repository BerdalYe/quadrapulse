// Beatability bot: depth-first search over hold/release decisions every K physics steps,
// using the real Sim. A solution is a list of inputs (one per decision) that reaches the end.
import { Sim, type Compiled } from './sim';

export interface Solution { ok: boolean; K: number; inputs: number[]; maxX: number; nodes: number }

/** mustCoins: bitmask of coins that the winning run has to collect (coin i = i-th coin by x). */
export function solve(C: Compiled, K = 8, maxNodes = 3_000_000, mustCoins = 0): Solution {
  const root = new Sim(C);
  const coinX = C.coinIds.map(i => C.objs[i].x);
  const missedCoin = (s: Sim) => {
    if (!mustCoins) return false;
    const px = s.players[0].x;
    for (let i = 0; i < coinX.length; i++) if ((mustCoins >> i) & 1 && !((s.coins >> i) & 1) && px > coinX[i] + 45) return true;
    return false;
  };
  const visited = new Set<string>();
  const stack: { s: Sim; tried: number }[] = [{ s: root, tried: 0 }];
  const path: number[] = [];
  let nodes = 0, maxX = 0;
  while (stack.length) {
    const top = stack[stack.length - 1];
    if (top.tried >= 2) { stack.pop(); path.pop(); continue; }
    if (nodes > maxNodes) break;
    const pref = top.s.hold ? 1 : 0;
    const inp = top.tried === 0 ? pref : 1 - pref;
    top.tried++;
    const s = top.s.clone();
    let ok = true;
    for (let k = 0; k < K; k++) {
      s.step(inp);
      if (s.dead) { ok = false; break; }
      if (s.done) {
        if ((s.coins & mustCoins) !== mustCoins) { ok = false; break; }
        path.push(inp); return { ok: true, K, inputs: path.slice(), maxX: C.endX, nodes };
      }
    }
    nodes++;
    const p = s.players[0], p2 = s.players[1];
    if (p.x > maxX) maxX = p.x;
    if (!ok || missedCoin(s)) continue;
    let key = s.coins + ':' + s.t + '|' + Math.round(p.y) + '|' + Math.round(p.vy * 4) + '|' + p.mode + p.flip + (p.ground ? 1 : 0) +
      (s.hold ? 1 : 0) + (s.token ? 1 : 0) + (p.boost ? 1 : 0) + (p.dash ? 1 : 0) + s.speed + (p.mini ? 1 : 0);
    if (p2) key += '|' + Math.round(p2.y) + '|' + Math.round(p2.vy * 4) + p2.flip + (p2.ground ? 1 : 0);
    if (visited.has(key)) continue;
    visited.add(key);
    path.push(inp);
    stack.push({ s, tried: 0 });
  }
  return { ok: false, K, inputs: [], maxX, nodes };
}

/** Run recorded inputs; returns the final Sim (check .done / .dead). */
export function replay(C: Compiled, sol: { K: number; inputs: number[] }): Sim {
  const s = new Sim(C);
  for (const inp of sol.inputs) {
    for (let k = 0; k < sol.K; k++) { s.step(inp); if (s.dead || s.done) return s; }
  }
  // after the last recorded input keep releasing until the end (or death)
  let guard = 0;
  while (!s.dead && !s.done && guard++ < 240 * 30) s.step(0);
  return s;
}

/** Compress inputs to run-lengths [value, count, value, count...] for compact JSON. */
export function rle(inputs: number[]): number[] {
  const out: number[] = [];
  for (const v of inputs) {
    if (out.length && out[out.length - 2] === v) out[out.length - 1]++;
    else out.push(v, 1);
  }
  return out;
}
export function unrle(r: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < r.length; i += 2) for (let k = 0; k < r[i + 1]; k++) out.push(r[i]);
  return out;
}
