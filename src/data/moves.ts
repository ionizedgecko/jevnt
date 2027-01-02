import type { RoutinePart } from '../types';

export type MoveKind = 'varme' | 'kondisjon' | 'bevegelse' | 'tøy' | 'pust';
export interface Move {
  id: string; name: string; kind: MoveKind; cue: string;
  /** Navnet som ofte står på apparatet. */
  en?: string;
  /** Enten en klokke (`sec`) eller et antall (`reps`) som jeg teller selv. */
  sec?: number; reps?: string; unit?: string;
  /** Deles i venstre og høyre side, hver med sin egen klokke. */
  sides?: boolean;
  /** Gjøres på tredemølle, så farten kan velges. */
  speed?: boolean;
  /** Trenger et apparat, og foreslås ikke på steder uten utstyr. */
  gear?: boolean;
  /** Trinnet fra «Trinn for trinn». Byttes og fjernes der, ikke i oppvarmingen. */
  path?: boolean;
}

/** Aktiviteter under «Kondisjon» med egen forklaring. De er ikke med i oppvarmingen eller styrken. */
export const TRAPPER = { id: 'trapper', name: 'Gå trapper' };

export const MOVES: Move[] = [
  { id: 'bli-varm', gear: true, name: 'Sykkel, ellipsemaskin eller romaskin', en: 'Bike, Cross Trainer, Rower', kind: 'varme', sec: 300, cue: 'Rolig tempo der du kan snakke. Velg den leddene liker best.' },
  { id: 'sykkel', gear: true, name: 'Rolig sykkel', en: 'Bike', kind: 'varme', sec: 300, cue: 'Rolig tempo der du kan snakke.' },
  { id: 'ellipsemaskin', gear: true, name: 'Rolig ellipsemaskin', en: 'Cross Trainer', kind: 'varme', sec: 300, cue: 'Rolig tempo der du kan snakke.' },
  { id: 'romaskin', gear: true, name: 'Rolig romaskin', en: 'Rower', kind: 'varme', sec: 300, cue: 'Rolig tempo der du kan snakke. Hold løst i håndtaket.' },
  { id: 'tredemolle', gear: true, name: 'Tredemølle', en: 'Treadmill', kind: 'varme', sec: 360, speed: true, cue: 'Gå i en fart der du kan snakke.' },
  { id: 'marsj', name: 'Marsj på stedet', kind: 'varme', sec: 120, cue: 'Rolig tempo der du kan snakke. La armene svinge.' },
  { id: 'marsj-sittende', name: 'Marsj på stol', kind: 'varme', sec: 120, cue: 'Sitt på en stødig stol, og løft knærne vekselvis.' },

  { id: 'spinning', gear: true, name: 'Spinning', en: 'Indoor Bike', kind: 'kondisjon', sec: 900, cue: 'Moderat tempo. Du skal bli varm, men ikke helt tom.' },
  { id: 'rask-gange', gear: true, name: 'Rask gange på tredemølle', en: 'Treadmill', kind: 'kondisjon', sec: 900, speed: true, cue: 'Moderat tempo. Du skal bli varm, men ikke helt tom.' },

  { id: 'kneboy-fri', name: 'Knebøy uten vekt', kind: 'bevegelse', reps: '8', cue: 'Gå bare så dypt som det er behagelig.' },
  { id: 'kneboy-boks', name: 'Knebøy til boks', kind: 'bevegelse', reps: '8', cue: 'Sett deg rolig ned på boksen, og reis deg igjen.' },
  { id: 'hoftehinge', name: 'Hoftehinge uten vekt', kind: 'bevegelse', reps: '10', cue: 'Skyv hoften bakover med lang rygg og litt bøy i knærne.' },
  { id: 'seteloft', name: 'Seteløft', kind: 'bevegelse', reps: '10', cue: 'Press hælene ned, og løft hoften til kroppen er rett.' },
  { id: 'armsirkler', name: 'Armsirkler', kind: 'bevegelse', reps: '10', unit: 'hver vei', cue: 'Start med små sirkler, og gjør dem større når det kjennes bra.' },
  { id: 'skulderblad', name: 'Skulderblad frem og tilbake', kind: 'bevegelse', reps: '10', cue: 'Hold armene rolige, og la bare skulderbladene bevege seg.' },
  { id: 'ryggrotasjon', name: 'Rolig rotasjon i ryggen', kind: 'bevegelse', reps: '6', unit: 'per side', cue: 'Vri rolig fra side til side uten å presse.' },
  { id: 'veggpress', name: 'Push-ups mot vegg', kind: 'bevegelse', reps: '8', cue: 'Hold kroppen rett. Stå nærmere veggen for å gjøre det lettere.' },
  { id: 'smaledd', name: 'Ankler, håndledd og fingre', kind: 'bevegelse', sec: 30, cue: 'Små, rolige sirkler. Åpne og lukk hendene.' },

  { id: 'bakside-lar', name: 'Bakside lår, liggende', kind: 'tøy', sec: 30, sides: true, cue: 'Bruk stropp eller håndkle rundt foten. Kneet kan være litt bøyd.' },
  { id: 'hofteboyer', name: 'Hoftebøyer, stående', kind: 'tøy', sec: 30, sides: true, cue: 'Stå i utfall, stram setet, og skyv hoften rolig frem.' },
  { id: 'legg-vegg', name: 'Legg mot vegg', kind: 'tøy', sec: 30, sides: true, cue: 'Hold hælen i gulvet og kneet strakt på det bakre beinet.' },
  { id: 'bryst-dorkarm', name: 'Bryst i dørkarm', kind: 'tøy', sec: 30, cue: 'Legg underarmene mot karmen, og len deg rolig frem.' },
  { id: 'bryst-en-side', name: 'Bryst og fremside skulder', kind: 'tøy', sec: 30, sides: true, cue: 'Legg underarmen mot en vegg, og vri kroppen rolig bort.' },
  { id: 'rygg-lats', name: 'Rygg og lats mot benk', kind: 'tøy', sec: 30, cue: 'Hendene på benken. Skyv hoften bakover, og senk brystet rolig.' },
  { id: 'firetall', name: 'Sete, liggende firetall', kind: 'tøy', sec: 30, sides: true, cue: 'Legg ankelen over motsatt kne, og trekk låret rolig mot deg.' },
  { id: 'forside-lar', name: 'Forside lår, stående', kind: 'tøy', sec: 30, sides: true, cue: 'Hold i noe stødig, og før hælen mot setet uten å presse kneet.' },
  { id: 'skulder-tvers', name: 'Skulder, arm på tvers', kind: 'tøy', sec: 30, sides: true, cue: 'Før armen over brystet, og hold rett over albuen.' },
  { id: 'cat-cow', name: 'Cat-cow', kind: 'tøy', reps: '8–10', cue: 'Krum og svai ryggen rolig. Det kan også gjøres stående.' },
  { id: 'rolig-pust', name: 'Rolig pust', kind: 'pust', sec: 60, cue: 'Pust inn gjennom nesen, og la utpusten være lang.' },
];

