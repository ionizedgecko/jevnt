import { useState } from 'preact/hooks';
import { setBar } from '../db/sessions';
import { num } from '../logic/format';
import { barOf, type Setup, setupFor } from '../logic/weights';
import type { Exercise, Location } from '../types';
import { Sheet } from './Sheet';
import { changeLines, plateLines } from './text';

/** Den ene enden av stangen sett fra siden. Størst skive innerst. */
export function PlateArt({ setup }: { setup: Setup }) {
  const bar = setup.gear === 'stang', H = 72, W = 35, start = bar ? 44 : 34;
  const width = start + setup.plates.length * (W + 2) + 26;
  return (
    <svg class="plates" viewBox={`0 0 ${width} ${H}`} width={width} height={H} role="img" aria-label={`${bar ? 'Stangen' : 'Manualen'} fra siden. ${plateLines(setup)[1]}`}>
      <rect class="rod" x="0" y={H / 2 - 3} width={start} height="6" rx="2" />
      <rect class="rod" x={start} y={H / 2 - 5} width={width - start} height="10" rx="3" />
      <rect class="stop" x={start - 6} y={H / 2 - 10} width="6" height="20" rx="2" />
      {setup.plates.map((kg, n) => {
        const h = Math.round(28 + (H - 30) * Math.sqrt(Math.min(1, kg / setup.largest))), x = start + 1 + n * (W + 2);
        return <g key={n}><rect class="plate" x={x} y={(H - h) / 2} width={W} height={h} rx="5" /><text x={x + W / 2} y={H / 2 + 4.5} text-anchor="middle" class={num(kg).length > 3 ? 'long' : undefined}>{num(kg)}</text></g>;
      })}
    </svg>
  );
}

interface Props { loc: Location; exercise: Pick<Exercise, 'id' | 'equipment'>; kg: number | null;
  /** Vekten i settet før, når den er en annen. */
  from?: number | null;
  /** Velg nærmeste vekt når denne ikke kan bygges. */
  onPick?: (kg: number) => void;
}

/** Skivene for vekten: tegning, og hva som skal på stangen eller manualen. */
export function Plates({ loc, exercise, kg, from, onPick }: Props) {
  const [bar, setBarOpen] = useState(false);
  const s = kg === null ? null : setupFor(loc, exercise, kg);
  if (!s) return null;
  const old = from == null || from === kg ? null : setupFor(loc, exercise, from);
  return (
    <div class="plate-box small">
      {s.ok ? <><PlateArt setup={s} />{plateLines(s).map((t) => <p key={t}>{t}</p>)}</> : (
        <>
          <p>{num(kg!)} kg kan ikke bygges med {s.gear === 'stang' ? 'stangen' : 'manualen'} og skivene.</p>
          <div class="row center-row">
            {([['Nærmeste under', s.under], ['Nærmeste over', s.over]] as const).map(([name, n]) => n !== null && (onPick
              ? <button key={name} onClick={() => onPick(n)}><span>{name}<b> {num(n)} kg</b></span></button> : <p key={name}>{name}: {num(n)} kg</p>))}
          </div>
        </>
      )}
      {s.ok && old?.ok && (
        <div class="plate-change"><p><b>Fra {num(from!)} til {num(kg!)} kg</b></p>{changeLines(s.gear, old.plates, s.plates).map((t) => <p key={t}>{t}</p>)}</div>
      )}
      {exercise.equipment === 'stang' && !loc.barbell && <button class="plain small" onClick={() => setBarOpen(true)}>Endre stangvekt</button>}
      {bar && <BarSheet loc={loc} exercise={exercise} onClose={() => setBarOpen(false)} />}
    </div>
  );
}

const BARS = [10, 12.5, 15, 17.5, 20, 25];
export function BarChoice({ loc, exercise }: Pick<Props, 'loc' | 'exercise'>) {
  const now = barOf(loc, exercise.id);
  return (
    <>
      <div class="row between">
        <button class="step" aria-label="Lettere stang" disabled={now <= 1} onClick={() => setBar(loc.id, exercise.id, now - 0.5)}>−</button>
        <output class="keypad-value" aria-live="polite">{num(now)} <small>kg</small></output>
        <button class="step" aria-label="Tyngre stang" disabled={now >= 40} onClick={() => setBar(loc.id, exercise.id, now + 0.5)}>+</button>
      </div>
      <div class="chips" role="group" aria-label="Vanlige stenger">
        {BARS.map((b) => <button key={b} aria-pressed={b === now} onClick={() => setBar(loc.id, exercise.id, b)}>{num(b)} kg</button>)}
      </div>
    </>
  );
}
function BarSheet({ loc, exercise, onClose }: Pick<Props, 'loc' | 'exercise'> & { onClose: () => void }) {
  return (
    <Sheet title="Hva veier stangen?" onClose={onClose}>
      <BarChoice loc={loc} exercise={exercise} />
      <p class="small muted">Vekten står ofte på enden av stangen. Valget huskes for denne øvelsen på {loc.name.toLowerCase()}. Vekten i settet er stang og skiver til sammen.</p>
      <button class="primary wide" onClick={onClose}>Ferdig</button>
    </Sheet>
  );
}

/** Skivene for de lette settene og første arbeidssett, ett steg av gangen. */
export function PlateSteps({ loc, exercise, sets, onClose }: Pick<Props, 'loc' | 'exercise'> & { sets: { name: string; kg: number }[]; onClose: () => void }) {
  return (
    <Sheet title="Skiver, sett for sett" onClose={onClose}>
      {sets.map((x, n) => {
        const s = setupFor(loc, exercise, x.kg), old = n ? setupFor(loc, exercise, sets[n - 1]!.kg) : null;
        return (
          <section key={n} class="plate-box small start">
            <h3>{x.name}</h3>
            {s?.ok ? <><PlateArt setup={s} />{(old?.ok ? changeLines(s.gear, old.plates, s.plates) : plateLines(s)).map((t) => <p key={t}>{t}</p>)}</> : <p>Denne vekten kan ikke bygges.</p>}
          </section>
        );
      })}
    </Sheet>
  );
}
