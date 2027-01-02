import type { ComponentChildren } from 'preact';
import { Name } from './Name';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { imagesOf } from '../db/images';
import { gearAnswer } from '../data/gear';
import { db } from '../db/db';
import type { Drawing, Frame } from '../logic/figure';
import type { Exercise } from '../types';
import { useLive } from './hooks';
import { GearChoice } from './GearChoice';
import { Icon } from './Icon';
import { Sheet } from './Sheet';

type Art = typeof import('../data/art');
let loaded: Art | undefined;
let loading: Promise<Art> | undefined;
/** Henter tegninger og forklaringer fra appens egne filer. Feiler det, prøves det igjen neste gang. */
export function loadArt(): Promise<Art | undefined> {
  loading ??= import('../data/art');
  return loading.then((m) => (loaded = m), () => { loading = undefined; return undefined; });
}
function useArt(): Art | undefined {
  const [art, setArt] = useState(loaded);
  useEffect(() => { if (!art) void loadArt().then(setArt); }, []);
  return art;
}

const framesOf = (d: Drawing): Frame[] => (d.single ? ['a'] : d.first ? ['first', 'a', 'b'] : ['a', 'b']);
const labelOf = (d: Drawing, f: Frame, none: [string, string] = ['', '']) => (f === 'first' ? d.first!.label : (d.labels === null ? none : d.labels ?? ['Start', 'Slutt'])[f === 'a' ? 0 : 1]);
/** Øvelser har muskler i databasen. Oppvarming og tøying har dem i forklaringen. */
type Subject = Pick<Exercise, 'id' | 'name'> & Partial<Pick<Exercise, 'primary' | 'secondary' | 'en'>>;

function Figure({ art, id, name, frame }: { art: Art; id: string; name: string; frame: Frame }) {
  const d = art.DRAWINGS[id]!;
  const html = useMemo(() => art.figureSvg(d, frame), [id, frame]);
  const label = labelOf(d, frame);
  const stretch = frame === 'b' && !!d.b.mark;
  return (
    <span class="figure">
      <span role="img" aria-label={`Tegning av ${name}${label ? `, ${label.toLowerCase()}` : frame === 'a' ? ', første stilling' : ', andre stilling'}`} dangerouslySetInnerHTML={{ __html: html }} />
      {label && <span class="caption"><Name>{label}</Name>{stretch && <b>Skal strekke her</b>}</span>}
    </span>
  );
}

/** Egne bilder når de finnes, ellers tegningen. Er de skjult eller mangler, vises bare «Slik gjør du». */
export function ExerciseArt({ id, name, hidden, onOpen }: { id: string; name: string; hidden?: boolean; onOpen: () => void }) {
  const images = useLive(() => imagesOf(id), [id]);
  const art = useArt();
  if (!images || !art) return null;
  const own = images.length > 0;
  if (hidden || (!own && !art.DRAWINGS[id])) {
    return art.GUIDES[id] || own ? <button class="plain small how" onClick={onOpen}>Slik gjør du<Icon name="hoyre" small /></button> : null;
  }
  return (
    <button class={own ? 'own-images' : 'art'} aria-label={`Slik gjør du ${name}. Vis større`} onClick={onOpen}>
      {own ? images.map((i) => <img key={i.id} src={i.data} width={i.width} height={i.height} alt={`${name}, eget bilde ${i.slot + 1}`} />)
        : framesOf(art.DRAWINGS[id]!).map((f) => <Figure key={f} art={art} id={id} name={name} frame={f} />)}
    </button>
  );
}

/** Stort bilde: egne bilder først, og tegningen under. */
export function GuidePicture({ exercise: x }: { exercise: Subject }) {
  const images = useLive(() => imagesOf(x.id), [x.id]);
  const art = useArt();
  const [picked, setFrame] = useState<Frame | null>(null);
  if (!images || !art) return null;
  const d = art.DRAWINGS[x.id];
  const frames = d ? framesOf(d) : [], frame = picked ?? frames[0] ?? 'a';
  if (!d && !images.length) return null;
  return (
    <div class="stack">
      {images.map((i) => <img key={i.id} class="own-image" src={i.data} width={i.width} height={i.height} alt={`${x.name}, eget bilde ${i.slot + 1}`} />)}
      {d && (
        <>
          <div class="large"><Figure art={art} id={x.id} name={x.name} frame={frame} /></div>
          {!d.single && <div class="segments" role="group" aria-label="Velg tegning">
            {frames.map((f) => <button key={f} aria-pressed={f === frame} onClick={() => setFrame(f)}>{labelOf(d, f, ['Bilde 1', 'Bilde 2'])}</button>)}
          </div>}
        </>
      )}
    </div>
  );
}

