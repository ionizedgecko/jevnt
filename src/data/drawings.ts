import type { Drawing, Pose, Prop } from '../logic/figure';

const l = (a: number, b: number, c: number, d: number, w?: number): Prop => ({ t: 'l', p: [a, b, c, d], ...(w ? { w } : {}) });
const tynn = (a: number, b: number, c: number, d: number): Prop => ({ t: 'l', p: [a, b, c, d], c: 'tynn' });
const r = (a: number, b: number, c: number, d: number): Prop => ({ t: 'r', p: [a, b, c, d] });
const o = (a: number, b: number, c: number, ring = true): Prop => ({ t: 'o', p: [a, b, c], ring });
const pil = (a: number, b: number, c: number, d: number): Prop => ({ t: 'pil', p: [a, b, c, d] });

const stand: Pose = { hip: [60, 53], hand: [61, 53], foot: [60, 97], foot2: [57, 97] };
const hinge: Pose = { hip: [47, 57], lean: 70, hand: [66, 74], foot: [58, 97], foot2: [55, 97] };
const squat: Pose = { hip: [43, 78], lean: 28, hand: [82, 54], foot: [58, 97], foot2: [55, 97] };
const front: Pose = { view: 'foran', hip: [60, 53], hand: [46, 53], hand2: [74, 53], foot: [53, 97], foot2: [67, 97] };
const bridgeLow: Pose = { hip: [56, 92], lean: -90, hand: [57, 82], foot: [80, 97] };
const bridgeHigh: Pose = { hip: [56, 77], lean: -121, head: -90, hand: [57, 67], foot: [80, 97] };
const seat = [r(40, 78, 22, 5), l(37, 80, 34, 38, 5), l(50, 83, 50, 101)];
const bench = [r(20, 77, 46, 5), l(26, 82, 26, 101), l(60, 82, 60, 101)];
const treadmill = [l(16, 101, 96, 101, 6), l(94, 100, 100, 46), l(92, 48, 102, 44)];
const bike = [o(88, 84, 13), l(46, 60, 58, 86), l(40, 58, 53, 58, 5), l(58, 86, 88, 84), l(80, 50, 86, 74), l(76, 48, 84, 48), l(40, 101, 100, 101, 4)];
const wall = [l(98, -8, 98, 101, 5)];
const cable = [r(104, 20, 10, 81)];

const cycling: Drawing = {
  base: bike, labels: null,
  a: { hip: [47, 52], lean: 35, hand: [79, 46], foot: [65, 90], foot2: [51, 80] },
  b: { hip: [47, 52], lean: 35, hand: [79, 46], foot: [51, 80], foot2: [65, 90] },
};
const walking: Drawing = {
  base: treadmill, labels: null,
  a: { hip: [52, 53], lean: 3, hand: [64, 48], hand2: [42, 50], foot: [38, 94], toe: 35, foot2: [66, 96] },
  b: { hip: [52, 53], lean: 3, hand: [42, 50], hand2: [64, 48], foot: [66, 96], foot2: [38, 94], toe2: 35 },
};

const elliptical: Drawing = {
  base: [o(92, 84, 13), l(20, 101, 106, 101, 4), l(82, 84, 78, 26)], labels: null,
  a: { hip: [52, 48], lean: 4, hand: [76, 34], hand2: [66, 36], foot: [64, 86], foot2: [40, 88], props: [l(34, 92, 92, 92)] },
  b: { hip: [52, 48], lean: 4, hand: [66, 36], hand2: [76, 34], foot: [40, 88], foot2: [64, 86], props: [l(34, 92, 92, 92)] },
};
const seatBox = [r(30, 85, 22, 16)];

