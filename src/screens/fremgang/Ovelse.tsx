import { useState } from 'preact/hooks';
import { Name } from '../../components/Name';
import { BarChart, LineChart } from '../../components/Charts';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { kgUnit, loadText, recordText, setText } from '../../components/text';
import { db } from '../../db/db';
import { byGym, gyms } from '../../logic/access';
import { num } from '../../logic/format';
import { inRange, type Metric, metricsFor, periodStart, type Point, pointsFor, type Range, rangesFor, valueOf } from '../../logic/progress';
import { bestsOf } from '../../logic/records';
import type { Exercise } from '../../types';
import { RangeChips } from './RangeChips';

const TAB: Record<Metric, string> = { vekt: 'Vekt', styrke: 'Beregnet styrke', hjelp: 'Hjelp', reps: 'Reps', sekunder: 'Tid', meter: 'Avstand' };
const SAYS: Record<Metric, string> = {
  vekt: 'Tyngste vekt i hver økt.', styrke: 'Anslag for det tyngste du kunne løftet én gang, regnet ut fra vekt og reps.',
  hjelp: 'Hvor mange kg maskinen hjelper. Lavere er bedre.', reps: 'Flest reps i ett sett.', sekunder: 'Lengste tid i ett sett.', meter: 'Lengste avstand i ett sett.',
};
const day = (t: number, long = false) => (long
  ? new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
  : `${new Date(t).getDate()}.${new Date(t).getMonth() + 1}.`);

/** «7, 7, 7 reps» når vekten er lik i alle settene, ellers hvert sett med vekt. */
function setsText(p: Point, e: Exercise): string {
  const same = p.sets.every((s) => s.kg === p.sets[0]!.kg);
  if (!same) return p.sets.map((s) => setText(s, e)).join(', ');
  const first = p.sets[0]!;
  const key = first.meters !== null ? 'meters' : first.seconds !== null ? 'seconds' : 'reps';
  return `${e.equipment === 'strikk' && first.kg !== null ? `${loadText(e, first.kg)}: ` : ''}${p.sets.map((s) => num(s[key] ?? 0)).join(', ')} ${{ meters: 'm', seconds: 'sek', reps: 'reps' }[key]}`;
}

function volumeText(e: Exercise): string {
  return `vekt ganger alle reps${e.equipment === 'to manualer' ? ', begge manualene' : ''}${e.perSide ? ', begge sider' : ''}`;
}

