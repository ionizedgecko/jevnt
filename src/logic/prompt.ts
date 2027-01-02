import { isBareSet, loadText } from './names';
import type { Cardio, CardioType, Equipment, Exercise, Form, Location, Session, SessionExercise, SetRow, Settings, TemplateExercise, WorkoutTemplate } from '../types';
import { exerciseFeel } from './feel';
import { num } from './format';
import { easyLeftOf, goalFor, periodPosition, sessionsThisWeek } from './plan';
import { bareAt, equipmentAt } from './place';
import { pointsFor } from './progress';
import { goalText, type Proposal } from './progression';
import { byGym } from './access';
import { bestsOf } from './records';
import { minutesBetween } from './summary';
import { loadsFor } from './weights';

/** Det jeg kan krysse av for. De fire siste er private, og er av til jeg slår dem på. */
export const PARTS = ['mål', 'program', 'økter', 'øvelse', 'rekorder', 'kondisjon', 'utstyr'] as const;
export const PRIVATE_PARTS = ['dagsform', 'vondt', 'notater'] as const;
export type Part = (typeof PARTS)[number] | (typeof PRIVATE_PARTS)[number];

export type PresetId = 'program' | 'fast' | 'alternativ' | 'sliten' | 'oppsummer' | 'eget';
export interface Preset { id: PresetId; name: string; question: (exercise: string | null) => string; parts: Part[]; weeks: Weeks; needsExercise?: boolean;
  /** Private deler som ofte trengs for et godt svar. De foreslås, men slås aldri på. */
  suggest: Part[] }
export const WEEKS = [2, 4, 8] as const;
export type Weeks = (typeof WEEKS)[number];

export const PRESETS: Preset[] = [
  { id: 'program', name: 'Vurder programmet mitt', question: () => 'Vurder programmet mitt. Passer det til målene mine, og er det noe jeg bør endre nå?', parts: ['mål', 'program', 'økter'], weeks: 4, suggest: [] },
  { id: 'fast', name: 'Jeg står fast på en øvelse', needsExercise: true, question: (e) => `Jeg står fast på ${e ?? 'en øvelse'}. Hva er den mest sannsynlige grunnen, og hva bør jeg prøve først?`, parts: ['mål', 'program', 'øvelse', 'rekorder', 'utstyr'], weeks: 8, suggest: ['vondt'] },
  { id: 'alternativ', name: 'Finn et alternativ', needsExercise: true, question: (e) => `Finn et alternativ til ${e ?? 'en øvelse'} som trener det samme og passer med utstyret jeg har.`, parts: ['mål', 'program', 'øvelse', 'utstyr'], weeks: 4, suggest: ['vondt'] },
  { id: 'sliten', name: 'Kroppen er sliten', question: () => 'Kroppen er sliten. Hvordan bør jeg trene den neste uka? Still meg høyst to spørsmål først hvis du trenger det, for eksempel om søvn eller sykdom.', parts: ['mål', 'program', 'økter', 'kondisjon'], weeks: 2, suggest: ['dagsform', 'vondt'] },
  { id: 'oppsummer', name: 'Oppsummer de siste fire ukene', question: () => 'Oppsummer de siste fire ukene. Hva går bra, og hva er det viktigste å jobbe med videre?', parts: ['mål', 'økter', 'rekorder', 'kondisjon'], weeks: 4, suggest: [] },
  { id: 'eget', name: 'Eget spørsmål', question: () => '', parts: ['mål', 'program', 'økter'], weeks: 4, suggest: [] },
];

export const PROMPT_MAX = 8000, QUESTION_MAX = 1000, GOALS_MAX = 500;
const NOTE_MAX = 200;

const WORDS: [Part, RegExp][] = [
  ['vondt', /vondt|smert|verke|skade|ledd|stiv|hoven|(?<![a-zæøå])(kne|ankel|hofte|skulder|albue|nakke)(n|en|et)?(?![a-zæøå])/i],
  ['dagsform', /sliten|slitt|trøtt|energi|dagsform|overtren|restitu/i],
  ['notater', /notat/i],
  ['kondisjon', /kondis|utholden|løp|sykl|spinn|intervall/i],
  ['utstyr', /utstyr|manual|stang|skive|hjemme/i],
  ['rekorder', /rekord|best|sterkest/i],
];
export interface Hints { formSessions: number; painSessions: number }
/** Deler som er av, men som spørsmålet ser ut til å trenge. Appen slår dem aldri på selv. */
export function missingParts(preset: Preset, question: string, on: ReadonlySet<Part>, hints: Hints): Part[] {
  const want = new Set<Part>([...preset.suggest, ...WORDS.filter(([, re]) => re.test(question)).map(([p]) => p)]);
  // Tallene kan misforstås når lette økter eller markerte øvelser ikke er forklart.
  const numbers = on.has('økter') || on.has('øvelse');
  if (numbers && hints.formSessions) want.add('dagsform');
  if (numbers && hints.painSessions) want.add('vondt');
  return [...PARTS, ...PRIVATE_PARTS].filter((p) => want.has(p) && !on.has(p));
}

