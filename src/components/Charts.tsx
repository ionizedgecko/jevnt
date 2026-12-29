import { useEffect, useRef, useState } from 'preact/hooks';
import { num } from '../logic/format';
import { ticks } from '../logic/progress';

/** Bredden på elementet i piksler, så tekst og prikker har riktig størrelse på alle skjermer. */
function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current!;
    const o = new ResizeObserver(() => setWidth(el.clientWidth));
    o.observe(el);
    setWidth(el.clientWidth);
    return () => o.disconnect();
  }, []);
  return { ref, width };
}

export interface ChartPoint { id: string; label: string; value: number; text: string }

/** Rammene som linjen og søylene deler, så punktene står rett over søylene. */
function frame(width: number, n: number) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  const left = 2.6 * rem;
  const pad = Math.min(24, (width - left) / 4);
  const gap = n > 1 ? (width - left - 2 * pad) / (n - 1) : 0;
  const x = (i: number) => (n > 1 ? left + pad + i * gap : left + (width - left) / 2);
  const nearest = (px: number) => (n > 1 ? Math.min(n - 1, Math.max(0, Math.round((px - left - pad) / gap))) : 0);
  return { rem, left, gap, x, nearest };
}

interface Props { points: ChartPoint[]; selected: number; onSelect: (i: number) => void; label: string }

export function LineChart({ points, selected, onSelect, label }: Props) {
  const { ref, width } = useWidth();
  const n = points.length;
  const f = frame(width || 346, n);
  const axis = ticks(points.map((p) => p.value));
  const top = f.rem * 0.7, height = 140, bottom = top + height;
  const lo = axis[0]!, hi = axis.at(-1)!;
  const y = (v: number) => bottom - ((v - lo) / (hi - lo)) * height;
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((width - f.left) / (3.1 * f.rem)))));
  const select = (e: PointerEvent) => onSelect(f.nearest(e.clientX - ref.current!.getBoundingClientRect().left));
  const keys: Record<string, number> = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: n - 1 };
  const sel = points[selected]!;
  return (
    <div ref={ref} class="chart" role="slider" tabIndex={0} aria-label={`${label}. Velg økt`} aria-valuemin={1} aria-valuemax={n} aria-valuenow={selected + 1} aria-valuetext={sel.text}
      onPointerDown={select} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') select(e); }}
      onKeyDown={(e) => { const to = keys[e.key]; if (to === undefined) return; e.preventDefault(); onSelect(Math.min(n - 1, Math.max(0, to))); }}>
      {width > 0 && (
        <svg width={width} height={bottom + 2.1 * f.rem} aria-hidden="true">
          {axis.map((t) => <g key={t}><line class="grid" x1={f.left} x2={width} y1={y(t)} y2={y(t)} /><text class="axis" x={0} y={y(t)} dominant-baseline="middle">{num(t)}</text></g>)}
          <polyline class="line" points={points.map((p, i) => `${f.x(i)},${y(p.value)}`).join(' ')} />
          {(n <= 24 ? points : []).map((p, i) => i !== selected && <circle key={p.id} class="dot" cx={f.x(i)} cy={y(p.value)} r={5.5} />)}
          <circle class="dot chosen" cx={f.x(selected)} cy={y(sel.value)} r={8.5} />
          {points.map((p, i) => (n - 1 - i) % every === 0 && <text key={p.id} class={`axis${i === selected ? ' now' : ''}`} x={f.x(i)} y={bottom + 1.6 * f.rem} text-anchor="middle">{p.label}</text>)}
        </svg>
      )}
    </div>
  );
}

export function BarChart({ points, selected, onSelect, label }: Props) {
  const { ref, width } = useWidth();
  const n = points.length;
  const f = frame(width || 346, n);
  const height = 92;
  const max = Math.max(1, ...points.map((p) => p.value));
  const w = n > 1 ? Math.max(1, Math.min(24, f.gap - 2, f.gap * 0.6)) : 24;
  const select = (e: PointerEvent) => onSelect(f.nearest(e.clientX - ref.current!.getBoundingClientRect().left));
  return (
    <div ref={ref} class="chart" role="img" aria-label={`${label}. ${points[selected]!.text}`} onPointerDown={select} onPointerMove={(e) => { if (e.buttons || e.pointerType === 'mouse') select(e); }}>
      {width > 0 && (
        <svg width={width} height={height} aria-hidden="true">
          {points.map((p, i) => {
            const h = Math.max(p.value > 0 ? 2 : 0, (p.value / max) * height), r = Math.min(4, w / 2, h), x = f.x(i) - w / 2;
            return <path key={p.id} class={`bar${i === selected ? ' now' : ''}`} d={`M${x},${height}v${-(h - r)}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}v${h - r}z`} />;
          })}
        </svg>
      )}
    </div>
  );
}

/** Liten graf uten akser. Med ett tall vises ett punkt. */
export function Sparkline({ values }: { values: number[] }) {
  const min = Math.min(...values), span = Math.max(...values) - min;
  const x = (i: number) => 4 + (i / Math.max(1, values.length - 1)) * 122;
  const y = (v: number) => (span ? 30 - ((v - min) / span) * 24 : 18);
  return (
    <svg class="spark" viewBox="0 0 130 36" aria-hidden="true">
      {values.length > 1 ? <polyline class="line" points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} /> : <circle class="dot" cx={8} cy={18} r={5} />}
    </svg>
  );
}
