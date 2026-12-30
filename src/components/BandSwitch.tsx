import { setBand } from '../db/periods';
import type { Location } from '../types';
import { Switch } from './Switch';

/** Vises bare på steder uten annet utstyr. */
export function BandSwitch({ loc }: { loc: Location }) {
  return <Switch checked={!!loc.band} onChange={(on) => void setBand(loc, on)}>Jeg har strikk<span class="sub">Roing med strikk erstatter håndkleroingen, fra neste økt</span></Switch>;
}