export interface PromptInput {
  now: number; question: string; parts: ReadonlySet<Part>; weeks: Weeks; exerciseId: string | null;
  settings: Pick<Settings, 'weeklyGoal' | 'easySessions' | 'easyRestart' | 'easySkipped' | 'easyEnd' | 'goals'>; period: { length: number; focus: string };
  /** Stedet programmet og utstyret hentes fra. */
  place: Location; places: Pick<Location, 'id' | 'name' | 'access'>[];
  sessions: Session[]; exs: SessionExercise[]; sets: SetRow[]; exercises: Exercise[];
  workouts: WorkoutTemplate[]; templates: TemplateExercise[];
  /** Neste økt på stedet som er valgt nå. */
  next: { name: string; place: string } | null;
  /** Appens forslag til neste gang for den valgte øvelsen. */
  proposal: Proposal | null;
  /** Dagsformen jeg oppga i dag. */
  form: Form | null;
}
export interface Prompt { text: string; notes: string[] }

const date = (t: number) => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };
const clean = (t: string, max: number) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s; };
const unitOf = (e: Exercise) => (e.type === 'assistert' ? 'kg hjelp' : e.equipment === 'to manualer' ? 'kg per manual' : e.equipment === 'bære' ? 'kg per hånd' : 'kg');
/** Strikk har styrke, ikke kg. */
const load = (e: Exercise, kg: number) => (e.equipment === 'strikk' || isBareSet(e, kg) ? loadText(e, kg) : `${num(kg)} ${unitOf(e)}`);
const amountOf = (e: Exercise) => (e.type === 'distanse' ? { key: 'meters', unit: ' m' } as const : e.type === 'tid' ? { key: 'seconds', unit: ' sek' } as const : { key: 'reps', unit: '' } as const);

