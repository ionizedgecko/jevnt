import { expect, test } from 'vitest';
import { BAND_KEEP, BAND_KNEES, bandSafety } from './band';
import { EXERCISES } from './exercises';
import { GUIDES } from './guides';

test('alle strikkøvelsene har advarselen i den korte forklaringen og på øvelsesskjermen', () => {
  const all = EXERCISES.filter((e) => e.equipment === 'strikk'); expect(all.map((e) => e.id)).toContain('strikk-roing'); expect(all).toHaveLength(6);
  for (const e of all) { expect(GUIDES[e.id]!.steps.join(' '), e.id).toContain(BAND_KEEP); expect(bandSafety(e), e.id).toContain(BAND_KEEP); }
  expect(GUIDES['rdl-strikk']!.steps.join(' ')).toContain(BAND_KNEES); expect(bandSafety({ id: 'rdl-strikk', equipment: 'strikk' })).toContain(BAND_KNEES);
  expect(bandSafety({ id: 'goblet-squat', equipment: 'en manual' })).toBeNull();
});
