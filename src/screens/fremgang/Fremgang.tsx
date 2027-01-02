import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { Bars } from '../../components/Bars';
import { Sparkline } from '../../components/Charts';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { cardioFacts } from '../../components/cardio';
import { dayText } from '../../components/text';
import { db } from '../../db/db';
import { withTrueNames } from '../../db/sessions';
import { byGym } from '../../logic/access';
import { pastCardio, weekMinutes } from '../../logic/cardio';
import { num } from '../../logic/format';
import { easyBars, isStrength, periodPosition } from '../../logic/plan';
import { periodsOf } from '../../logic/periods';
import { changeOf, inRange, metricsFor, muscleSets, periodStart, pointsFor, type Range, rangesFor, valueOf, weekStreak } from '../../logic/progress';
import { minutesBetween } from '../../logic/summary';
import type { Exercise, SetRow } from '../../types';
import { LateSheet } from '../rediger/LateSheet';
import { KondisjonGraf } from './KondisjonGraf';
import { RangeChips } from './RangeChips';

const monthText = (t: number) => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
const PAGE = 5;
const CARDS = 6;
/** Rettesnor for arbeidssett per muskelgruppe i uka. */
const WEEKLY_SETS = 6;
/** Så mange uker vises i grafen for kondisjon. */
const WEEKS = 8;

async function load() {
  const [all, sets, exercises, locations, block, settings] = await Promise.all([
    db.sessions.orderBy('startedAt').toArray(), db.sets.toArray(), db.exercises.toArray(), db.locations.toArray(), db.trainingBlocks.orderBy('start').last(), db.settings.get('app'),
  ]);
  const now = Date.now();
  const length = block?.length ?? 16;
  const sessions = all.filter((s) => s.status === 'fullført');
  const strength = sessions.filter(isStrength);
  const byId = new Map(sessions.map((s) => [s.id, s]));
  const byExercise = new Map<string, SetRow[]>();
  for (const s of sets) if (byId.has(s.sessionId)) { const list = byExercise.get(s.exerciseId); if (list) list.push(s); else byExercise.set(s.exerciseId, [s]); }
  const known = new Map(exercises.map((e) => [e.id, e])), access = locations.find((l) => l.id === 'senter')?.access;
  const lines = [...byExercise].flatMap(([id, own]) => {
    const exercise = known.get(id);
    const points = exercise ? byGym(exercise.equipment, pointsFor(exercise, own, byId), access)[0]?.points ?? [] : [];
    return exercise && points.length ? [{ exercise, points }] : [];
  }).sort((a, b) => b.points.at(-1)!.at - a.points.at(-1)!.at);
  const goal = settings?.weeklyGoal ?? 2;
  // Bare ukene i grafen hentes, så siden åpner like raskt med mange økter.
  const from = weekMinutes([], now, WEEKS)[0]!.week, shown = strength.filter((s) => s.startedAt >= from);
  const spinning = await db.routineSteps.where('sessionId').anyOf(shown.map((s) => s.id)).filter((r) => r.part === 'kondisjon' && !!r.key && r.status === 'fullført').toArray();
  const cardio = weekMinutes([
    ...pastCardio(sessions).map((c) => ({ at: c.at, minutes: c.minutes ?? 0 })), ...spinning.map((r) => ({ at: byId.get(r.sessionId)!.startedAt, minutes: Math.round((r.sec ?? 0) / 60) })),
  ], now, WEEKS);
  return {
    periods: periodsOf(sessions, length).filter((p) => p.finished).reverse(),
    cardio: cardio.some((w) => w.minutes > 0) ? cardio : null, drafts: all.filter((s) => s.status === 'utkast'), now, length, lines, done: periodPosition(sessions, length) - 1, count: strength.length, start: periodStart(sessions, length),
    easy: strength.length < length ? (settings ? easyBars(sessions, settings) : 4) : 0, streak: weekStreak(sessions, goal, now),
    muscles: muscleSets(sets.filter((s) => byId.has(s.sessionId)), known, now), recent: (await withTrueNames(sessions)).reverse(), places: new Map(locations.map((l) => [l.id, l.name])),
  };
}

