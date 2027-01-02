import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { cap, cardioFacts, nextEasyText } from '../../components/cardio';
import { CardioFields } from '../../components/CardioFields';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { NoteField } from '../../components/NoteField';
import { dayText, proposalText, recordText, recordValue, setText } from '../../components/text';
import { patchCardio } from '../../db/cardio';
import { db } from '../../db/db';
import { nextTime } from '../../db/next';
import { backupDue } from '../../db/queries';
import { pastCardio } from '../../logic/cardio';
import { byGym } from '../../logic/access';
import { patchSession, sessionExercises, withTrueNames } from '../../db/sessions';
import { pathOf } from '../../data/paths';
import { stepAt } from '../../logic/paths';
import { isStrength, phaseOf } from '../../logic/plan';
import { feelOf } from '../../logic/feel';

import { pointsFor } from '../../logic/progress';
import { periodsOf } from '../../logic/periods';
import { recordsIn } from '../../logic/records';
import { liftedKg, minutesBetween } from '../../logic/summary';
import type { Exercise } from '../../types';
import { DeleteSheet } from '../rediger/DeleteSheet';

const PART = { oppvarming: 'Oppvarming', kondisjon: 'Kondisjon', toying: 'Tøying' };

async function load(id: string, fromHistory: boolean) {
  const found = await db.sessions.get(id);
  if (!found) return null;
  const s = (await withTrueNames([found]))[0]!;
  const [exs, sets, steps, loc] = await Promise.all([
    sessionExercises(id), db.sets.where('sessionId').equals(id).sortBy('order'), db.routineSteps.where('sessionId').equals(id).sortBy('createdAt'), db.locations.get(s.locationId),
  ]);
  const exercises = (await db.exercises.bulkGet(exs.map((e) => e.exerciseId))) as Exercise[];
  const workouts = loc ? await db.workoutTemplates.where('programId').equals(loc.programId).sortBy('order') : [];
  // Rekordene regnes ut på nytt hver gang, så de alltid stemmer med settene som finnes.
  const unique = [...new Map(exercises.map((e) => [e.id, e])).values()];
  const [history, all] = await Promise.all([
    Promise.all(unique.map((e) => db.sets.where('[exerciseId+completedAt]').between([e.id, 0], [e.id, Infinity]).toArray())), unique.length || s.cardio ? db.sessions.toArray() : [],
  ]);
  const byId = new Map(all.map((x) => [x.id, x]));
  const access = (await db.locations.get('senter'))?.access;
  const results = unique.map((exercise, i) => {
    const groups = byGym(exercise.equipment, pointsFor(exercise, history[i]!, byId), access);
    return { exercise, ...recordsIn(exercise, groups.find((g) => g.points.some((p) => p.sessionId === id))?.points ?? [], id) };
  });
  // Bare økter til og med denne, så forslaget passer til da økten ble gjort.
  const easy = s.cardio && s.status === 'fullført' ? nextEasyText(pastCardio(all.filter((x) => x.startedAt <= s.startedAt))) : null;
  // Var dette den siste økten i perioden, kan jeg se gjennomgangen med en gang.
  const length = (await db.trainingBlocks.orderBy('start').last())?.length ?? 16;
  const ended = s.status === 'fullført' ? periodsOf(all, length).find((p) => p.finished && p.sessions.some((x) => x.id === id) && p.lastAt === s.startedAt)?.number : undefined;
  // Bare rett etter økten. Senere kan nyere økter ha endret forslaget.
  const did = exs.map((e, i) => ({ e, x: exercises[i]! })).filter(({ e }, i) => (e.pain || sets.some((t) => t.sessionExerciseId === e.id && t.type === 'arbeid')) && !exs.slice(i + 1).some((o) => o.exerciseId === e.exerciseId && sets.some((t) => t.sessionExerciseId === o.id)));
  const proposals = !fromHistory && loc && isStrength(s) && s.status === 'fullført' ? await nextTime(s, did.map((d) => d.e), did.map((d) => d.x), loc, all) : null;
  // Rolig start gjelder neste økt så lenge den ikke er ferdig, også når denne økten hadde for få øvelser.
  const settings = await db.settings.get('app'), easyNext = !fromHistory && !!settings && phaseOf(await db.sessions.toArray(), settings) === 'rolig';
  return { easyNext, backup: !fromHistory && await backupDue(), proposals, ended, easy, results, s, exs, exercises, sets, steps, loc, next: workouts[loc?.nextIndex ?? 0] };
}

