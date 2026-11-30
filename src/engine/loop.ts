// Fixed-timestep accumulator: physics always advances in 1/240 s steps, whatever the display refresh rate.
import { DT } from './constants';
import type { Sim } from './sim';

/** Advance `sim` by real time `dt`; returns the leftover accumulator (0..DT) for render interpolation. */
export function advance(sim: Sim, acc: number, dt: number, input: () => boolean): number {
  acc += Math.min(dt, 0.1); // never try to catch up more than 0.1 s after a stall
  while (acc >= DT - 1e-9) {
    sim.step(input());
    acc -= DT;
    if (sim.dead || sim.done) break;
  }
  return Math.max(0, acc);
}
