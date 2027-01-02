import type { Joint } from '../types';

export type Grade = 'litt' | 'mye';
export type JointLoad = Partial<Record<Joint, Grade>>;
/** Ledd som belastes mye, og ledd som belastes litt. */
const l = (much: string, little = ''): JointLoad => Object.fromEntries([...much.split(' ').filter(Boolean).map((j) => [j, 'mye']), ...little.split(' ').filter(Boolean).map((j) => [j, 'litt'])]) as JointLoad;

/** Hvor mye øvelsene belaster leddene. «Litt» gir bare et råd. «Mye» kan gi et bytte, se `src/logic/joints.ts`. Det er et treningsforslag, ikke et medisinsk råd. */
export const JOINT_LOAD: Record<string, JointLoad> = {
  // Bein og hofte
  beinpress: l('kne', 'hofte ankel fot rygg'), 'goblet-squat': l('kne', 'hofte ankel fot rygg albue håndledd fingre'), beinspark: l('kne'), larcurl: l('', 'kne'),
  'kneboy-stol': l('', 'kne hofte ankel fot'), 'utfall-stotte': l('kne ankel fot', 'hofte'), 'steg-opp': l('kne', 'hofte ankel fot'),
  'rdl-manualer': l('rygg hofte fingre', 'håndledd albue'), 'rdl-stang': l('rygg hofte fingre', 'håndledd albue'), 'hoftehinge-ett-bein': l('hofte ankel fot', 'rygg kne'),
  'hip-thrust': l('hofte', 'rygg'), 'glute-drive': l('hofte', 'rygg'), 'glute-bridge-stang': l('hofte', 'rygg'), 'glute-bridge': l('', 'hofte'), 'glute-bridge-gulv': l('', 'hofte'),
  'glute-bridge-ett-bein': l('hofte', 'rygg'), 'kabel-pull-through': l('hofte', 'rygg fingre håndledd'), 'hofte-ut-maskin': l('hofte'), 'beinloft-side': l('', 'hofte'),
  tahev: l('ankel fot'), 'tahev-sittende': l('', 'ankel fot'), 'ett-bein': l('ankel fot', 'kne hofte'),
  // Press
  brystpress: l('skulder albue', 'håndledd'), 'skra-brystpress': l('skulder albue', 'håndledd'), manualpress: l('skulder albue håndledd', 'fingre'), 'floor-press': l('albue håndledd', 'skulder fingre'),
  'pushup-vegg': l('', 'håndledd skulder albue'), 'pushup-hoy-benk': l('', 'håndledd skulder albue'), 'pushup-knestaende': l('håndledd skulder albue kne'), 'pushup-lav-benk': l('håndledd skulder albue'), pushup: l('håndledd skulder albue'), puteklem: l(''),
  'skulderpress-maskin': l('skulder albue', 'nakke'), skulderpress: l('skulder albue håndledd', 'nakke fingre rygg'), sidehev: l('skulder', 'nakke fingre'),
  'omvendt-flyes': l('', 'skulder nakke'), 'utrotasjon-kabel': l('', 'skulder håndledd fingre'), 'utrotasjon-side': l('', 'skulder'),
  // Trekk
  kabelroing: l('albue fingre', 'håndledd rygg skulder'), 'roing-bryststotte': l('albue fingre', 'håndledd skulder'), 'enarms-roing': l('albue fingre', 'håndledd rygg skulder'), 'strikk-roing': l('fingre', 'albue håndledd'),
  'handkle-roing': l('albue fingre håndledd', 'rygg'), skulderbladtrekk: l('', 'skulder nakke rygg'), nedtrekk: l('skulder albue fingre', 'håndledd'), 'assistert-pullup': l('skulder albue fingre', 'håndledd'),
  heng: l('skulder fingre', 'håndledd albue'), 'skulderblad-heng': l('skulder fingre', 'håndledd albue'), senkefase: l('skulder albue fingre', 'håndledd'), pullup: l('skulder albue fingre', 'håndledd'),
  // Kettlebell, strikk og justerbar benk
  'goblet-squat-kettlebell': l('kne', 'hofte ankel fot rygg albue håndledd fingre'),
  'rdl-kettlebell': l('rygg hofte fingre', 'håndledd albue'),
  'enarms-roing-kettlebell': l('albue fingre', 'rygg skulder håndledd'),
  'glute-bridge-kettlebell': l('', 'hofte'),
  'floor-press-kettlebell': l('albue håndledd', 'skulder fingre'),
  'skulderpress-kettlebell': l('skulder albue håndledd', 'nakke fingre rygg'),
  'kneboy-strikk': l('kne', 'hofte ankel fot albue håndledd fingre'),
  'rdl-strikk': l('fingre', 'rygg hofte håndledd'),
  'brystpress-strikk': l('', 'skulder albue håndledd fingre'),
  'skulderpress-strikk': l('skulder', 'albue håndledd nakke fingre'),
  'dra-fra-hverandre': l('', 'skulder albue fingre'),
  'skra-manualpress': l('skulder albue håndledd', 'fingre'),
  // Mage og grep
  'farmers-carry': l('fingre håndledd fot', 'albue ankel rygg nakke skulder'), 'statisk-hold': l('fingre håndledd', 'albue nakke'), pallof: l('', 'fingre håndledd'), 'dead-bug': l('', 'rygg'), 'sideplanke-kne': l('skulder kne', 'albue'), handklem: l('fingre', 'håndledd'),
  // Trinn for trinn
  'planke-hoy': l('', 'skulder rygg albue'),
  'planke-lav': l('', 'skulder rygg albue fot'),
  'planke-kne': l('kne', 'skulder rygg albue'),
  planke: l('skulder', 'rygg albue fot'),
  'hofteloft-pause': l('', 'hofte rygg'),
  'hofteloft-mest-ett': l('', 'hofte rygg'),
  'stol-hoy': l('', 'kne hofte'),
  'stol-mest-ett': l('kne', 'hofte ankel'),
  'stol-ett-stotte': l('kne', 'hofte ankel fot'),
  'stol-ett-hoy': l('kne', 'hofte ankel fot'),
  'stol-ett': l('kne', 'hofte ankel fot'),
  'gulv-stol': l('kne', 'hofte ankel håndledd skulder'),
  'gulv-hender': l('kne', 'hofte ankel'),
  'gulv-hand': l('kne', 'hofte ankel'),
  'gulv-uten': l('kne', 'hofte ankel'),
  'ett-bein-stotte': l('', 'ankel fot hofte'),
  'ett-bein-finger': l('ankel fot', 'kne hofte'),
};