/** «Kort sagt»: én setning om hva øvelsen er. */
export function Say({ id }: { id: string }) {
  const say = useArt()?.SHORT[id]?.say;
  return say ? <p class="body say">{say}</p> : null;
}

interface TextProps { exercise: Subject; place: string; /** Mangler når arket bare er til å lese. Da kan ingenting endres herfra. */ onImages?: () => void; /** Viser resten av forklaringen med en gang. */ full?: boolean }
/** Kort versjon først: muskler, steg, vanlig feil og tilpasning. Resten ligger bak «Les mer». */
export function GuideText({ exercise: x, place, onImages, full }: TextProps) {
  const art = useArt();
  const [open, setOpen] = useState(!!full);
  // Resten ligger under skjermkanten. Uten dette ser det ut som om ingenting skjer.
  const rest = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open && !full) rest.current?.scrollIntoView({ block: 'start' }); }, [open]);
  const loc = useLive(async () => (await db.locations.get(place)) ?? null, [place]);
  if (!art || loc === undefined) return null;
  const g = art.GUIDES[x.id], more = art.MORE[x.id];
  const steps = gearAnswer(x.id, loc?.gear)?.steps ?? g?.steps ?? [];
  const muscles = g?.muscles ?? [x.primary, ...(x.secondary ?? [])].filter(Boolean).join(', ');
  return (
    <>
      {muscles && <p><span class="muted">{onImages ? 'Muskler' : 'Kjennes i'}: </span>{muscles.charAt(0).toUpperCase() + muscles.slice(1)}</p>}
      {!onImages && art.SHORT[x.id] && <p><span class="muted">Du trenger: </span>{art.SHORT[x.id]!.needs}</p>}
      {onImages && loc && <GearChoice id={x.id} loc={loc} />}
      {g && (
        <>
          <ol class="routine">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
          <div><h3>Vanlig feil</h3><p class="soft">{g.mistake}</p></div>
          {g.joints && <div><h3>Tilpasning</h3><p class="soft">{g.joints}</p></div>}
        </>
      )}
      {more && (open ? (
        <div ref={rest} class="stack more">
          <div><h3>Utgangsstilling</h3><p class="soft">{more.start}</p></div>
          <div><h3>Bevegelse</h3><p class="soft">{more.move}</p></div>
          <div><h3>Pust</h3><p class="soft">{more.breath}</p></div>
          <div><h3>Her skal det kjennes</h3><p class="soft">{more.feel}</p></div>
          {more.tight && <div><h3>Når det er trangt</h3><p class="soft">{more.tight}</p></div>}
          <div><h3>Når du bør stoppe</h3><p class="soft">{more.stop}</p><p class="soft">{art.ALWAYS_STOP}</p></div>
        </div>
      ) : <button class="wide" onClick={() => setOpen(true)}>Les mer</button>)}
      {onImages && <button class="wide" onClick={onImages}>Egne bilder</button>}
    </>
  );
}

export function GuideSheet({ onClose, ...text }: TextProps & { onClose: () => void }) {
  const { exercise, full } = text;
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {exercise.en && <p class="en">{exercise.en}</p>}
      <Say id={exercise.id} />
      {!full && <GuidePicture exercise={exercise} />}
      <GuideText {...text} />
      {full && <GuidePicture exercise={exercise} />}
    </Sheet>
  );
}

/** Ark som bare er til å lese. Det starter, velger og endrer ingenting. */
function ReadSheet({ exercise, place, onClose }: { exercise: Subject; place: string; onClose: () => void }) {
  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {exercise.en && exercise.en !== exercise.name && <p class="en">{exercise.en}</p>}
      <GuidePicture exercise={exercise} />
      <Say id={exercise.id} />
      <GuideText exercise={exercise} place={place} />
    </Sheet>
  );
}

interface ReadProps { exercise: Subject; place?: string; /** Under navnet. */ sub?: ComponentChildren; /** Til høyre i raden, for eksempel målet. */ right?: ComponentChildren;
  /** Egen knapp utenfor raden, for eksempel «Velg». */ children?: ComponentChildren }
/** En rad i en liste. Et trykk på navnet åpner arket om øvelsen. Å velge den er alltid en egen knapp ved siden av. */
export function ReadRow({ exercise, place = '', sub, right, children }: ReadProps) {
  const [open, setOpen] = useState(false);
  return (
    <div class="read-row">
      <button class="item" aria-haspopup="dialog" onClick={() => setOpen(true)}><span><Name>{exercise.name}</Name>{sub}</span>{right && <span class="muted nowrap">{right}</span>}<Icon name="info" small class="soft" /></button>
      {children}
      {open && <ReadSheet exercise={exercise} place={place} onClose={() => setOpen(false)} />}
    </div>
  );
}
export const READ_HINT = 'Trykk på navnet for å lese om øvelsen.';