type Lists = Partial<Record<RoutinePart, string[]>>;
const home: Lists = {
  oppvarming: ['tredemolle'], kondisjon: ['spinning'],
  toying: ['bakside-lar', 'hofteboyer', 'firetall', 'bryst-en-side', 'cat-cow', 'legg-vegg'],
};

/** Standardlistene. En liste jeg har endret selv, ligger i databasen og går foran. */
export const DEFAULT_MOVES: Record<string, Lists> = {
  'senter-a': {
    oppvarming: ['bli-varm', 'kneboy-fri', 'hoftehinge', 'armsirkler', 'ryggrotasjon', 'smaledd'],
    toying: ['bakside-lar', 'hofteboyer', 'legg-vegg', 'bryst-dorkarm', 'rygg-lats', 'rolig-pust'],
  },
  'senter-b': {
    oppvarming: ['bli-varm', 'kneboy-boks', 'seteloft', 'skulderblad', 'veggpress', 'smaledd'],
    toying: ['firetall', 'forside-lar', 'legg-vegg', 'bryst-dorkarm', 'skulder-tvers', 'rolig-pust'],
  },
  'hjemme-a': home, 'hjemme-b': home,
  'uten-a': { oppvarming: ['marsj', 'kneboy-fri', 'hoftehinge', 'armsirkler'], toying: ['hofteboyer', 'legg-vegg', 'bryst-en-side'] },
  'uten-b': { oppvarming: ['marsj', 'hoftehinge', 'skulderblad'], toying: ['forside-lar', 'bryst-en-side'] },
};
/** Så mange ganger hver tøyning gjøres som standard. */
export const DEFAULT_ROUNDS: Record<string, number> = { senter: 2 };

/** Oppvarmingen hjemme uten tredemølle. */
export const MARCH = ['marsj', 'kneboy-fri', 'hoftehinge', 'armsirkler'];