/** Alle leddene øvelsen belaster, enten litt eller mye. */
export const LOADS: Record<string, Joint[]> = Object.fromEntries(Object.entries(JOINT_LOAD).map(([id, x]) => [id, Object.keys(x) as Joint[]]));

export const JOINTS: Joint[] = ['kne', 'hofte', 'ankel', 'fot', 'rygg', 'nakke', 'skulder', 'albue', 'håndledd', 'fingre'];

/** Hva som kan tilpasses, når forklaringen til øvelsen ikke sier noe om leddet. */
export const JOINT_TIPS: Record<Joint, string> = {
  kne: 'Gå kortere ned, og bruk lettere vekt.', hofte: 'Gjør bevegelsen kortere, og bruk lettere vekt.', ankel: 'Ha hele foten i underlaget, og hold i noe stødig.', fot: 'Bruk sko med god støtte, og ha hele foten i underlaget.',
  rygg: 'Stopp tidligere i bevegelsen, og bruk lettere vekt.', nakke: 'Senk skuldrene, og se rett frem.', skulder: 'Gå kortere, og hold albuene nærmere kroppen.', albue: 'Bruk lettere vekt og roligere tempo, og unngå å strekke armen helt ut.',
  'håndledd': 'Hold håndleddet rett, og velg et grep som kjennes godt.', fingre: 'Hold løsere, bruk et tykkere grep, eller velg lettere vekt.',
};

/** Rådene for øvelser uten vekter. */
export const BODY_TIPS: Partial<Record<Joint, string>> = {
  kne: 'Gå kortere ned, og hold i noe stødig.', hofte: 'Gjør bevegelsen kortere og roligere.', rygg: 'Stopp tidligere i bevegelsen.', albue: 'Gå kortere og roligere, og unngå å strekke armen helt ut.', fingre: 'Hold løsere, eller ta kortere hold.',
};
