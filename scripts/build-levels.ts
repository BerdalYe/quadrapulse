// Exports the level designs to JSON files in src/levels/data.
import { writeFileSync, mkdirSync } from 'node:fs';
import { designs } from '../src/levels/designs/index';

mkdirSync('src/levels/data', { recursive: true });
const order: string[] = [];
for (const d of designs) {
  const L = d();
  order.push(L.id);
  writeFileSync(`src/levels/data/${L.id}.json`, JSON.stringify(L));
  const secs = L.song.sections.reduce((a, s) => a + s.bars, 0) * 4 * 60 / L.song.bpm;
  console.log(`${L.id}: ${L.objs.length} objects, endX ${L.endX}, song ${secs.toFixed(1)} s`);
}
writeFileSync('src/levels/data/order.json', JSON.stringify(order));
