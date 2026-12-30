import type { Chain } from '../../db/edit';

/** Neste økt i A/B-rekken endres bare når jeg velger det her. */
export function ChainChoice({ chain, move, onChange }: { chain: Chain; move: boolean; onChange: (move: boolean) => void }) {
  return (
    <div class="stack">
      <h3 id="neste">Hvilken økt skal være den neste?</h3>
      <p class="small soft">Nå er {chain.now.name} neste. Etter denne endringen passer {chain.would.name} i rekken.</p>
      <div class="segments" role="group" aria-labelledby="neste">
        <button aria-pressed={!move} onClick={() => onChange(false)}>Behold {chain.now.name}</button>
        <button aria-pressed={move} onClick={() => onChange(true)}>Bytt til {chain.would.name}</button>
      </div>
    </div>
  );
}
