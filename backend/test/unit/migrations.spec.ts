import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `prisma migrate deploy` runs migration folders in the order of their names as text. Numbered folders only run in
 * number order if every number has the same width: "10_x" sorts before "2_y" (that happened until v20).
 */
describe('migration folders', () => {
  const dirs = readdirSync(join(__dirname, '../../prisma/migrations'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  it('are named NN_name', () => {
    expect(dirs.filter((d) => !/^\d{2}_[a-z0-9_]+$/.test(d))).toEqual([]);
  });

  it('run in number order, numbered 00, 01, 02 … without gaps or repeats', () => {
    const byText = [...dirs].sort();
    expect(byText.map((d) => parseInt(d, 10))).toEqual(byText.map((_, i) => i));
  });
});