/** Vises rett etter økten, og når en økt åpnes fra historikken. */
export function Oppsummering({ id, fromHistory }: { id: string; fromHistory: boolean }) {
  const v = useLive(() => load(id, fromHistory), [id, fromHistory]);
  const [remove, setRemove] = useState(false);
  if (v === undefined) return null;
  if (v === null) return <main><h1>Fant ikke økten</h1><button onClick={() => go('fremgang')}>Til Fremgang</button></main>;
  const { s, exs, exercises, sets, steps } = v;
  const records = v.results.filter((r) => r.records.length);
  const firsts = v.results.filter((r) => r.first).map((r) => r.exercise.name);
  const total = sets.reduce((sum, x) => sum + liftedKg(x, exercises[exs.findIndex((e) => e.id === x.sessionExerciseId)]!), 0);
  const strength = isStrength(s), { cardio } = s, only = s.kind === 'kondisjon';
  const moves = [...new Map(steps.filter((x) => x.key && x.status === 'fullført').map((x) => [x.name, x])).values()];
  const count = (name: string) => steps.filter((x) => x.key && x.name === name && x.status === 'fullført').length;
  // Bare det jeg har gjort, vises.
  const parts = (['oppvarming', 'kondisjon', 'toying'] as const).flatMap((p) => {
    return steps.some((x) => x.part === p && x.status === 'fullført') ? [PART[p].toLowerCase()] : [];
  });
  const work = sets.filter((x) => x.type === 'arbeid').length;
  return (
    <>
      <main>
        {fromHistory && <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>}
        <div>
          <h1>{fromHistory ? s.name : strength || only ? 'Økten er lagret' : 'Tøyingen er lagret'}{s.editedAt && <> <span class="tag">Endret</span></>}</h1>
          <p class="soft body">{fromHistory || (!strength && !only) ? '' : `${s.name}, `}{dayText(s.startedAt)}, {v.loc?.name}{s.uncounted ? ', teller ikke' : s.bonus ? ', bonusøkt' : ''}{strength && s.phase === 'rolig' ? ', rolig start' : ''}{s.easyWeek ? ', lettere uke' : ''}{s.late ? ', lagt inn i etterkant' : ''}</p>
        </div>
        {strength && !fromHistory && s.few && s.phase === 'rolig' && !s.uncounted && <p class="notice" role="status">Den teller i uka. Rolig start fortsetter neste gang.</p>}
        {v.ended !== undefined && <button class="item notice" onClick={() => go(`gjennomgang/${v.ended}`)}><span>Periode {v.ended} er ferdig<span class="sub">Se gjennomgangen</span></span><Icon name="hoyre" small /></button>}
        <section class="stats">
          <div><b>{only ? cardio?.minutes ?? '–' : s.endedAt ? minutesBetween(s.startedAt, s.endedAt) : '–'}</b><span class="muted small">minutter</span></div>
          {strength ? (
            <>
              <div><b>{work}</b><span class="muted small">arbeidssett</span></div>
              <div><b class="nowrap">{Math.round(total).toLocaleString('nb-NO')}</b><span class="muted small">kg løftet</span></div>
            </>
          ) : only ? cardio && (
            <>
              {cardio.rounds !== null && <div><b>{cardio.rounds}</b><span class="muted small">runder</span></div>}
              <div><b class="word">{cap(cardio.activity)}</b><span class="muted small">aktivitet</span></div>
            </>
          ) : <div><b>{moves.length}</b><span class="muted small">øvelser</span></div>}
        </section>
        {!!s.pathNotes?.length && <section class="notice stack" aria-label="Trinn for trinn">{s.pathNotes.map((t) => <p key={t}>{t}</p>)}</section>}
        {cardio && (
          <>
            {cardio.stairs && (
              <section class="stack"><h2>Gikk du uten pause?</h2><p class="soft body">{cap(stepAt(pathOf('trapper'), cardio.stairs.step)?.name ?? '')}</p>
                <div class="segments" role="group" aria-label="Uten pause">{[true, false].map((ok) => <button key={String(ok)} aria-pressed={cardio.stairs!.ok === ok} onClick={() => patchCardio(id, { stairs: { ...cardio.stairs!, ok } }, fromHistory)}>{ok ? 'Ja' : 'Nei'}</button>)}</div>
              </section>
            )}
            {!only && <div><h2>Kondisjon</h2><p class="soft body">{cardioFacts(cardio)}, {cardio.minutes} min</p></div>}
            <CardioFields cardio={cardio} minutes={!only} onChange={(p) => patchCardio(id, p, fromHistory)} />
            {v.easy && !fromHistory && <p class="notice" role="status">{v.easy}</p>}
          </>
        )}
        {(records.length > 0 || firsts.length > 0) && (
          <section class="stack records">
            <h2>{records.length ? 'Rekorder' : 'Utgangspunkt'}</h2>
            {records.length > 0 && (
              <ul class="list">
                {records.map(({ exercise, records: mine }) => (
                  <li key={exercise.id}>
                    <strong><Name>{exercise.name}</Name></strong>
                    {mine.map((r) => {
                      const t = recordText(exercise, r, r.value);
                      return <div key={r.kind} class="row between"><span class="soft small">{t.label}</span><span class="right"><b class="nowrap">{t.value}</b> <span class="muted small nowrap">før {recordValue(exercise, r, r.previous)}</span></span></div>;
                    })}
                  </li>
                ))}
              </ul>
            )}
            {firsts.length > 0 && <p class="small muted">{records.length ? 'Utgangspunkt' : 'Første gang'}: {firsts.join(', ')}. Neste gang ser du om du har slått dagens tall.</p>}
          </section>
        )}
        {!only && <ul class="list end">
          {!strength && moves.map((m) => <li key={m.id} class="row between"><span><Name>{m.name}</Name></span><span class="muted nowrap">{m.sec ? `${count(m.name)} × ${m.sec} sek` : `${m.reps} reps`}</span></li>)}
          {exs.map((e, i) => {
            const mine = sets.filter((x) => x.sessionExerciseId === e.id), next = v.proposals?.get(e.id);
            if (!mine.length && !e.pain && !e.note) return null;
            return (
              <li key={e.id}>
                <span><Name>{exercises[i]!.name}</Name></span>
                {mine.length > 0 && <div class="muted small">{mine.map((x) => `${x.type === 'oppvarming' ? 'oppv. ' : x.type === 'dropp' ? 'dropp ' : ''}${setText(x, exercises[i]!)}${feelOf(x) ? ` (${feelOf(x)})` : ''}`).join(', ')}</div>}
                {e.pain && <div class="warn small">Gjorde vondt{e.pain.joint ? `: ${e.pain.joint}` : ''}</div>}
                {e.note && <div class="soft small">Notat: {e.note}</div>}
                {next && <div class="next-time"><div><span class="good">Neste gang:</span> {next.proposal.rest ? 'la øvelsen hvile' : proposalText(exercises[i]!, next.proposal, next.sets)}</div><div class="muted small">{next.proposal.reason.replaceAll(' %', '\u00a0%')}{next.proposal.stuck ? ' Øvelsen står stille, så du får velge hva du vil gjøre.' : ''}</div></div>}
              </li>
            );
          })}
        </ul>}
        {v.proposals && v.proposals.size > 0 && <p class="small muted">Forslagene justeres hvis dagsformen er dårlig eller det går lang tid. Du kan alltid endre dem.</p>}
        {strength && parts.length > 0 && <p class="small muted">Også gjort: {parts.length > 1 ? `${parts.slice(0, -1).join(', ')} og ${parts.at(-1)}` : parts[0]}</p>}
        <section class="stack">
          {!only && <h2>Hvordan var {strength ? 'økten' : 'tøyingen'}?</h2>}
          {!only && <div class="row" role="group" aria-label="Vurdering fra 1, dårlig, til 5, veldig bra">
            {[1, 2, 3, 4, 5].map((n) => <button key={n} class="grow" aria-pressed={s.rating === n} onClick={() => patchSession(id, { rating: s.rating === n ? null : n })}>{n}</button>)}
          </div>}
          {!only && <p class="small muted">1 er dårlig, 5 er veldig bra. Valgfritt.</p>}
          <NoteField key={id} label="Notat" rows={2} value={s.note} onSave={(note) => patchSession(id, { note })} />
        </section>
        {v.backup && <button class="item notice" onClick={() => go('mer')}><span>Ta en sikkerhetskopi<span class="sub">Det er gått ti økter eller mer siden sist.</span></span><Icon name="hoyre" small /></button>}
        {fromHistory && (
          <div class="stack">
            <button class="wide" onClick={() => go(`rediger/${id}`)}>Rett økten</button>
            <button class="plain warn wide" onClick={() => setRemove(true)}>Slett økten</button>
          </div>
        )}
      </main>
      {remove && <DeleteSheet session={s} onClose={() => setRemove(false)} />}
      {!fromHistory && (
        <div class="foot">
          {strength && v.next && <p class="small soft">Neste økt: {v.next.name}, {v.easyNext ? 'rolig start' : v.next.short.toLowerCase()}.</p>}
          <button class="primary" onClick={() => go('idag', true)}>Ferdig</button>
        </div>
      )}
    </>
  );
}
