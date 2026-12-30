import { useState } from 'preact/hooks';
import { deleteImage, imagesOf, putImage, saveImage } from '../db/images';
import type { CustomImage } from '../types';
import { useLive } from './hooks';
import { Sheet } from './Sheet';

interface Props { id: string; name: string }

/** Mine egne bilder av øvelsen, side om side. Trykk åpner dem stort. Viser ingenting når det ikke finnes bilder. */
export function OwnImages({ id, name, onOpen }: Props & { onOpen: () => void }) {
  const images = useLive(() => imagesOf(id), [id]);
  if (!images?.length) return null;
  return (
    <button class="own-images" aria-label={`Vis bildene av ${name} større`} onClick={onOpen}>
      {images.map((i) => <img key={i.id} src={i.data} width={i.width} height={i.height} alt={`${name}, eget bilde ${i.slot + 1}`} />)}
    </button>
  );
}

/** Panel for å ta, velge, bytte og slette bilder. */
export function ImageSheet({ id, name, onClose }: Props & { onClose: () => void }) {
  const images = useLive(() => imagesOf(id), [id]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [removed, setRemoved] = useState<CustomImage | null>(null);
  const pick = (slot: 0 | 1) => async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    setBusy(true); setMessage(''); setRemoved(null);
    try { await saveImage(id, slot, f); } catch (x) { setMessage(x instanceof Error ? x.message : 'Noe gikk galt.'); }
    setBusy(false);
  };
  if (!images) return null;
  return (
    <Sheet title={`Egne bilder: ${name}`} onClose={onClose}>
      <p class="small muted">Lagres bare på denne telefonen, uten stedsdata. Du kan ha ett eller to, for eksempel start og slutt.</p>
      {message && <p class="warn" role="alert">{message}</p>}
      {busy && <p role="status">Lagrer bildet …</p>}
      {removed && <div class="row between undo" role="status"><span>Bilde {removed.slot + 1} er slettet</span><button onClick={async () => { const r = removed; setRemoved(null); await putImage(r); }}>Angre</button></div>}
      {([0, 1] as const).map((slot) => {
        const image = images.find((i) => i.slot === slot);
        return (
          <section key={slot} class="stack">
            <h3>Bilde {slot + 1}</h3>
            {image && <img class="own-image" src={image.data} width={image.width} height={image.height} alt={`${name}, eget bilde ${slot + 1}`} />}
            <div class="chips">
              <label class="button">{image ? 'Ta nytt' : 'Ta bilde'}<input type="file" accept="image/*" capture="environment" class="hidden-file" disabled={busy} onChange={pick(slot)} /></label>
              <label class="button">{image ? 'Velg annet' : 'Velg bilde'}<input type="file" accept="image/*" class="hidden-file" disabled={busy} onChange={pick(slot)} /></label>
              {image && <button class="plain warn" aria-label={`Slett bilde ${slot + 1}`} onClick={async () => { await deleteImage(image.id); setRemoved(image); }}>Slett</button>}
            </div>
          </section>
        );
      })}
    </Sheet>
  );
}
