import { useState } from 'preact/hooks';
import { BarChart } from '../../components/Charts';
import type { weekMinutes } from '../../logic/cardio';

const day = (t: number) => new Date(t).toLocaleDateString('nb-NO', { day: 'numeric', month: 'short' });

/** Minutter kondisjon per uke. Uka jeg er i, er valgt fra start. */
export function KondisjonGraf({ weeks }: { weeks: ReturnType<typeof weekMinutes> }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const last = weeks.length - 1, i = chosen ?? last, w = weeks[i]!;
  const name = (n: number) => (n === last ? 'denne uka' : n === last - 1 ? 'forrige uke' : `uka fra ${day(weeks[n]!.week)}`);
  return (
    <section class="group">
      <h2>Kondisjon</h2>
      <p aria-live="polite"><span class="huge">{w.minutes}</span> <span class="muted h">min {name(i)}</span></p>
      <p class="muted small">Minutter per uke, med spinning og kondisjon etter styrken. Trykk på en søyle.</p>
      <BarChart points={weeks.map((x, n) => ({ id: String(x.week), label: day(x.week), value: x.minutes, text: `${name(n)}: ${x.minutes} minutter` }))} selected={i} onSelect={setChosen} label="Minutter kondisjon per uke" />
      <div class="week-labels muted small" aria-hidden="true"><span>{day(weeks[0]!.week)}</span><span>Denne uka</span></div>
      <details>
        <summary>Vis tallene som tabell</summary>
        <table>
          <thead><tr><th scope="col">Uke fra</th><th scope="col">Minutter</th></tr></thead>
          <tbody>{[...weeks].reverse().map((x) => <tr key={x.week}><td>{day(x.week)}</td><td>{x.minutes}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
  );
}
