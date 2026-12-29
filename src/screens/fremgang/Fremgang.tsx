import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { dayText } from '../../components/text';
import { db } from '../../db/db';
import { minutesBetween } from '../../logic/summary';

const PAGE = 30;

export function Fremgang() {
  const [limit, setLimit] = useState(PAGE);
  const v = useLive(async () => {
    const [sessions, count, locations] = await Promise.all([
      db.sessions.orderBy('startedAt').reverse().filter((s) => s.status === 'fullført').limit(limit).toArray(),
      db.sessions.where('status').equals('fullført').count(), db.locations.toArray(),
    ]);
    return { sessions, count, names: new Map(locations.map((l) => [l.id, l.name])) };
  }, [limit]);
  if (!v) return null;
  const months = new Map<string, typeof v.sessions>();
  for (const s of v.sessions) months.set(month(s.startedAt), [...(months.get(month(s.startedAt)) ?? []), s]);
  return (
    <main>
      <h1>Fremgang</h1>
      {v.count === 0 ? (
        <section class="card">
          <p>Her kommer øktene dine når du har fullført den første.</p>
          <button class="primary wide" onClick={() => go('idag')}>Gå til I dag</button>
        </section>
      ) : <p class="muted">{v.count} {v.count === 1 ? 'økt' : 'økter'} fullført</p>}
      {[...months].map(([name, list]) => (
        <section class="card" key={name}>
          <h2>{name}</h2>
          <div class="stack">
            {list.map((s) => (
              <button key={s.id} class="wide between" onClick={() => go(`historikk/${s.id}`)}>
                <span>{s.name}{s.bonus ? ' (bonus)' : ''}<br /><small class="muted">{v.names.get(s.locationId)}</small></span>
                <span class="muted small nowrap">{dayText(s.startedAt)}<br />{s.endedAt ? `${minutesBetween(s.startedAt, s.endedAt)} min` : ''}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {v.count > limit && <button onClick={() => setLimit(limit + PAGE)}>Vis flere</button>}
    </main>
  );
}

function month(t: number): string {
  const s = new Date(t).toLocaleDateString('nb-NO', { month: 'long', year: 'numeric' });
  return s[0]!.toUpperCase() + s.slice(1);
}
