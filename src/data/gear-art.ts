import type { Drawing, Pose, Prop } from '../logic/figure';

const l = (a: number, b: number, c: number, d: number, w?: number): Prop => ({ t: 'l', p: [a, b, c, d], ...(w ? { w } : {}) });
const pil = (a: number, b: number, c: number, d: number): Prop => ({ t: 'pil', p: [a, b, c, d] });
const band = (a: number, b: number, c: number, d: number): Prop => ({ t: 'l', p: [a, b, c, d], c: 'vekt', w: 2.5 });
/** Kettlebell med håndtaket i hånden og kulen under. */
const kb = (x: number, y: number): Prop[] => [{ t: 'o', p: [x, y + 2.5, 4], c: 'vekt', ring: true }, { t: 'o', p: [x, y + 10, 5.8], c: 'vekt' }];
const stand: Pose = { hip: [60, 53], hand: [61, 53], foot: [60, 97], foot2: [57, 97] }, hinge: Pose = { hip: [47, 57], lean: 70, hand: [66, 74], foot: [58, 97], foot2: [55, 97] };
const squat: Pose = { hip: [42, 78], lean: 28, hand: [66, 62], foot: [58, 97], foot2: [55, 97] }, front: Pose = { view: 'foran', hip: [60, 53], hand: [46, 53], hand2: [74, 53], foot: [53, 97], foot2: [67, 97] };
const row: Prop[] = [{ t: 'r', p: [74, 78, 36, 5] }, l(80, 83, 80, 101), l(104, 83, 104, 101)];

/** Tegninger til øvelsene med kettlebell, strikk og justerbar benk. */
export const GEAR_ART: Record<string, Drawing> = {
  'goblet-squat-kettlebell': { base: [{ t: 'r', p: [30, 85, 22, 16] }], a: { ...stand, hand: [70, 32], over: kb(70, 32) }, b: { ...squat, over: kb(66, 62), props: [pil(22, 50, 22, 68)] } },
  'rdl-kettlebell': { a: { ...stand, hand: [66, 53], over: kb(66, 53) }, b: { ...hinge, over: kb(66, 74), props: [pil(38, 48, 24, 52)] } },
  'enarms-roing-kettlebell': { base: row, a: { hip: [46, 57], lean: 78, hand: [71, 76], hand2: [84, 76], foot: [52, 97], foot2: [38, 97], over: kb(71, 76) }, b: { hip: [46, 57], lean: 78, hand: [63, 60], hand2: [84, 76], foot: [52, 97], foot2: [38, 97], over: kb(63, 60), props: [pil(98, 66, 98, 48)] } },
  'glute-bridge-kettlebell': { a: { hip: [56, 92], lean: -90, hand: [57, 80], foot: [80, 97], over: [{ t: 'o', p: [57, 79, 5.8], c: 'vekt' }, { t: 'o', p: [57, 71, 4], c: 'vekt', ring: true }] }, b: { hip: [56, 77], lean: -121, head: -90, hand: [57, 65], foot: [80, 97], over: [{ t: 'o', p: [57, 64, 5.8], c: 'vekt' }, { t: 'o', p: [57, 56, 4], c: 'vekt', ring: true }], props: [pil(98, 86, 98, 68)] } },
  'floor-press-kettlebell': { a: { hip: [60, 93], lean: -90, hand: [44, 82], hand2: [58, 91], foot: [82, 97], over: [{ t: 'o', p: [44, 82, 3.4], c: 'vekt', ring: true }, { t: 'o', p: [52, 84, 5.8], c: 'vekt' }] }, b: { hip: [60, 93], lean: -90, hand: [33, 65], hand2: [58, 91], foot: [82, 97], over: [{ t: 'o', p: [33, 65, 3.4], c: 'vekt', ring: true }, { t: 'o', p: [41.5, 67, 5.8], c: 'vekt' }], props: [pil(60, 76, 60, 58)] } },
  'skulderpress-kettlebell': { a: { ...front, hand: [40, 17], hand2: [68, 50], elbow: -1, elbow2: -1, over: [{ t: 'o', p: [40, 17, 3.4], c: 'vekt', ring: true }, { t: 'o', p: [33, 22, 5.8], c: 'vekt' }] }, b: { ...front, hand: [47, -1], hand2: [68, 50], elbow: -1, elbow2: -1, over: [{ t: 'o', p: [47, -1, 3.4], c: 'vekt', ring: true }, { t: 'o', p: [39, 4, 5.8], c: 'vekt' }], props: [pil(20, 26, 20, 8)] } },
  'kneboy-strikk': { a: { ...stand, hand: [67, 28], over: [band(67, 28, 64, 99)] }, b: { ...squat, hand: [63, 56], over: [band(63, 56, 62, 99)], props: [pil(22, 50, 22, 68)] } },
  'rdl-strikk': { a: { ...hinge, over: [band(66, 74, 61, 99)] }, b: { ...stand, hand: [66, 53], over: [band(66, 53, 62, 99)], props: [pil(28, 52, 42, 48)] } },
  'brystpress-strikk': { a: { ...stand, foot: [66, 97], foot2: [52, 97], hand: [70, 33], over: [band(56, 32, 70, 33)] }, b: { ...stand, foot: [66, 97], foot2: [52, 97], hand: [88, 29], over: [band(56, 32, 88, 29)], props: [pil(82, 16, 98, 16)] } },
  'skulderpress-strikk': { a: { ...front, hand: [40, 19], hand2: [80, 19], elbow: -1, over: [band(40, 19, 50, 99), band(80, 19, 70, 99)] }, b: { ...front, hand: [47, -1], hand2: [73, -1], elbow: -1, over: [band(47, -1, 50, 99), band(73, -1, 70, 99)], props: [pil(100, 24, 100, 6)] } },
  'dra-fra-hverandre': { labels: ['Start, ovenfra', 'Slutt, ovenfra'], a: { view: 'ovenfra', hip: [60, 68], hand: [46, 41], hand2: [74, 41], elbow: -1, elbow2: 1, nose: true, foot: [0, 0], over: [band(46, 41, 74, 41)] }, b: { view: 'ovenfra', hip: [60, 68], hand: [18, 59], hand2: [102, 59], elbow: -1, elbow2: 1, nose: true, foot: [0, 0], over: [band(18, 59, 102, 59)], props: [pil(38, 34, 20, 44), pil(82, 34, 100, 44)] } },
  'skra-manualpress': { base: [l(70, 83, 46, 83, 5), l(50, 82, 20, 65, 5), l(50, 85, 50, 101), l(68, 85, 68, 101), l(30, 71, 30, 101)], a: { hip: [60, 76], lean: -60, hand: [46, 50], foot: [84, 97], hold: 'manualer' }, b: { hip: [60, 76], lean: -60, hand: [37, 33], foot: [84, 97], hold: 'manualer', props: [pil(66, 50, 66, 32)] } },
};
