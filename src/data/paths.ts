import type { Muscle, PathId, Targets } from '../types';
import { LADDERS } from './ladders';

/** Ett trinn på en vei. Flere trinn kan bruke samme øvelse med ulike mål. */
export interface PathStep {
  key: string;
  /** Øvelsen. Trinn i kondisjon har ingen. */
  exerciseId: string | null;
  /** Navnet i listen, og i «Du klarte …». */
  name: string; did: string;
  /** Målene i økten. Øvre grense er det høyeste appen foreslår på trinnet. */
  targets: Targets;
  /** Det alle settene skal nå: reps, sekunder, meter eller minutter. */
  goal: number; goalText: string;
  /** Én rep med god kontroll er nok, én gang. */
  once?: boolean;
  /** Vekten beholdes på trinnet, så bare avstanden eller tiden øker. */
  hold?: boolean;
  /** Høyst så mange kg hjelp. */
  help?: number;
  /** Vekten følger de vanlige reglene. «mer»: to vekttrinn tyngre enn på trinnet før. */
  load?: 'vanlig' | 'mer';
  /** Krever en stang som sitter fast. */
  bar?: boolean;
  /** Bare når senteret ikke har stang. */
  noBar?: boolean;
}
export interface Path {
  id: PathId; name: string;
  /** Kort navn i linjer og knapper. */
  short: string;
  /** Høyst én vei for hver del av kroppen. */
  part: string;
  steps: PathStep[];
  /** Øvelsen trinnet kan bytte plass med, per økt. Den beste først. Finnes ingen, brukes den siste med samme muskel. */
  spots: Record<string, string[]>; muscles: Muscle[];
  /** Trinnene er også vanlige øvelser i programmet, og blir stående når veien avsluttes. */
  keep?: boolean;
  /** Kan ligge i oppvarmingen der ingen øvelse passer å bytte. */
  warm?: string[];
  cardio?: 'gange' | 'trapper';
  note?: string;
}

const t = (sets: number, min: number, max: number, restSec: number): Targets => ({ sets, min, max, restSec, easySets: Math.min(2, sets), easyMin: min, easyMax: max });
type Extra = Partial<Pick<PathStep, 'goalText' | 'did' | 'once' | 'hold' | 'help' | 'load' | 'bar' | 'noBar'>> & { side?: boolean };
const reps = (key: string, exerciseId: string, name: string, targets: Targets, goal: number, { side, ...x }: Extra = {}): PathStep => ({ key, exerciseId, name, did: name, targets, goal, goalText: `${targets.sets} × ${goal}${side ? ' per side' : ''}`, ...x });
const sek = (key: string, exerciseId: string, name: string, min: number, goal: number, { side, ...x }: Extra = {}): PathStep => ({ key, exerciseId, name, did: `${name} i ${goal} sekunder`, targets: t(2, min, goal, 45), goal, goalText: `2 × ${goal} sekunder${side ? ' per side' : ''}`, ...x });
const SIDE = { side: true }, FIRST = { once: true, goalText: 'Din første, med god kontroll' };
const ladder = (l: 'push' | 'pull', id: string) => LADDERS[l].steps.find((s) => s.id === id)!.targets;
const push = (id: string, name: string, goal = 10, x: Extra = {}) => reps(id, id, name, ladder('push', id), goal, x);
const pull = (id: string, name: string, goal: number, x: Extra = {}) => reps(id, id, name, ladder('pull', id), goal, x);
const none = t(1, 1, 1, 0);