/** «60 kg × 10, 10, 9». Vekten skrives på nytt bare når den endres. */
function setsLine(e: Exercise, sets: SetRow[]): string {
  const { key, unit } = amountOf(e);
  const groups: { kg: number | null; n: string[] }[] = [];
  for (const s of sets) { const g = groups.at(-1); const n = num(s[key] ?? 0); if (g && g.kg === s.kg) g.n.push(n); else groups.push({ kg: s.kg, n: [n] }); }
  const reps = unit || (e.type === 'kroppsvekt' ? ' reps' : '');
  return groups.map((g) => `${g.kg === null ? '' : `${load(e, g.kg)} × `}${g.n.join(', ')}${reps}`).join('; ') + (e.perSide ? ' per side' : '');
}
const and = (list: readonly string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} og ${list.at(-1)}` : list[0] ?? '');
const goalLine = (e: Exercise, g: { sets: number; min: number; max: number }) => `${g.sets} × ${g.min === g.max ? g.min : `${g.min}–${g.max}`}${amountOf(e).unit}${e.perSide ? ' per side' : ''}`;
/** Forslaget slik appen viser det. Bygger begrunnelsen på noe privat som er av, står bare tallene. */
function proposalLine(e: Exercise, p: Proposal, has: (p: Part) => boolean): string | null {
  const hidden = (/vondt/i.test(p.reason) && !has('vondt')) || (/dagsform/i.test(p.reason) && !has('dagsform'));
  if (hidden && (p.rest || (p.kg === null && e.type !== 'kroppsvekt'))) return null;
  const split = p.kgs && p.kgs[0] !== p.kg ? p.kgs : null;
  const amounts = p.amounts.map((n, s) => (split ? `${s && split[s] === split[s - 1] ? '' : `${load(e, split[s]!)} × `}${goalText({ orMore: split[s] !== p.kg }, n)}` : goalText(p, n))).join(', ') + (amountOf(e).unit || (e.type === 'kroppsvekt' ? ' reps' : '')) + (e.perSide ? ' per side' : '');
  return `Appens forslag til neste gang: ${p.kg === null || split ? '' : `${load(e, p.kg)} × `}${amounts}${p.tempo ? ', rolig tempo' : ''}.${hidden ? '' : ` ${p.reason}`}${p.stuck ? ' Tre økter på rad uten flere reps.' : ''}`;
}
const joints = (list: string[]) => (list.length ? ` (${list.join(', ')})` : '');

export const CARDIO: Record<CardioType, string> = { rolig: 'rolig', kort: 'kort og rolig etter styrke', intervaller: 'lette intervaller', '4x4': '4 × 4 intervaller', fri: 'fri økt' };
const EQUIPMENT: Record<Equipment, string> = { maskin: 'maskiner', kabel: 'kabler', 'en manual': 'manualer', 'to manualer': 'manualer', stang: 'vektstang', assistert: 'maskin for assistert pull-up', kropp: 'kroppsvekt', bære: 'manualer', kettlebell: 'kettlebell', strikk: 'treningsstrikk' };

/** Bygger teksten. Er den for lang, kortes de eldste øktene ned først. `notes` sier hva som ble kortet. */
export function buildPrompt(i: PromptInput): Prompt {
  const has = (p: Part) => i.parts.has(p);
  const from = i.now - i.weeks * 7 * 86_400_000;
  const byId = new Map(i.exercises.map((e) => [e.id, e]));
  const placeName = new Map(i.places.map((p) => [p.id, p.name]));
  const done = i.sessions.filter((s) => s.status === 'fullført').sort((a, b) => b.startedAt - a.startedAt);
  const recent = done.filter((s) => s.startedAt >= from && s.startedAt <= i.now);
  const setsOf = new Map<string, SetRow[]>();
  for (const s of i.sets) { const list = setsOf.get(s.sessionExerciseId); if (list) list.push(s); else setsOf.set(s.sessionExerciseId, [s]); }
  const rowsOf = (id: string) => i.exs.filter((e) => e.sessionId === id).sort((a, b) => a.order - b.order).flatMap((ex) => {
    const exercise = byId.get(ex.exerciseId);
    return exercise ? [{ ex, exercise, work: (setsOf.get(ex.id) ?? []).filter((s) => s.type === 'arbeid').sort((a, b) => a.order - b.order) }] : [];
  });
  type Row = ReturnType<typeof rowsOf>[number];

  /** Tallene for én øvelse i én økt, med det private jeg har slått på. */
  const result = ({ ex, exercise, work }: Row): string => {
    const feel = exerciseFeel(work);
    const more = [
      feel, ex.tempo && 'rolig tempo',
      has('vondt') && ex.pain && `gjorde vondt${joints(ex.pain.joint ? [ex.pain.joint] : [])}${ex.skipped != null ? ', hoppet over resten' : ''}`,
      has('notater') && ex.note.trim() && `notat: «${clean(ex.note, NOTE_MAX)}»`,
    ].filter(Boolean).join(', ');
    return `${work.length ? setsLine(exercise, work) : 'ikke gjort'}${more && `. ${more[0]!.toUpperCase()}${more.slice(1)}`}`;
  };
  const formLine = (f: Form) => `energi ${f.energy}, ledd ${f.body}${has('vondt') ? `${joints(f.joints)}${f.swollen ? ', hovent eller tydelig verre' : ''}` : ''}`;
  const strength = recent.filter((s) => s.kind === undefined || s.kind === 'styrke');
  const about = (s: Session) => [
    `${date(s.startedAt)}: ${s.name}`, placeName.get(s.locationId), s.endedAt && `${minutesBetween(s.startedAt, s.endedAt)} min`, s.phase === 'rolig' && 'rolig start', s.picked ? 'bare noen øvelser, etter eget valg' : s.size && `${s.size} økt`, s.bonus && 'bonus', s.easyWeek && 'lettere uke', s.uncounted && 'teller ikke',
    has('dagsform') && s.form && `dagsform: ${formLine(s.form)}`, has('dagsform') && s.light && 'lett økt',
  ].filter(Boolean).join(', ');
  const fullSession = (s: Session) => [
    about(s), ...rowsOf(s.id).filter((r) => r.work.length || (has('vondt') && r.ex.pain)).map((r) => `- ${r.exercise.name}: ${result(r)}`),
    ...(has('notater') && s.note.trim() ? [`- Notat for økten: «${clean(s.note, NOTE_MAX)}»`] : []),
  ].join('\n');

  /** Første og siste beste sett per øvelse i øktene som ikke får plass i sin helhet. */
  const summary = (old: Session[]) => {
    const seen = new Map<string, { exercise: Exercise; n: number; first: string; last: string }>();
    for (const s of [...old].reverse()) for (const { exercise, work } of rowsOf(s.id)) {
      if (!work.length) continue;
      const { key } = amountOf(exercise), sign = exercise.type === 'assistert' ? -1 : 1;
      const top = work.reduce((a, b) => (sign * (b.kg ?? 0) > sign * (a.kg ?? 0) || (b.kg === a.kg && (b[key] ?? 0) > (a[key] ?? 0)) ? b : a));
      const text = setsLine(exercise, [top]), was = seen.get(exercise.id);
      seen.set(exercise.id, { exercise, n: (was?.n ?? 0) + 1, first: was?.first ?? text, last: text });
    }
    return [`Eldre økter, kort: ${old.length} ${old.length === 1 ? 'økt' : 'økter'} fra ${date(old.at(-1)!.startedAt)} til ${date(old[0]!.startedAt)}. Beste sett først og sist:`,
      ...[...seen.values()].map((x) => `- ${x.exercise.name}, ${x.n} ganger: ${x.first}${x.first === x.last ? '' : ` → ${x.last}`}`)].join('\n');
  };

  /** Plan, periode og neste økt er alltid med. Målene mine kan slås av. */
  const plan = () => {
    const easyNow = easyLeftOf(i.sessions, i.settings);
    const position = periodPosition(i.sessions, i.period.length);
    const own = has('mål') ? clean(i.settings.goals ?? '', GOALS_MAX) : '';
    return ['## Mål og plan', ...(own ? [`Målene mine: ${own}`] : []),
      `Ukeplan: ${i.settings.weeklyGoal} styrkeøkter i uka. Gjort denne uka: ${sessionsThisWeek(i.sessions, i.now)}.${i.next ? ` Neste økt: ${i.next.name}, ${i.next.place}.` : ''}`,
      `Perioden har ${i.period.length} økter med fokus på ${i.period.focus}, og neste er nummer ${position}.`,
      ...(easyNow ? [easyNow > easyLeftOf(i.sessions, { ...i.settings, easyRestart: null }) ? `Jeg er i rolig start på nytt: ${easyNow} økter igjen som skal kjennes lette.` : `Jeg er i rolig start: de første ${i.settings.easySessions} øktene skal kjennes lette.`] : [])].join('\n');
  };
  const program = () => ['## Program', `Sted: ${i.place.name}. Øktene går på skift.`, ...[...i.workouts].sort((a, b) => a.order - b.order).map((w) => {
    const items = i.templates.filter((t) => t.workoutId === w.id).sort((a, b) => a.order - b.order);
    return `${w.name}: ${items.flatMap((t) => { const e = byId.get(t.exerciseId); return e ? [`${e.name} ${goalLine(e, goalFor(t, 'styrke'))}, hvile ${i.place.rest?.[t.exerciseId] ?? t.restSec} sek`] : []; }).join('; ')}`;
  })].join('\n');
  const sessions = (keep: number) => {
    const shown = strength.slice(0, keep), old = strength.slice(keep);
    return [`## Styrkeøkter, siste ${i.weeks} uker, nyeste først`, ...(strength.length ? [...shown.map(fullSession), ...(old.length ? [summary(old)] : [])] : ['Ingen økter i denne tiden.'])].join('\n');
  };
  const chosen = i.exerciseId === null ? undefined : byId.get(i.exerciseId);
  const history = chosen ? strength.flatMap((s) => rowsOf(s.id).filter((r) => r.exercise.id === chosen.id && (r.work.length || (has('vondt') && r.ex.pain))).map((r) => ({ s, r }))) : [];
  const exercise = (keep: number) => {
    if (!chosen) return null;
    const target = i.templates.find((t) => t.exerciseId === chosen.id), suggested = i.proposal && proposalLine(chosen, i.proposal, has);
    return [`## Øvelsen: ${chosen.name}`, `Muskler: ${[chosen.primary, ...chosen.secondary].join(', ')}.${target ? ` Mål: ${goalLine(chosen, goalFor(target, 'styrke'))}.` : ''}`,
      ...(suggested ? [suggested] : []), ...(history.length ? [`Siste ${i.weeks} uker, nyeste først:`, ...history.slice(0, keep).map(({ s, r }) => `- ${date(s.startedAt)}${s.phase === 'rolig' ? ' (rolig start)' : ''}${has('dagsform') && s.light ? ' (lett økt)' : ''}${s.short ? ' (kort økt)' : ''}${s.easyWeek ? ' (lettere uke)' : ''}: ${result(r)}`),
        ...(history.length > keep ? [`- Eldre økter er utelatt: ${history.length - keep}`] : [])] : [`Ikke gjort de siste ${i.weeks} ukene.`])].join('\n');
  };
  const recordsFor = has('øvelse') && chosen ? [chosen] : [...new Set(strength.flatMap((s) => rowsOf(s.id).map((r) => r.exercise)))];
  const all = new Map(done.map((s) => [s.id, s]));
  const records = (keep: number) => {
    const lines = recordsFor.flatMap((e) => {
      const groups = byGym(e.equipment, pointsFor(e, i.sets, all), i.places.find((p) => p.id === 'senter')?.access), points = groups[0]?.points ?? [], bests = bestsOf(e, points);
      if (!bests.length) return [];
      const parts = bests.map((b) => ({ vekt: `tyngst ${load(e, b.value)}`, hjelp: `minst hjelp ${num(b.value)} kg`, styrke: `beregnet maks ${num(b.value)} ${unitOf(e)}`, reps: `flest reps ${num(b.value)}`, sekunder: `lengst ${num(b.value)} sek`, meter: `lengst ${num(b.value)} m` })[b.kind] + (b.kg !== null ? ` med ${load(e, b.kg)}` : '') + ` (${date(b.at)})`);
      return [`- ${e.name}: ${parts.join(', ')}${points.length === 1 ? `. Bare gjort én gang${groups.length > 1 ? ' her' : ''}` : ''}${groups.length > 1 ? '. Gjelder bare senteret jeg bruker nå, for maskinene er ulike' : ''}`];
    });
    return ['## Beste tall til nå', ...(lines.length ? lines.slice(0, keep) : ['Ingen ennå.']), ...(lines.length > keep ? [`- Flere øvelser er utelatt: ${lines.length - keep}`] : [])].join('\n');
  };
  const cardioDone = recent.flatMap((s) => (s.cardio ? [{ s, c: s.cardio as Cardio }] : []));
  const cardio = (keep: number) => ['## Kondisjon', ...(cardioDone.length ? cardioDone.slice(0, keep).map(({ s, c }) => `- ${date(s.startedAt)}: ${[`${CARDIO[c.type]}, ${c.activity}`, c.minutes !== null && `${c.minutes} min`, c.rounds !== null && `${c.rounds} runder`, c.km !== null && `${num(c.km)} km`, c.pulse !== null && `snittpuls ${c.pulse}`, c.effort !== null && `anstrengelse ${c.effort} av 10`, has('vondt') && c.worse?.length && `verre etterpå${joints(c.worse)}`, has('notater') && s.kind === 'kondisjon' && s.note.trim() && `notat: «${clean(s.note, NOTE_MAX)}»`].filter(Boolean).join(', ')}`) : [`Ingen økter de siste ${i.weeks} ukene.`]),
    ...(cardioDone.length > keep ? [`- Eldre økter er utelatt: ${cardioDone.length - keep}`] : [])].join('\n');
  const equipment = () => {
    const { barbell, dumbbells, hand, kettlebells, bands } = i.place;
    const max = (q: Equipment) => num(loadsFor(i.place, q)?.at(-1)?.kg ?? 0), plates = (p: { kg: number; count: number }[]) => p.map((x) => `${x.count} × ${num(x.kg)} kg`).join(', ');
    return ['## Utstyr', bareAt(i.place.id) ? `${i.place.name}: gulv, vegg og stødig stol${i.place.band ? ', og treningsstrikk' : ''}.` : `${i.place.name}: ${[...new Set(equipmentAt(i.place).map((q) => EQUIPMENT[q]))].join(', ')}.`,
      ...(barbell ? [`Stang ${num(barbell.bar)} kg og låser ${num(barbell.collars)} kg. Skiver: ${plates(barbell.plates)}. Høyest ${max('stang')} kg.`] : []),
      ...(dumbbells ? [`Manualhåndtak ${num(dumbbells.handle)} kg. Skiver: ${plates(dumbbells.plates)}. Høyest ${max('to manualer')} kg per manual med to, ${max('en manual')} kg med én.`] : []),
      ...(hand ? [hand.kind === 'fast' ? `Manualer med fast vekt: ${hand.list.map((x) => `${x.two ? 2 : 1} × ${num(x.kg)} kg`).join(', ')}.` : `Justerbare manualer: ${num(hand.min)}–${num(hand.max)} kg i trinn på ${num(hand.step)} kg, ${hand.two ? 'to' : 'én'}.`] : []),
      ...(kettlebells?.length ? [`Kettlebells: ${kettlebells.map(num).join(', ')} kg.`] : []),
      ...(bands?.length ? [`Strikk: ${bands.join(', ')}.`] : [])].join('\n');
  };
  const today = has('dagsform') && i.form ? `## Dagsform i dag\n${formLine(i.form)[0]!.toUpperCase()}${formLine(i.form).slice(1)}.` : null;

  const left = PRIVATE_PARTS.filter((p) => !has(p));
  const render = (keep: { sessions: number; exercise: number; cardio: number; records: number }): string => [
    'Du er en erfaren og forsiktig styrketrener. Tallene under er fra treningsappen min.\nSvar kort, høyst 250 ord: først konklusjonen, så høyst tre konkrete forslag med begrunnelse i tallene.',
    `## Spørsmålet mitt\n${i.question.trim()}`,
    `I dag er det ${date(i.now)}.`,
    left.length ? `Ikke tatt med: ${and(left)}. Spør meg hvis det betyr noe for svaret.` : null,
    today, plan(), has('øvelse') ? exercise(keep.exercise) : null, has('økter') ? sessions(keep.sessions) : null, has('rekorder') ? records(keep.records) : null,
    has('kondisjon') ? cardio(keep.cardio) : null, has('program') ? program() : null, has('utstyr') ? equipment() : null,
    ['## Slik leser du tallene', '- «60 kg × 10, 10, 9» er tre arbeidssett. Oppvarmingssett er ikke med.', '- Etter siste sett svarer jeg hvordan det kjentes. Tungt: 0–1 reps til. Passe: 2–3 til. Lett: 4 eller flere til. Mangler svaret, har jeg ikke svart.',
      ...(strength.some((s) => s.phase === 'rolig') ? ['- «Rolig start» er økter som skal være lette, med to sett.'] : []), ...(strength.some((s) => s.short) ? ['- «Kort» er en økt på 20 minutter med to sett per øvelse.'] : []),
      ...(strength.some((s) => s.easyWeek) ? ['- «Lettere uke» er planlagte økter med halvparten av settene og lavere vekt.'] : []),
      '- «kg hjelp» er hvor mye maskinen løfter for meg. Lavere tall er bedre.', '- «kg per manual» og «kg per hånd» gjelder én side.'].join('\n'),
    ['## Regler for svaret', '- Svar på norsk, og bygg på tallene over.', '- Si fra når data mangler, i stedet for å gjette. Noe kan være utelatt med vilje.', '- Ikke still diagnoser. Er noe medisinsk, be meg snakke med lege eller fysioterapeut.', '- Foreslå få endringer om gangen, og bare øvelser jeg kan gjøre.'].join('\n'),
  ].filter((x) => x !== null).join('\n\n');

  const keep = { sessions: strength.length, exercise: history.length, cardio: cardioDone.length, records: recordsFor.length };
  const start = { ...keep };
  let text = render(keep);
  // De eldste øktene kortes først, så det minst viktige av resten.
  for (const [key, min] of [['sessions', 1], ['records', 5], ['cardio', 3], ['exercise', 4], ['sessions', 0], ['records', 0], ['cardio', 0], ['exercise', 0]] as const) {
    while (text.length > PROMPT_MAX && keep[key] > min) { keep[key]--; text = render(keep); }
  }
  const notes = [
    keep.sessions < start.sessions && (has('økter') ? `De ${start.sessions - keep.sessions} eldste øktene er kortet ned til et sammendrag.` : false),
    has('kondisjon') && keep.cardio < start.cardio && 'De eldste kondisjonsøktene er utelatt.', has('øvelse') && keep.exercise < start.exercise && 'De eldste øktene for øvelsen er utelatt.', has('rekorder') && keep.records < start.records && 'Noen av de beste tallene er utelatt.',
  ].filter((x) => x !== false);
  if (text.length > PROMPT_MAX) {
    // Siste utvei: kutt i midten, så spørsmålet og reglene alltid er med.
    const rules = text.slice(text.lastIndexOf('## Slik leser du tallene')), mark = '\n(Kortet ned her.)\n\n';
    text = text.slice(0, PROMPT_MAX - rules.length - mark.length) + mark + rules;
    notes.push('Noen data er kuttet fordi teksten ble for lang.');
  }
  return { text, notes };
}
