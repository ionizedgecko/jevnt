import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { download } from '../../components/share';
import { Switch } from '../../components/Switch';
import { db } from '../../db/db';
import { exportData } from '../../db/export';
import { type Collected, collect, type Private, PRIVATE, type Span, spanOf, toCsv } from '../../logic/export';
import { dateKey } from '../../logic/week';
import { Rapport } from './Rapport';

const SPANS: { id: Span; name: string }[] = [{ id: '4 uker', name: 'Siste 4 uker' }, { id: '3 måneder', name: 'Siste 3 måneder' }, { id: 'i år', name: 'I år' }, { id: 'alt', name: 'Alt' }, { id: 'egen', name: 'Velg datoer' }];
const NAME: Record<Private, { name: string; sub: string }> = {
  dagsform: { name: 'Dagsform', sub: 'Energi og ledd før øktene' }, vondt: { name: 'Vondt', sub: 'Hva som gjorde vondt, og hvilke ledd' }, notater: { name: 'Notater', sub: 'Det du selv har skrevet' },
};

export function Eksport() {
  const [span, setSpan] = useState<Span>('alt');
  const [own, setOwn] = useState({ from: '', to: dateKey(Date.now()) });
  const [include, setInclude] = useState<Set<Private>>(new Set());
  const [report, setReport] = useState<{ data: Collected; from: number; to: number } | null>(null);
  const [message, setMessage] = useState('');
  const range = spanOf(span, Date.now(), own);
  const count = useLive(async () => (range ? db.sessions.filter((s) => s.status === 'fullført' && s.startedAt >= range.from && s.startedAt <= range.to).count() : 0), [span, own.from, own.to]);
  if (report) return <Rapport {...report} include={include} onClose={() => setReport(null)} />;
  const none = !range || !count;
  const saveCsv = async () => {
    const name = `jevnt-trening-${dateKey(Date.now())}.csv`;
    download(toCsv(collect(await exportData(), range!), include), name, 'text/csv;charset=utf-8');
    setMessage(`${name} er sendt til nedlastinger.`);
  };
  return (
    <main>
      <button class="plain back" onClick={() => go('mer')}><Icon name="venstre" />Mer</button>
      <div><h1>Eksport</h1><p class="soft">Appen sender ingenting selv. Du velger hva som blir med, og hvem som får filen.</p></div>
      {message && <p class="notice" role="status">{message}</p>}
      <section class="group">
        <h2 id="tid">Tid</h2>
        <div class="chips" role="group" aria-labelledby="tid">{SPANS.map((s) => <button key={s.id} aria-pressed={s.id === span} onClick={() => setSpan(s.id)}>{s.name}</button>)}</div>
        {span === 'egen' && (
          <div class="fields">
            <label class="note">Fra<input type="date" value={own.from} onInput={(e) => setOwn({ ...own, from: e.currentTarget.value })} /></label>
            <label class="note">Til<input type="date" value={own.to} onInput={(e) => setOwn({ ...own, to: e.currentTarget.value })} /></label>
          </div>
        )}
        <p class="small soft" role="status">{!range ? 'Velg to datoer, med den første først.' : count === 1 ? '1 økt blir med.' : `${count ?? 0} økter blir med.`}</p>
      </section>
      <section class="group">
        <h2>Ta også med</h2>
        <ul class="list end">{PRIVATE.map((p) => (
          <li key={p} class="flat"><Switch checked={include.has(p)} onChange={(on) => { const next = new Set(include); if (on) next.add(p); else next.delete(p); setInclude(next); }}>{NAME[p].name}<span class="sub">{NAME[p].sub}</span></Switch></li>
        ))}</ul>
        <p class="small muted">Disse er av hver gang du åpner siden.</p>
      </section>
      <section class="group">
        <h2>Lag</h2>
        <button class="primary" disabled={none} onClick={async () => setReport({ data: collect(await exportData(), range!), ...range! })}>Vis rapport</button>
        <p class="small muted">Til å lese, skrive ut eller lagre som PDF.</p>
        <button class="wide" disabled={none} onClick={saveCsv}>Last ned for Excel (CSV)</button>
        <p class="small muted">Økter, sett, kondisjon og rekorder i én fil. Kolonnen «Type» viser hva hver rad er, så du kan filtrere i Excel.</p>
      </section>
      <section class="group">
        <h2>Ny telefon?</h2>
        <p class="soft">Bruk sikkerhetskopien under Mer for å flytte alt til en ny telefon. Rapporten og CSV-filen kan ikke leses inn i appen igjen.</p>
      </section>
    </main>
  );
}