export function Ovelse({ id }: { id: string }) {
  const [metric, setMetric] = useState<Metric | null>(null);
  const [range, setRange] = useState<Range>('alt');
  const [chosen, setChosen] = useState<string | null>(null);
  const [gym, setGym] = useState<string | null>(null);
  const found = useLive(async () => {
    const exercise = await db.exercises.get(id);
    if (!exercise) return null;
    const [sets, sessions, locations, block] = await Promise.all([
      db.sets.where('[exerciseId+completedAt]').between([id, 0], [id, Infinity]).toArray(), db.sessions.toArray(), db.locations.toArray(), db.trainingBlocks.orderBy('start').last(),
    ]);
    const access = locations.find((l) => l.id === 'senter')?.access;
    return {
      exercise, groups: byGym(exercise.equipment, pointsFor(exercise, sets, new Map(sessions.map((s) => [s.id, s]))), access), gyms: new Map(gyms(access).map((g) => [g.gym, g.name])), start: periodStart(sessions, block?.length ?? 16), now: Date.now(),
      places: new Map(locations.map((l) => [l.id, l.name])),
    };
  }, [id]);
  const group = found?.groups.find((g) => g.gym === gym) ?? found?.groups[0], v = found && { ...found, all: group?.points ?? [] };
  if (v === undefined) return <main />;
  const back = <button class="plain back" onClick={() => go('fremgang')}><Icon name="venstre" />Fremgang</button>;
  if (v === null || !v.all.length) return <main>{back}<h1>{v?.exercise.name ?? 'Ukjent øvelse'}</h1><p class="soft body">Ingen fullførte sett ennå.</p></main>;

  const { exercise } = v;
  const metrics = metricsFor(exercise.type);
  const current = metric ?? metrics[0]!;
  const options = rangesFor(v.all, v.start, v.now);
  const points = inRange(v.all, options.length ? range : 'alt', v.start, v.now).flatMap((p) => { const value = valueOf(current, p); return value === null ? [] : [{ ...p, value }]; });
  const hit = points.findIndex((p) => p.sessionId === chosen);
  const selected = hit >= 0 ? hit : points.length - 1;
  const p = points[selected];
  const unit = current === 'reps' ? 'reps' : current === 'sekunder' ? 'sek' : current === 'meter' ? 'm' : kgUnit(exercise);
  const show = (n: number) => num(current === 'styrke' ? Math.round(n) : n);
  const places = new Set(v.all.map((x) => x.locationId)).size > 1;
  const pick = (i: number) => setChosen(points[i]!.sessionId);
  const latest = v.all.at(-1)!;
  const nextKg = latest.sets[0]!.kg;
  const overYears = points.length > 1 && points.at(-1)!.at - points[0]!.at > 300 * 864e5;
  const short = (at: number) => (overYears ? `${new Date(at).getMonth() + 1}/${String(new Date(at).getFullYear()).slice(2)}` : day(at));
  const chart = points.map((x) => ({ id: x.sessionId, label: short(x.at), value: x.value, text: `${day(x.at, true)}: ${show(x.value)} ${unit}, ${setsText(x, exercise)}` }));
  return (
    <main>
      {back}
      <h1><Name>{exercise.name}</Name></h1>
      {metrics.length > 1 && (
        <div class="segments" role="group" aria-label="Hva grafen viser">
          {metrics.map((m) => <button key={m} aria-pressed={m === current} onClick={() => setMetric(m)}>{TAB[m]}</button>)}
        </div>
      )}
      {v.groups.length > 1 && (
        <div class="stack">
          <div class="segments wrap" role="group" aria-label="Senter">{v.groups.map((g) => <button key={g.gym} aria-pressed={g === group} onClick={() => { setGym(g.gym); setChosen(null); }}>{v.gyms.get(g.gym) || 'Et annet senter'}</button>)}</div>
          <p class="small muted">Maskiner og kabler er ulike, så tall og rekorder sammenlignes bare innen samme senter.</p>
        </div>
      )}
      <RangeChips options={options} value={range} onChange={setRange} />
      {!p ? <p class="soft body">Beregnet styrke krever sett med 1–12 reps.</p> : (
        <>
          <div class="row between wrap" aria-live="polite">
            <p class="reading"><span class="huge">{show(p.value)}</span> <span class="muted h">{unit}</span></p>
            <p class="soft body right">{day(p.at, true)}<br />{setsText(p, exercise)}{places ? <><br /><span class="muted small">{v.places.get(p.locationId)}</span></> : null}</p>
          </div>
          <p class="muted small">{SAYS[current]}</p>
          <LineChart points={chart} selected={selected} onSelect={pick} label={TAB[current]} />
          {exercise.type === 'vekt' && (
            <section class="stack">
              <div><h2>Løftet totalt i økten</h2><p class="muted small">{Math.round(p.volume).toLocaleString('nb-NO')} kg, {volumeText(exercise)}</p></div>
              <BarChart selected={selected} onSelect={pick} label="Løftet totalt i økten"
                points={points.map((x) => ({ id: x.sessionId, label: '', value: x.volume, text: `${day(x.at, true)}: ${Math.round(x.volume)} kg` }))} />
            </section>
          )}
          <section class="stack records">
            <h2>{v.all.length > 1 ? 'Rekorder' : 'Utgangspunkt'}</h2>
            <ul class="list">
              {bestsOf(exercise, v.all).map((r) => {
                const t = recordText(exercise, r, r.value);
                return <li key={r.kind} class="row between"><span>{t.label}<br /><span class="muted small">{day(r.at, true)}</span></span><b class="nowrap">{t.value}</b></li>;
              })}
            </ul>
            <p class="muted small">{v.all.length > 1 ? 'Beste tall fra alle øktene.' : 'Første gang er et utgangspunkt. Slår du tallene senere, blir det rekorder.'} Oppvarming og dropsett er ikke med.</p>
          </section>
          <p class="notice"><strong>Neste gang{places ? ` på ${v.places.get(latest.locationId)?.toLowerCase()}` : ''}:</strong> <span class="soft">{nextKg !== null ? `${loadText(exercise, nextKg)}, ` : ''}samme som sist. Du kan endre det i økten.</span></p>
          <button class="wide" onClick={() => go(`claude/${id}`)}>Spør Claude om øvelsen</button>
          <details>
            <summary>Vis tallene som tabell</summary>
            <table>
              <thead><tr><th scope="col">Dato</th><th scope="col">{TAB[current]}</th><th scope="col">Sett</th></tr></thead>
              <tbody>{[...points].reverse().map((x) => <tr key={x.sessionId}><td class="nowrap">{new Date(x.at).toLocaleDateString('nb-NO')}</td><td class="nowrap">{show(x.value)}</td><td>{setsText(x, exercise)}</td></tr>)}</tbody>
            </table>
          </details>
        </>
      )}
    </main>
  );
}