export const PATHS: Path[] = [
  { id: 'pushup', name: 'Veien til første push-up', short: 'Push-up', part: 'Press', keep: true, muscles: ['bryst'], spots: { 'senter-a': ['brystpress', 'skra-brystpress'], 'hjemme-b': ['floor-press', 'floor-press-kettlebell', 'brystpress-strikk'] },
    note: 'Trinnet er felles for alle steder der push-ups er med.', steps: [
      push('pushup-vegg', 'push-ups mot vegg'), push('pushup-hoy-benk', 'push-ups mot høy benk'), push('pushup-knestaende', 'knestående push-ups'), push('pushup-lav-benk', 'push-ups mot lav benk'),
      { ...push('pushup', 'push-ups på gulvet', 1, { ...FIRST, did: 'din første push-up på gulvet' }), targets: { ...ladder('push', 'pushup'), min: 1, easyMin: 1 } }] },
  { id: 'pullup', name: 'Veien til første pull-up', short: 'Pull-up', part: 'Trekk', keep: true, muscles: [], spots: { 'senter-a': ['nedtrekk'], 'senter-b': ['assistert-pullup'], 'hjemme-b': ['skulderpress', 'skulderpress-kettlebell', 'skulderpress-strikk', 'sidehev'] },
    note: 'Stangen må sitte fast og tåle kroppsvekten din. Velg grepet som er best for fingre, håndledd og skuldre.', steps: [
      pull('nedtrekk', 'nedtrekk', 10, { load: 'vanlig' }), pull('assistert-pullup', 'assistert pull-up', 6, { load: 'vanlig', help: 15, goalText: '3 × 6 med 15 kg hjelp eller mindre', did: 'assistert pull-up med lite hjelp' }),
      ...[10, 5].map((kg) => ({ ...pull('assistert-pullup', `assistert pull-up med ${kg} kg hjelp`, 6, { load: 'vanlig', help: kg, noBar: true, goalText: `3 × 6 med ${kg} kg hjelp eller mindre` }), key: `assistert-${kg}` })),
      pull('heng', 'heng i stangen', 20, { bar: true, goalText: '2 × 20 sekunder', did: 'å henge i stangen i 20 sekunder' }), pull('skulderblad-heng', 'skulderblad ned i heng', 8, { bar: true }),
      pull('senkefase', 'rolig senkefase', 5, { goalText: '2 × 5, med 5 sekunder ned' }), pull('pullup', 'pull-up eller chin-up', 1, { ...FIRST, did: 'din første pull-up' })] },
  { id: 'planke', name: 'Veien til planke i ett minutt', short: 'Planke', part: 'Mage', muscles: ['mage'], spots: { 'senter-b': ['pallof', 'dead-bug'], 'hjemme-a': ['dead-bug'], 'hjemme-b': ['dead-bug'], 'uten-a': ['dead-bug'], 'uten-b': ['sideplanke-kne'] },
    note: 'Målet stopper på 60 sekunder. Lenger trenger du ikke å holde.', steps: [
      sek('hoy', 'planke-hoy', 'planke mot høy benk', 15, 30), sek('lav', 'planke-lav', 'planke mot lav benk', 15, 30), sek('kne', 'planke-kne', 'planke på knærne', 15, 30),
      sek('20', 'planke', 'planke på tærne', 10, 20), sek('40', 'planke', 'planke på tærne', 20, 40), sek('60', 'planke', 'planke på tærne', 40, 60)] },
  { id: 'hofteloft', name: 'Veien til hofteløft på ett bein', short: 'Hofteløft', part: 'Hofte', muscles: ['sete'], spots: { 'senter-b': ['hip-thrust', 'glute-drive'], 'hjemme-b': ['glute-bridge-stang', 'glute-bridge', 'glute-bridge-kettlebell', 'glute-bridge-gulv'], 'uten-a': ['glute-bridge-gulv'], 'uten-b': ['glute-bridge-ett-bein'] }, steps: [
    reps('to', 'glute-bridge-gulv', 'hofteløft på to bein', t(3, 8, 15, 45), 15), reps('pause', 'hofteloft-pause', 'hofteløft med pause på toppen', t(3, 6, 12, 45), 12),
    reps('mest', 'hofteloft-mest-ett', 'hofteløft med mest vekt på ett bein', t(2, 5, 10, 45), 10, SIDE), reps('ett', 'glute-bridge-ett-bein', 'hofteløft på ett bein', t(2, 5, 10, 45), 10, SIDE)] },
  { id: 'stol', name: 'Veien til å reise seg fra stol på ett bein', short: 'Stol på ett bein', part: 'Knebøy', muscles: ['forside lår'], spots: { 'senter-b': ['goblet-squat'], 'hjemme-b': ['goblet-squat', 'goblet-squat-kettlebell', 'kneboy-strikk'], 'uten-a': ['kneboy-stol'], 'uten-b': ['utfall-stotte'] }, steps: [
    reps('hoy', 'stol-hoy', 'å reise seg fra høy stol', t(3, 5, 10, 60), 10), reps('vanlig', 'kneboy-stol', 'å reise seg fra vanlig stol', t(3, 5, 10, 60), 10), reps('mest', 'stol-mest-ett', 'å reise seg med mest vekt på ett bein', t(2, 4, 8, 60), 8, SIDE),
    reps('stotte', 'stol-ett-stotte', 'å reise seg på ett bein med støtte', t(2, 2, 5, 60), 5, SIDE), reps('ett-hoy', 'stol-ett-hoy', 'å reise seg på ett bein fra høy stol', t(2, 2, 5, 60), 5, SIDE), reps('ett', 'stol-ett', 'å reise seg på ett bein', t(2, 2, 5, 60), 5, SIDE)] },
  { id: 'gulv', name: 'Veien ned på gulvet og opp igjen', short: 'Ned på gulvet og opp', part: 'Knebøy', muscles: ['forside lår'], spots: { 'senter-b': ['goblet-squat'], 'hjemme-b': ['goblet-squat', 'goblet-squat-kettlebell', 'kneboy-strikk'], 'uten-b': ['utfall-stotte'] }, steps: [
    reps('stol', 'gulv-stol', 'å komme ned og opp med stol', t(2, 2, 4, 60), 4), reps('hender', 'gulv-hender', 'å komme ned og opp med begge hendene på kneet', t(2, 2, 4, 60), 4),
    reps('hand', 'gulv-hand', 'å komme ned og opp med én hånd lett på kneet', t(2, 2, 4, 60), 4), reps('uten', 'gulv-uten', 'å komme ned og opp uten støtte', t(2, 2, 4, 60), 4)] },
  { id: 'balanse', name: 'Veien til å stå støtt på ett bein', short: 'Ett bein', part: 'Balanse', muscles: ['legger'], spots: { 'uten-a': ['tahev', 'tahev-sittende'] }, warm: ['senter', 'hjemme'],
    note: 'Ha alltid noe stødig å gripe i innen rekkevidde. Å ta tak teller ikke mot deg.', steps: [
      sek('stotte', 'ett-bein-stotte', 'å stå på ett bein med støtte', 15, 30, SIDE), sek('finger', 'ett-bein-finger', 'å stå på ett bein med en fingertupp', 15, 30, SIDE),
      sek('10', 'ett-bein', 'å stå på ett bein', 5, 10, SIDE), sek('20', 'ett-bein', 'å stå på ett bein', 10, 20, SIDE), sek('30', 'ett-bein', 'å stå på ett bein', 20, 30, SIDE)] },
  { id: 'poser', name: 'Veien til tunge handleposer', short: 'Handleposer', part: 'Mage', muscles: ['mage'], spots: { 'senter-a': ['farmers-carry', 'statisk-hold'], 'hjemme-a': ['dead-bug'] },
    note: 'Krever to manualer, kettlebells eller andre vekter med håndtak.', steps: [
      { ...sek('sta', 'statisk-hold', 'å stå med vekt', 15, 30, { hold: true }) }, reps('10', 'farmers-carry', 'å gå 10 meter med vekt', t(3, 5, 10, 75), 10, { hold: true, goalText: '3 × 10 meter' }),
      reps('20', 'farmers-carry', 'å gå 20 meter med vekt', t(3, 10, 20, 75), 20, { hold: true, goalText: '3 × 20 meter' }), reps('30', 'farmers-carry', 'å gå 30 meter med vekt', t(3, 15, 30, 75), 30, { hold: true, goalText: '3 × 30 meter' }),
      reps('tyngre', 'farmers-carry', 'å gå 30 meter med tyngre vekt', t(3, 15, 30, 75), 30, { load: 'mer', goalText: '3 × 30 meter med to vekttrinn mer' })] },
  { id: 'gange', name: 'Veien til å gå i 30 minutter', short: 'Gå i 30 minutter', part: 'Gange', muscles: [], spots: {}, cardio: 'gange', note: 'Startes fra «Kondisjon». Alle turene teller i ukemålet for kondisjon, også de korte.',
    steps: [5, 10, 15, 20, 25, 30].map((m) => ({ key: `${m}`, exerciseId: null, name: `gå i ${m} minutter`, did: `å gå i ${m} minutter`, targets: none, goal: m, goalText: `${m} minutter` })) },
  { id: 'trapper', name: 'Veien opp trappene uten pause', short: 'Trapper', part: 'Trapper', muscles: [], spots: {}, cardio: 'trapper', note: 'Startes fra «Kondisjon». Bruk en trapp med rekkverk og godt lys.',
    steps: ([['rekkverk', 'én etasje med rekkverk'], ['1', 'én etasje'], ['2', 'to etasjer'], ['3', 'tre etasjer']] as const).map(([key, name]) => ({ key, exerciseId: null, name, did: `${name} uten pause`, targets: none, goal: 1, goalText: 'Uten pause' })) },
];
export const pathOf = (id: PathId): Path => PATHS.find((p) => p.id === id)!;
/** Så mange veier kan jeg følge samtidig. */
export const MOST_PATHS = 3;
/** Øvelser som bare finnes som trinn. Appen foreslår dem aldri i stedet for en annen. */
export const PATH_ONLY = ['planke-hoy', 'planke-lav', 'planke-kne', 'planke', 'hofteloft-pause', 'hofteloft-mest-ett', 'stol-hoy', 'stol-mest-ett', 'stol-ett-stotte', 'stol-ett-hoy', 'stol-ett', 'gulv-stol', 'gulv-hender', 'gulv-hand', 'gulv-uten', 'ett-bein-stotte', 'ett-bein-finger'];
/** Målene for en øvelse som bare finnes som trinn. */
export const pathTargets = (exerciseId: string): Targets | undefined => (PATH_ONLY.includes(exerciseId) ? PATHS.flatMap((p) => p.steps).find((s) => s.exerciseId === exerciseId)?.targets : undefined);
