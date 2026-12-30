import { go } from '../../components/hooks';
import { Icon } from '../../components/Icon';

interface Props { title: string; count: number; index: number; done: boolean[]; onBack?: () => void; onList: () => void }

/** Toppen av økten: ut, tittel, hele økten, og én strek per øvelse. */
export function Header({ title, count, index, done, onBack, onList }: Props) {
  return (
    <header class="stack">
      <div class="row between">
        {onBack
          ? <button class="icon" aria-label="Tilbake til øvelsen" onClick={onBack}><Icon name="venstre" /></button>
          : <button class="icon" aria-label="Til I dag. Økten pågår fortsatt" onClick={() => go('idag')}><Icon name="lukk" /></button>}
        <span class="muted body center">{title}</span>
        <button class="icon" aria-label="Hele økten" onClick={onList}><Icon name="liste" /></button>
      </div>
      <div class="steps" aria-hidden="true">
        {Array.from({ length: count }, (_, i) => <i key={i} class={i === index ? 'now' : done[i] ? 'done' : ''} />)}
      </div>
    </header>
  );
}
