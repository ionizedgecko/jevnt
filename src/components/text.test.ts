import { expect, test } from 'vitest';
import { proposalText } from './text';

test('forslaget til neste gang vises med vekt og reps', () => {
  const e = { type: 'vekt' as const, equipment: 'maskin' as const };
  expect(proposalText(e, { kg: 62.5, amounts: [6, 6, 6], orMore: true }, 3)).toBe('62,5 kg, 3 × 6 eller flere reps');
  expect(proposalText(e, { kg: 60, amounts: [9, 9, 8] }, 3)).toBe('60 kg, 9/9/8 reps');
  expect(proposalText(e, { kg: 60, amounts: [8, 8, 8] }, 2)).toBe('60 kg, 2 × 8 reps');
  expect(proposalText(e, { kg: null, amounts: [8, 8] }, 2)).toBe('Finn vekten selv, 2 × 8 reps');
  expect(proposalText({ type: 'tid', equipment: 'kropp', perSide: true }, { kg: null, amounts: [20, 20], tempo: true }, 2)).toBe('2 × 20 sek per side, rolig tempo');
});
