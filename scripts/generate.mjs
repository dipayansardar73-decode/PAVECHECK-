import { createServer } from 'vite';
import { writeFile, mkdir } from 'node:fs/promises';
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
});
try {
  const M = await server.ssrLoadModule('/src/model.ts'),
    E = await server.ssrLoadModule('/src/engineering.ts'),
    IO = await server.ssrLoadModule('/src/io.ts');
  const p = M.demonstration();
  await mkdir('public/data', { recursive: true });
  await writeFile('public/data/synthetic-project.json', JSON.stringify(p, null, 2));
  await writeFile('public/data/test-template.csv', IO.template);
  await writeFile(
    'public/data/complex-measurements.json',
    JSON.stringify(
      {
        schema: 1,
        description:
          'Raw laboratory input examples; calculate and attach in the workbench. Full import uses synthetic-project.json schema.',
        cbr: {
          condition: 'soaked',
          method: 'training-2.5',
          reference25: 13.44,
          reference5: 20.16,
          points: [
            { x: 0, y: 0 },
            { x: 2.5, y: 1.344 },
            { x: 5, y: 1.6128 },
          ],
        },
        proctor: [6, 8, 10, 12, 14].map((w, i) => ({
          w,
          empty: 4,
          wet: 4 + [1800, 1950, 2000, 1950, 1800][i] * (1 + w / 100) * 0.001,
          volume: 0.001,
        })),
        sieve: {
          original: 1000,
          rows: [
            { sieve: 20, mass: 0 },
            { sieve: 10, mass: 200 },
            { sieve: 4.75, mass: 300 },
            { sieve: 2.36, mass: 250 },
            { sieve: 0.075, mass: 200 },
            { sieve: null, mass: 50 },
          ],
        },
      },
      null,
      2,
    ),
  );
  await writeFile('../PaveCheck-sample-report.html', IO.report(p));
  const js = {
    moisture: E.moisture(30, 162, 150),
    density: E.density(2.09, 0.001, 10, 2000),
    sand: E.sandDensity(2, 0.5, 1500, 2.09, 10, 2000),
    proctor: E.proctor(
      [6, 8, 10, 12, 14].map((w, i) => ({
        w,
        empty: 4,
        wet: 4 + [1800, 1950, 2000, 1950, 1800][i] * (1 + w / 100) * 0.001,
        volume: 0.001,
      })),
    ),
    cbr: E.cbr(
      [
        { x: 0, y: 0 },
        { x: 2.5, y: 1.344 },
        { x: 5, y: 1.6128 },
      ],
      13.44,
      20.16,
      'training-2.5',
    ),
    shape: E.shape(1000, 180, 90),
    absorption: E.absorption(2050, 2000),
    impact: E.fines(300, 60),
    crushing: E.fines(3000, 700),
    abrasion: E.abrasion(3000, 2400),
    cube: E.cube(675, 150, 150, '2026-11-10', '2026-12-08'),
    stats: E.stats([28, 30, 32]),
  };
  await writeFile('tests/js-benchmarks.json', JSON.stringify(js, null, 2));
  console.log(
    `Generated seed ${p.seed}: ${p.lots.length} lots, ${p.tests.length} tests, ${p.ncrs.length} NCRs.`,
  );
} finally {
  await server.close();
}
