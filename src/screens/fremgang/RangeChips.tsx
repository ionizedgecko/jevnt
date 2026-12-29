import type { Range } from '../../logic/progress';

const NAME: Record<Range, string> = { periode: 'Denne perioden', år: 'Siste år', alt: 'Alt' };

export function RangeChips({ options, value, onChange }: { options: Range[]; value: Range; onChange: (r: Range) => void }) {
  if (!options.length) return null;
  return (
    <div class="segments" role="group" aria-label="Tidsrom">
      {options.map((r) => <button key={r} class="small" aria-pressed={r === value} onClick={() => onChange(r)}>{NAME[r]}</button>)}
    </div>
  );
}