export function Fremgang() {
  const v = useLive(load, []);
  const [range, setRange] = useState<Range>('alt');
  const [limit, setLimit] = useState(PAGE);
  const [allCards, setAllCards] = useState(false);
  const [late, setLate] = useState(false);
  if (!v) return <main />;
  const options = rangesFor(v.recent.filter(isStrength).map((s) => ({ at: s.startedAt })), v.start, v.now);
  const lines = v.lines.map((l) => ({ ...l, points: inRange(l.points, options.length ? range : 'alt', v.start, v.now) })).filter((l) => l.points.length);
  const scale = Math.max(WEEKLY_SETS * 1.5, ...v.muscles.map(([, n]) => n));
  return (
    <main>
      <h1>Fremgang</h1>
      <div class="row between wrap baseline">
        <p><span class="huge">{v.done}</span> <span class="muted h">av {v.length} økter</span></p>
        {v.streak > 1 && <span class="soft">{v.streak} uker på rad</span>}
      </div>
      <Bars length={v.length} done={v.done} easy={v.easy} label={`${v.done} av ${v.length} økter i perioden er gjort`} />
      {v.count === 0 ? <p class="soft body">Når du har fullført den første økten, ser du utviklingen din her.</p> : (
        <>
          <section class="group">
            <h2>Øvelser</h2>
            <RangeChips options={options} value={range} onChange={setRange} />
            <div class="cards">
              {(allCards ? lines : lines.slice(0, CARDS)).map((l) => <Card key={l.exercise.id} {...l} />)}
            </div>
            {!allCards && lines.length > CARDS && <button class="plain" onClick={() => setAllCards(true)}>Vis alle {lines.length} øvelsene</button>}
          </section>
          <section class="group">
            <div class="row between wrap"><h2>Sett denne uka</h2>{v.muscles.length > 0 && <span class="muted small">Streken er målet, {WEEKLY_SETS}</span>}</div>
            {v.muscles.length === 0 ? <p class="muted small">Ingen sett ennå denne uka.</p> : (
              <ul class="muscles">
                {v.muscles.map(([name, n]) => (
                  <li key={name}>
                    <span>{name[0]!.toUpperCase() + name.slice(1)}</span>
                    <span class="track" aria-hidden="true"><i style={`width:${(n / scale) * 100}%`} /><b style={`left:${(WEEKLY_SETS / scale) * 100}%`} /></span>
                    <strong class="right">{num(n)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
      {v.cardio && <KondisjonGraf weeks={v.cardio} />}
      {v.periods.length > 0 && (
        <section class="group">
          <h2>Tidligere perioder</h2>
          <ul class="list end">{v.periods.map((p) => <li key={p.number}><button class="item" onClick={() => go(`gjennomgang/${p.number}`)}><span>Periode {p.number}<small>{p.count} økter</small></span><span class="muted small right">{monthText(p.from)} til<br />{monthText(p.lastAt)}</span><Icon name="hoyre" small /></button></li>)}</ul>
        </section>
      )}
      <section class="group">
        <h2>Økter</h2>
        {(v.recent.length > 0 || v.drafts.length > 0) && (
            <ul class="list end">
              {v.drafts.map((s) => (
                <li key={s.id}><button class="item" onClick={() => go(`rediger/${s.id}`)}><span>{s.name} <span class="tag">Utkast</span><small>Ikke lagret ennå</small></span><span class="muted small right">{dayText(s.startedAt)}</span><Icon name="hoyre" small /></button></li>
              ))}
              {v.recent.slice(0, limit).map((s) => (
                <li key={s.id}>
                  <button class="item" onClick={() => go(`historikk/${s.id}`)}>
                    <span>{s.name}{s.uncounted ? ' (teller ikke)' : s.bonus ? ' (bonus)' : ''}{s.editedAt && <> <span class="tag">Endret</span></>}<small>{s.kind === 'kondisjon' && s.cardio ? cardioFacts(s.cardio) : `${v.places.get(s.locationId)}${s.cardio ? `, ${s.cardio.minutes} min kondisjon` : ''}`}</small></span>
                    <span class="muted small right">{dayText(s.startedAt)}<br />{s.endedAt ? `${s.kind === 'kondisjon' ? s.cardio?.minutes ?? 0 : minutesBetween(s.startedAt, s.endedAt)} min` : ''}</span><Icon name="hoyre" small />
                  </button>
                </li>
              ))}
            </ul>
        )}
        {v.recent.length > limit && <button class="plain" onClick={() => setLimit(limit + 20)}>Vis flere økter</button>}
        <button class="wide" onClick={() => setLate(true)}>Registrer en tidligere økt</button>
      </section>
      {late && <LateSheet onClose={() => setLate(false)} />}
    </main>
  );
}

function Card({ exercise, points }: { exercise: Exercise; points: ReturnType<typeof pointsFor> }) {
  const metric = metricsFor(exercise.type)[0]!;
  const values = points.map((p) => valueOf(metric, p)).filter((n): n is number => n !== null);
  const last = values.at(-1);
  if (last === undefined) return null;
  const unit = { vekt: 'kg', styrke: 'kg', hjelp: 'kg hjelp', reps: 'reps', sekunder: 'sek', meter: 'm' }[metric];
  const change = changeOf(metric, points);
  const amount = change && num(Math.abs(change.amount));
  const sign = change && (change.amount > 0 ? '+' : '−');
  return (
    <button class="mini-card" onClick={() => go(`ovelse/${exercise.id}`)}>
      <span class="soft small"><Name>{exercise.name}</Name></span>
      <Sparkline values={values} />
      <span class="figures"><b>{num(last)} {unit}</b>
        {change && <span class="muted tiny">{change.unit === 'strikk' ? change.amount > 0 ? 'tyngre strikk' : 'lettere strikk' : change.amount === 0 ? 'uendret' : `${sign}${amount} ${change.unit === 'reps' ? 'reps' : metric === 'hjelp' ? 'kg' : unit}`}{metric === 'hjelp' ? ', lavere er bedre' : ''}</span>}
        {!change && metric === 'hjelp' && <span class="muted tiny">lavere er bedre</span>}
      </span>
    </button>
  );
}
