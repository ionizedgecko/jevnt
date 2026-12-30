import { expect, it } from 'vitest';

const files = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts'], { query: '?raw', import: 'default', eager: true });

it('lover aldri bedring, lindring eller behandling i noen tekst', () => {
  expect(Object.keys(files).length).toBeGreaterThan(50);
  for (const [file, text] of Object.entries(files)) {
    if (file.endsWith('/about.ts')) continue;
    expect(text.match(/lindre\w*|helbred\w*|kurere\w*|behandle\w*|behandling\w*|smertefri\w*|forebygge\w*|rehabiliter\w*|sunnere|friskere|bli frisk/gi), file).toBeNull();
  }
});
