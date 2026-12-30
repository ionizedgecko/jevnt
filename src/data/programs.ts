import type { Routine, Targets } from '../types';

interface Item extends Targets { exerciseId: string }
export interface WorkoutDef { id: string; name: string; short: string; routines: Routine[]; items: Item[] }
export interface ProgramDef { id: string; name: string; locationId: string; workouts: WorkoutDef[] }

const t = (exerciseId: string, sets: number, min: number, max: number, restSec: number, easy: [number, number, number]): Item =>
  ({ exerciseId, sets, min, max, restSec, easySets: easy[0], easyMin: easy[1], easyMax: easy[2] });

const gymWarmup = (moves: string[]): Routine => ({
  part: 'oppvarming', title: 'Oppvarming', minutes: 8,
  items: ['5 min rolig sykkel, ellipsemaskin eller romaskin', ...moves, 'Ankler, håndledd og fingre, 30 sek'],
});
const gymStretch = (moves: string[]): Routine => ({
  part: 'toying', title: 'Tøying', minutes: 10, items: [...moves, '1 min rolig pust'],
});

const homeRoutines: Routine[] = [
  { part: 'oppvarming', title: 'Oppvarming', minutes: 6, items: ['Tredemølle 5–7 min i rolig fart'] },
  { part: 'kondisjon', title: 'Spinning', minutes: 15, items: ['Spinning 15 min, moderat'] },
  {
    part: 'toying', title: 'Tøying', minutes: 7, items: [
      'Bakside lår, 30 sek per side', 'Hoftebøyer, 30 sek per side', 'Sete og utside hofte, 20–30 sek per side',
      'Bryst og fremside skulder, 30 sek per side', 'Cat-cow eller stående ryggmobilitet, 8–10 reps',
      'Legg og ankel, 20–30 sek per side',
    ],
  },
];

const home = {
  rdl: t('rdl-stang', 3, 8, 12, 90, [2, 8, 12]),
  bridge: t('glute-bridge-stang', 3, 12, 15, 75, [2, 12, 15]),
  floor: t('floor-press', 3, 10, 15, 75, [2, 10, 15]),
  row: t('enarms-roing', 3, 10, 15, 60, [2, 10, 15]),
  press: t('skulderpress', 2, 8, 12, 75, [2, 8, 12]),
  bug: t('dead-bug', 2, 8, 12, 60, [2, 8, 12]),
  pushup: t('pushup-knestaende', 2, 5, 12, 75, [2, 5, 12]),
  squat: t('goblet-squat', 3, 8, 15, 90, [2, 8, 15]),
};

const bareRoutines: Routine[] = [
  { part: 'oppvarming', title: 'Oppvarming', minutes: 4, items: ['Marsj på stedet, 2 min', 'Rolige bevegelser for hofter, knær og skuldre'] },
  { part: 'toying', title: 'Tøying', minutes: 4, items: ['Hofte eller lår, 30 sek per side', 'Legg mot vegg, 30 sek per side', 'Bryst og fremside skulder, 30 sek per side'] },
];
/** Roing uten utstyr, og øvelsen som erstatter den når jeg har strikk. */
export const TOWEL: Item = t('handkle-roing', 3, 20, 30, 45, [2, 20, 30]);
export const BAND: Item = t('strikk-roing', 3, 10, 15, 45, [2, 10, 15]);

/** «Bare 20 min»: øvelsene, 3 minutter på å bli varm og to tøyninger på 30 sekunder. */
export const SHORT: Record<string, { exercises: string[]; warm: string; stretch: string[] }> = {
  'senter-a': { exercises: ['beinpress', 'brystpress', 'kabelroing'], warm: 'bli-varm', stretch: ['bakside-lar', 'bryst-dorkarm'] },
  'senter-b': { exercises: ['goblet-squat', 'assistert-pullup', 'manualpress'], warm: 'bli-varm', stretch: ['firetall', 'bryst-dorkarm'] },
  'hjemme-a': { exercises: ['rdl-stang', 'floor-press', 'enarms-roing'], warm: 'tredemolle', stretch: ['bakside-lar', 'bryst-en-side'] },
  'hjemme-b': { exercises: ['goblet-squat', 'enarms-roing', 'floor-press'], warm: 'tredemolle', stretch: ['firetall', 'bryst-en-side'] },
  'uten-a': { exercises: ['kneboy-stol', 'pushup-knestaende', 'skulderbladtrekk'], warm: 'marsj', stretch: ['hofteboyer', 'bryst-en-side'] },
  'uten-b': { exercises: ['utfall-stotte', 'pushup-knestaende', 'handkle-roing'], warm: 'marsj', stretch: ['forside-lar', 'bryst-en-side'] },
};
/** Øvelser som kan stå for hverandre i «Bare 20 min». */
export const SHORT_SAME: string[][] = [['pushup-vegg', 'pushup-hoy-benk', 'pushup-knestaende', 'pushup-lav-benk', 'pushup'], ['handkle-roing', 'strikk-roing']];
export const SHORT_WARM_SEC = 180, SHORT_STRETCH_SEC = 30, SHORT_REST_SEC = 60, SHORT_REST_MAX = 90, SHORT_SETS = 2;