/** Øvelser der en tegning ble utydelig. De har bare tekst. */
export const TEXT_ONLY = ['firetall', 'pushup-vegg', 'pushup-hoy-benk', 'pushup-lav-benk', 'pushup', 'heng', 'skulderblad-heng', 'senkefase', 'pullup',
  // Tegningene er laget, men venter på godkjenning.
  'kneboy-stol', 'glute-bridge-gulv', 'skulderbladtrekk', 'tahev', 'tahev-sittende', 'utfall-stotte', 'glute-bridge-ett-bein', 'handkle-roing', 'strikk-roing', 'sideplanke-kne', 'hoftehinge-ett-bein', 'puteklem', 'beinloft-side', 'marsj', 'marsj-sittende'];

/** Egne tegninger, laget for appen. Nøkkelen er øvelsens id. */
export const DRAWINGS: Record<string, Drawing> = {
  beinpress: {
    base: [r(34, 86, 24, 5), l(38, 88, 24, 46, 5), l(46, 91, 46, 101), l(46, 98, 104, 98)],
    a: { hip: [46, 80], lean: -20, hand: [48, 77], foot: [73, 72], toe: -80, props: [l(79, 50, 76, 82, 5)] },
    b: { hip: [46, 80], lean: -20, hand: [48, 77], foot: [88, 72], toe: -80, props: [l(94, 50, 91, 82, 5), pil(80, 40, 98, 40)] },
  },
  'rdl-manualer': { a: { ...stand, hold: 'manualer', hand: [62, 53] }, b: { ...hinge, hold: 'manualer', props: [pil(38, 48, 24, 52)] } },
  'rdl-stang': { a: { ...stand, hold: 'stang', hand: [64, 53] }, b: { ...hinge, hold: 'stang', props: [pil(38, 48, 24, 52)] } },
  hoftehinge: { a: { ...stand, hand: [63, 48] }, b: { ...hinge, hand: [56, 50], elbow: 1, props: [pil(38, 48, 24, 52)] } },
  brystpress: {
    base: seat,
    a: { hip: [48, 72], lean: -5, hand: [60, 49], foot: [68, 97], props: [l(61, 40, 61, 58, 4), l(61, 58, 84, 80)] },
    b: { hip: [48, 72], lean: -5, hand: [73, 47], foot: [68, 97], props: [l(74, 38, 74, 56, 4), l(74, 56, 84, 80), pil(62, 32, 78, 32)] },
  },
  kabelroing: {
    base: [r(24, 87, 36, 5), l(30, 92, 30, 101), l(54, 92, 54, 101), l(84, 68, 84, 94, 5), ...cable],
    a: { hip: [40, 80], lean: 8, hand: [71, 60], foot: [78, 84], toe: -80, props: [tynn(71, 60, 104, 62)] },
    b: { hip: [40, 80], lean: -3, hand: [49, 66], foot: [78, 84], toe: -80, props: [tynn(49, 66, 104, 62), pil(72, 48, 56, 48)] },
  },
  'farmers-carry': {
    labels: ['Steg 1', 'Steg 2'],
    a: { hip: [46, 53], hold: 'manualer', hand: [48, 53], hand2: [45, 53], foot: [58, 96], foot2: [34, 93], toe2: 35 },
    b: { hip: [70, 53], hold: 'manualer', hand: [72, 53], hand2: [69, 53], foot: [58, 93], toe: 35, foot2: [82, 96], props: [pil(86, 14, 104, 14)] },
  },
  'statisk-hold': { labels: ['Løft', 'Hold'], a: { ...squat, hip: [46, 74], lean: 42, hand: [66, 80], hold: 'manualer' }, b: { ...stand, hand: [62, 53], hold: 'manualer' } },
  nedtrekk: {
    base: [r(46, 78, 28, 5), l(60, 83, 60, 101), l(20, -9, 100, -9)],
    a: { view: 'foran', hip: [60, 74], thigh: 8, hand: [39, 20], hand2: [81, 20], elbow: -1, foot: [50, 97], foot2: [70, 97], props: [l(28, 20, 92, 20, 3), tynn(60, 20, 60, -9)] },
    b: { view: 'foran', hip: [60, 74], thigh: 8, hand: [38, 51], hand2: [82, 51], elbow: -1, foot: [50, 97], foot2: [70, 97], props: [tynn(60, 26, 60, -9), pil(106, 22, 106, 44)], over: [l(28, 51, 92, 51, 3)] },
  },
  'goblet-squat': {
    base: seatBox,
    a: { ...stand, hand: [70, 34], hold: 'manual' }, b: { ...squat, hip: [42, 78], hand: [66, 62], hold: 'manual', props: [pil(22, 50, 22, 68)] },
  },
  'kneboy-fri': { a: stand, b: { ...squat, props: [pil(24, 52, 24, 70)] } },
  'kneboy-boks': { base: seatBox, a: stand, b: { ...squat, hip: [40, 79], props: [pil(22, 50, 22, 68)] } },
  'hip-thrust': {
    base: [r(14, 74, 18, 27)],
    a: { hip: [56, 86], lean: -58, hand: [57, 77], foot: [84, 97], hold: 'stang' },
    b: { hip: [58, 68], lean: -90, head: -80, hand: [59, 58], foot: [84, 97], hold: 'stang', props: [pil(98, 78, 98, 60)] },
  },
  'glute-drive': {
    base: [r(12, 70, 20, 31), l(100, 101, 100, 60), l(100, 60, 68, 52)],
    a: { hip: [56, 86], lean: -58, hand: [46, 84], foot: [84, 97], props: [o(59, 76, 5, false), l(68, 52, 59, 76)] },
    b: { hip: [58, 68], lean: -90, head: -80, hand: [46, 76], foot: [84, 97], props: [o(60, 58, 5, false), l(68, 52, 60, 58), pil(110, 78, 110, 60)] },
  },
  'glute-bridge-stang': { a: { ...bridgeLow, hold: 'stang' }, b: { ...bridgeHigh, hold: 'stang', props: [pil(98, 86, 98, 68)] } },
  'glute-bridge': { a: { ...bridgeLow, hold: 'manual' }, b: { ...bridgeHigh, hold: 'manual', props: [pil(98, 86, 98, 68)] } },
  seteloft: { a: { ...bridgeLow, hand: [57, 95] }, b: { ...bridgeHigh, hand: [61, 95], props: [pil(98, 86, 98, 68)] } },
  manualpress: {
    base: bench,
    a: { hip: [60, 71], lean: -90, hand: [38, 59], foot: [76, 97], hold: 'manualer' },
    b: { hip: [60, 71], lean: -90, hand: [33, 43], foot: [76, 97], hold: 'manualer', props: [pil(56, 56, 56, 38)] },
  },
  'floor-press': {
    a: { hip: [60, 93], lean: -90, hand: [40, 80], foot: [82, 97], hold: 'manualer' },
    b: { hip: [60, 93], lean: -90, hand: [33, 65], foot: [82, 97], hold: 'manualer', props: [pil(56, 74, 56, 56)] },
  },
  'assistert-pullup': {
    base: [l(20, 101, 20, 9), l(100, 101, 100, 9), l(20, 9, 100, 9, 4)],
    a: { view: 'foran', hip: [60, 65], hand: [42, 10], hand2: [78, 10], elbow: -1, foot: [55, 88], foot2: [65, 88], shin: 2, toe: 90, props: [r(42, 91, 36, 5), l(60, 96, 60, 101)] },
    b: { view: 'foran', hip: [60, 42], hand: [42, 10], hand2: [78, 10], elbow: -1, foot: [55, 65], foot2: [65, 65], shin: 2, toe: 90, props: [r(42, 68, 36, 5), l(60, 73, 60, 101), pil(90, 62, 90, 38)] },
  },
  'skulderpress-maskin': {
    base: [r(46, 78, 28, 5), l(60, 83, 60, 101), l(24, 101, 24, 30), l(96, 101, 96, 30)],
    a: { view: 'foran', hip: [60, 74], thigh: 8, hand: [39, 38], hand2: [81, 38], elbow: -1, foot: [50, 97], foot2: [70, 97], props: [l(24, 38, 44, 38, 4), l(96, 38, 76, 38, 4)] },
    b: { view: 'foran', hip: [60, 74], thigh: 8, hand: [44, 19], hand2: [76, 19], elbow: -1, foot: [50, 97], foot2: [70, 97], props: [l(24, 19, 48, 19, 4), l(96, 19, 72, 19, 4), pil(108, 40, 108, 22)] },
  },
  skulderpress: {
    a: { ...front, hand: [40, 17], hand2: [80, 17], elbow: -1, hold: 'manualer' },
    b: { ...front, hand: [47, -1], hand2: [73, -1], elbow: -1, hold: 'manualer', props: [pil(100, 24, 100, 6)] },
  },
  sidehev: { a: { ...front, hold: 'manualer' }, b: { ...front, hand: [23, 27], hand2: [97, 27], hold: 'manualer', props: [pil(106, 50, 110, 34)] } },
  pallof: {
    base: [r(4, 10, 9, 80)], labels: ['Start, ovenfra', 'Slutt, ovenfra'],
    a: { view: 'ovenfra', hip: [66, 66], hand: [63, 57], hand2: [69, 57], elbow: 1, elbow2: -1, nose: true, foot: [0, 0], props: [tynn(13, 57, 63, 57)] },
    b: { view: 'ovenfra', hip: [66, 66], hand: [63, 41], hand2: [69, 41], nose: true, foot: [0, 0], props: [tynn(13, 57, 63, 41), pil(94, 58, 94, 38)] },
  },
  'enarms-roing': {
    base: [r(74, 78, 36, 5), l(80, 83, 80, 101), l(104, 83, 104, 101)],
    a: { hip: [46, 57], lean: 78, hand: [71, 79], hand2: [84, 76], foot: [52, 97], foot2: [38, 97], hold: 'manual' },
    b: { hip: [46, 57], lean: 78, hand: [63, 62], hand2: [84, 76], foot: [52, 97], foot2: [38, 97], hold: 'manual', props: [pil(98, 66, 98, 48)] },
  },
  'dead-bug': {
    a: { hip: [60, 92], lean: -90, hand: [34, 64], hand2: [31, 64], foot: [81, 71], toe: -60, foot2: [79, 71] },
    b: { hip: [60, 92], lean: -90, hand: [34, 64], hand2: [6, 84], foot: [102, 86], toe: -60, foot2: [79, 71], props: [pil(92, 66, 108, 72), pil(22, 62, 8, 70)] },
  },
  'pushup-knestaende': {
    a: { hip: [66, 82], lean: -62, hand: [38, 97], elbow: -1, foot: [104, 91], toe: -40, knee: 1 },
    b: { hip: [66, 85], lean: -80, hand: [38, 97], elbow: -1, foot: [104, 88], toe: -40, knee: 1, props: [pil(56, 50, 56, 68)] },
  },
  'kabel-pull-through': {
    base: [r(4, 20, 10, 81)],
    a: { ...hinge, hip: [52, 57], hand: [58, 74], foot: [64, 97], foot2: [60, 97], props: [tynn(14, 88, 58, 74)] },
    b: { ...stand, hip: [66, 53], hand: [70, 52], foot: [66, 97], foot2: [62, 97], props: [tynn(14, 88, 70, 53), pil(84, 58, 98, 54)] },
  },
  'roing-bryststotte': {
    base: [r(38, 80, 22, 5), l(49, 85, 49, 101), l(61, 46, 60, 66, 6), l(60, 66, 74, 101)],
    a: { hip: [48, 74], lean: 6, hand: [79, 53], foot: [64, 97], props: [l(80, 44, 80, 62, 4), l(80, 62, 96, 101)] },
    b: { hip: [48, 74], lean: 6, hand: [58, 59], foot: [64, 97], props: [l(66, 48, 66, 66, 4), l(66, 66, 96, 101), pil(84, 36, 68, 36)] },
  },

  // Oppvarming
  sykkel: cycling, 
  'bli-varm': { labels: ['Sykkel', 'Ellipsemaskin'], a: { ...cycling.a, props: bike }, b: { ...elliptical.a, props: [...elliptical.base!, ...elliptical.a.props!] } },
  spinning: cycling, tredemolle: walking, 'rask-gange': walking,
  ellipsemaskin: elliptical,
  romaskin: {
    base: [l(14, 94, 100, 94, 4), o(100, 78, 11), l(84, 74, 80, 94, 4), l(18, 94, 18, 101), l(96, 94, 96, 101)],
    a: { hip: [54, 84], lean: 20, hand: [88, 64], foot: [77, 86], toe: -60, props: [r(46, 90, 14, 3), tynn(88, 64, 100, 74)] },
    b: { hip: [36, 84], lean: -14, hand: [40, 68], foot: [77, 86], toe: -60, props: [r(28, 90, 14, 3), tynn(40, 68, 100, 74), pil(70, 46, 52, 46)] },
  },
  armsirkler: {
    labels: ['Små sirkler', 'Større sirkler'],
    a: { ...front, hand: [22, 25], hand2: [98, 25], props: [{ t: 'o', p: [22, 25, 7], c: 'pil', ring: true }, { t: 'o', p: [98, 25, 7], c: 'pil', ring: true }] },
    b: { ...front, hand: [22, 25], hand2: [98, 25], props: [{ t: 'o', p: [20, 25, 14], c: 'pil', ring: true }, { t: 'o', p: [100, 25, 14], c: 'pil', ring: true }] },
  },
  skulderblad: {
    labels: ['Bakover, ovenfra', 'Fremover, ovenfra'],
    a: { view: 'ovenfra', hip: [60, 62], slide: 5, nose: true, hand: [45, 38], hand2: [75, 38], foot: [0, 0], props: [tynn(28, 38, 92, 38), pil(30, 48, 30, 64), pil(90, 48, 90, 64)] },
    b: { view: 'ovenfra', hip: [60, 62], slide: -6, nose: true, hand: [45, 27], hand2: [75, 27], foot: [0, 0], props: [tynn(28, 38, 92, 38), pil(30, 64, 30, 48), pil(90, 64, 90, 48)] },
  },
  ryggrotasjon: {
    labels: ['Den ene siden, ovenfra', 'Den andre, ovenfra'],
    a: { view: 'ovenfra', hip: [60, 56], turn: -35, hand: [50, 40], hand2: [58, 36], foot: [0, 0], props: [pil(84, 74, 90, 58)] },
    b: { view: 'ovenfra', hip: [60, 56], turn: 35, hand: [62, 36], hand2: [70, 40], foot: [0, 0], props: [pil(36, 74, 30, 58)] },
  },
  veggpress: {
    base: wall,
    a: { hip: [58, 54], lean: 13, hand: [92, 32], foot: [48, 97], foot2: [46, 97] },
    b: { hip: [65, 57], lean: 24, hand: [92, 35], foot: [48, 97], foot2: [46, 97], props: [pil(52, 16, 68, 20)] },
  },
  smaledd: {
    labels: ['Sirkler med håndleddet', 'Åpne og lukk hånden'],
    a: { view: 'hånd', hip: [0, 0], hand: [0, 0], foot: [0, 0], props: [{ t: 'hånd', p: [60, 38, 1.4] }, { t: 'o', p: [60, 68, 19], c: 'pil', ring: true }, pil(73, 54, 80, 65)] },
    b: { view: 'hånd', hip: [0, 0], hand: [0, 0], foot: [0, 0], props: [{ t: 'hånd', p: [30, 48, 1] }, { t: 'hånd', p: [92, 48, 1], closed: true }, pil(53, 44, 71, 44)] },
  },

  // Tøying
  'bakside-lar': {
    a: { hip: [58, 93], lean: -90, hand: [48, 76], foot: [76, 66], toe: -120, foot2: [101, 96], toe2: -70, props: [tynn(48, 76, 76, 66)] },
    b: { hip: [58, 93], lean: -90, hand: [44, 72], foot: [64, 50], toe: -150, foot2: [101, 96], toe2: -70, mark: ['lår'], props: [tynn(44, 72, 64, 50), pil(84, 56, 72, 42)] },
  },
  hofteboyer: {
    a: { hip: [53, 58], hand: [58, 57], foot: [74, 97], foot2: [34, 95], toe2: 35 },
    b: { hip: [62, 65], lean: -5, hand: [70, 62], foot: [76, 97], foot2: [30, 95], toe2: 45, mark: ['hofte bak'], props: [pil(74, 48, 90, 50)] },
  },
  'legg-vegg': {
    base: wall,
    a: { hip: [66, 53], lean: 6, hand: [92, 34], foot: [68, 97], foot2: [64, 97] },
    b: { hip: [60, 62], lean: 16, hand: [92, 38], foot: [76, 97], foot2: [32, 97], mark: ['legg bak'], props: [pil(40, 58, 40, 76)] },
  },
  'bryst-dorkarm': {
    base: [l(29, -8, 29, 101, 5), l(91, -8, 91, 101, 5), l(29, -8, 91, -8, 5)], labels: ['Start', 'Ett steg frem'],
    a: { ...front, hand: [35, 13], hand2: [85, 13], elbow: -1 },
    b: { ...front, hip: [60, 57], thigh: 21, shin: 20, hand: [35, 13], hand2: [85, 13], elbow: -1, foot: [50, 98], foot2: [68, 95], mark: ['bryst'] },
  },
  'bryst-en-side': {
    base: [l(26, 0, 26, 96, 6)], labels: ['Start, ovenfra', 'Slutt, ovenfra'],
    a: { view: 'ovenfra', hip: [62, 60], nose: true, hand: [33, 46], elbow: -1, hand2: [82, 46], elbow2: 1, foot: [0, 0] },
    b: { view: 'ovenfra', hip: [58, 62], turn: 38, nose: true, hand: [33, 46], elbow: -1, hand2: [84, 62], elbow2: 1, foot: [0, 0], mark: ['brystside'], props: [pil(74, 34, 90, 46)] },
  },
  'rygg-lats': {
    base: [r(86, 56, 28, 5), l(92, 61, 92, 101), l(108, 61, 108, 101)],
    a: { hip: [58, 54], lean: 30, hand: [91, 53], foot: [60, 97], foot2: [56, 97] },
    b: { hip: [38, 56], lean: 80, head: 92, hand: [91, 53], foot: [46, 97], foot2: [42, 97], mark: ['rygg'], props: [pil(32, 40, 18, 44)] },
  },
  'forside-lar': {
    base: wall,
    a: { ...stand, hip: [66, 53], hand: [66, 53], hand2: [92, 32], foot: [66, 97], foot2: [64, 97] },
    b: { ...stand, hip: [66, 53], hand: [53, 52], hand2: [92, 32], foot: [52, 60], toe: -150, foot2: [66, 97], toe2: 0, mark: ['lår'], props: [pil(34, 78, 40, 62)] },
  },
  'skulder-tvers': {
    a: { ...front, hand: [24, 30], hand2: [74, 53], mark: ['arm'] },
    b: { ...front, hand: [79.5, 29], elbow: 1, hand2: [66, 35], elbow2: 1, mark: ['arm'], props: [pil(98, 20, 82, 24)] },
  },
  'cat-cow': {
    labels: ['Svai', 'Krum'],
    a: { hip: [44, 73], lean: 82, head: 60, arch: 6, hand: [73, 97], foot: [22, 96], toe: 170, props: [pil(58, 44, 58, 58)] },
    b: { hip: [44, 73], lean: 82, head: 135, arch: -9, hand: [73, 97], foot: [22, 96], toe: 170, props: [pil(58, 50, 58, 36)] },
  },
  'rolig-pust': {
    labels: ['Pust inn', 'Pust ut'],
    a: { hip: [62, 92], lean: -90, hand: [59, 85], foot: [86, 97], props: [pil(48, 72, 48, 56)] },
    b: { hip: [62, 92], lean: -90, hand: [59, 88], foot: [86, 97], props: [pil(48, 56, 48, 72)] },
  },
};