/** «Lang økt»: øvelsene som kommer i tillegg på senteret. Andre steder blir bare tøyingen lengre. */
export const LONG: Record<string, Item[]> = {
  'senter-a': [t('larcurl', 2, 10, 15, 60, [2, 10, 15]), t('sidehev', 2, 10, 15, 60, [2, 10, 15])],
  'senter-b': [t('tahev', 2, 10, 20, 45, [2, 10, 20]), t('roing-bryststotte', 2, 8, 12, 75, [2, 8, 12])],
};
/** Så mange runder tøyes det minst i en lang økt. */
export const LONG_ROUNDS = 2;

export const PROGRAMS: ProgramDef[] = [
  {
    id: 'senter', name: 'Styrke på senter', locationId: 'senter', workouts: [
      {
        id: 'senter-a', name: 'Økt A', short: 'Grunnstyrke',
        routines: [
          gymWarmup(['Knebøy uten vekt til komfortabel dybde × 8', 'Hoftehinge uten vekt × 10', 'Armsirkler × 10 hver vei', 'Rolig rotasjon i ryggen × 6 per side']),
          gymStretch(['Bakside lår, liggende med stropp, 2 × 30 sek per side', 'Hoftebøyer, stående, 2 × 30 sek per side', 'Legg mot vegg, 2 × 30 sek per side', 'Bryst i dørkarm, 2 × 30 sek', 'Rygg og lats med hendene på benk, 2 × 30 sek']),
        ],
        items: [
          t('beinpress', 3, 6, 10, 120, [2, 10, 10]), t('rdl-manualer', 3, 6, 10, 120, [2, 10, 10]),
          t('brystpress', 3, 6, 10, 120, [2, 10, 10]), t('kabelroing', 3, 6, 10, 120, [2, 10, 10]),
          t('farmers-carry', 3, 20, 30, 75, [2, 20, 20]), t('nedtrekk', 3, 6, 10, 120, [2, 10, 10]),
        ],
      },
      {
        id: 'senter-b', name: 'Økt B', short: 'Styrke og kroppsvekt',
        routines: [
          gymWarmup(['Knebøy uten vekt til boks × 8', 'Seteløft × 10', 'Skulderblad frem og tilbake × 10', 'Push-ups mot vegg × 8']),
          gymStretch(['Sete, liggende «firetall», 2 × 30 sek per side', 'Forside lår, stående med støtte, 2 × 30 sek per side', 'Legg mot vegg, 2 × 30 sek per side', 'Bryst i dørkarm, 2 × 30 sek', 'Skulder, arm på tvers av brystet, 2 × 30 sek per side']),
        ],
        items: [
          t('goblet-squat', 3, 6, 10, 120, [2, 8, 10]), t('hip-thrust', 3, 6, 10, 120, [2, 10, 10]),
          t('manualpress', 3, 6, 10, 120, [2, 10, 10]), t('assistert-pullup', 3, 6, 10, 120, [2, 6, 8]),
          t('skulderpress-maskin', 2, 6, 10, 90, [2, 10, 10]), t('pallof', 2, 10, 10, 60, [2, 10, 10]),
        ],
      },
    ],
  },
  {
    id: 'hjemme', name: 'Hjemmetrening', locationId: 'hjemme', workouts: [
      { id: 'hjemme-a', name: 'Økt A', short: 'Markløft først', routines: homeRoutines, items: [home.rdl, home.bridge, home.floor, home.row, home.press, home.bug, home.pushup] },
      { id: 'hjemme-b', name: 'Økt B', short: 'Knebøy først', routines: homeRoutines, items: [home.squat, home.bridge, home.press, home.row, home.floor, home.bug, home.pushup] },
    ],
  },
  {
    id: 'uten', name: 'Uten utstyr', locationId: 'uten', workouts: [
      { id: 'uten-a', name: 'Økt A', short: 'Knebøy først', routines: bareRoutines, items: [
        t('kneboy-stol', 3, 8, 15, 60, [2, 8, 15]), t('pushup-knestaende', 3, 5, 12, 60, [2, 5, 12]), t('glute-bridge-gulv', 3, 10, 20, 45, [2, 10, 20]),
        t('skulderbladtrekk', 3, 8, 12, 45, [2, 8, 12]), t('dead-bug', 2, 8, 12, 45, [2, 8, 12]), t('tahev', 2, 10, 20, 45, [2, 10, 20]),
      ] },
      { id: 'uten-b', name: 'Økt B', short: 'Ett bein om gangen', routines: bareRoutines, items: [
        t('utfall-stotte', 3, 6, 12, 60, [2, 6, 12]), { ...t('pushup-hoy-benk', 3, 8, 12, 60, [2, 8, 12]), slow: true }, t('glute-bridge-ett-bein', 3, 6, 12, 45, [2, 6, 12]),
        TOWEL, t('sideplanke-kne', 2, 15, 30, 45, [2, 15, 30]), t('hoftehinge-ett-bein', 2, 6, 10, 45, [2, 6, 10]),
      ] },
    ],
  },
];
