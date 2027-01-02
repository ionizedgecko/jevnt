import { useRef, useState } from 'preact/hooks';
import { ExercisePicker } from '../../components/ExercisePicker';
import { useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { NoteField } from '../../components/NoteField';
import { canShare, copyText, shareText } from '../../components/share';
import { Sheet } from '../../components/Sheet';
import { Switch } from '../../components/Switch';
import { dayText } from '../../components/text';
import { claudeView, deleteQuestion, makePrompt, saveQuestion, setGoals } from '../../db/claude';
import { GOALS_MAX, missingParts, type Part, PARTS, PRESETS, type PresetId, PRIVATE_PARTS, PROMPT_MAX, QUESTION_MAX, type Weeks, WEEKS } from '../../logic/prompt';
import type { Question } from '../../types';

const NAME: Record<Part, string> = { 'mål': 'Mål', program: 'Program', 'økter': 'Styrkeøkter', 'øvelse': 'Valgt øvelse', rekorder: 'Rekorder', kondisjon: 'Kondisjon', utstyr: 'Utstyr', dagsform: 'Dagsform', vondt: 'Vondt', notater: 'Notater' };
const SUB: Partial<Record<Part, string>> = { dagsform: 'Energi og ledd før øktene', vondt: 'Hva som gjorde vondt, og hvilke ledd', notater: 'Det du selv har skrevet' };
const and = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} og ${list.at(-1)}` : list[0] ?? '');

/** Lager en tekst jeg selv limer inn i Claude. Appen sender aldri noe. */
export function Claude({ exerciseId: from, start = null }: { exerciseId: string | null; start?: PresetId | null }) {
  const [preset, setPreset] = useState<PresetId | null>(from ? 'fast' : start);
  const [exerciseId, setExercise] = useState<string | null>(from);
  /** Null så lenge jeg ikke har skrevet noe selv. Da følger teksten hurtigstarten. */
  const [own, setOwn] = useState<string | null>(null);
  const [parts, setParts] = useState<ReadonlySet<Part>>(() => new Set(PRESETS.find((p) => p.id === (start ?? 'fast'))!.parts));
  const [weeks, setWeeks] = useState<Weeks>(() => PRESETS.find((p) => p.id === start)?.weeks ?? 8);
  const [picker, setPicker] = useState(false);
  const [open, setOpen] = useState<Question | null>(null);
  const [made, setMade] = useState<{ id: string; key: string; text: string; notes: string[] } | null>(null);
  const [show, setShow] = useState(false);
  const [status, setStatus] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const v = useLive(() => claudeView(weeks, exerciseId), [weeks, exerciseId]);
  if (!v) return <main />;

  const chosen = PRESETS.find((p) => p.id === preset);
  const question = own ?? chosen?.question(v.exercise?.name ?? null) ?? '';
  const pick = (id: PresetId) => { const p = PRESETS.find((x) => x.id === id)!; setPreset(id); setOwn(null); setParts(new Set(p.parts)); setWeeks(p.weeks); };
  const toggle = (p: Part, on: boolean) => { const next = new Set(parts); if (on) next.add(p); else next.delete(p); setParts(next); if (p === 'øvelse' && on && !exerciseId) setPicker(true); };
  const needs = !!chosen?.needsExercise || parts.has('øvelse');
  const ready = !!question.trim() && (!needs || !!v.exercise);
  const missing = chosen ? missingParts(chosen, question, parts, v.hints) : [];
  const key = JSON.stringify([question, [...parts].sort(), weeks, exerciseId, v.goals]);

  const view = async () => {
    // Går jeg frem og tilbake uten å endre valgene, beholdes det jeg har rettet i teksten.
    if (made?.key !== key) setMade({ id: crypto.randomUUID(), key, ...await makePrompt({ question, parts, weeks, exerciseId: parts.has('øvelse') ? exerciseId : null }) });
    setStatus('');
    setShow(true);
  };
  const sub = (p: Part) => (p === 'øvelse' ? v.exercise?.name ?? 'Ingen øvelse valgt' : p === 'program' || p === 'utstyr' ? v.place : p === 'mål' && !v.goals.trim() ? 'Skriv gjerne inn målene dine under' : SUB[p]);
  const row = (p: Part) => <li key={p} class="flat"><Switch checked={parts.has(p)} onChange={(on) => toggle(p, on)}>{NAME[p]}{sub(p) && <span class="sub">{sub(p)}</span>}</Switch></li>;

  if (show && made) {
    const hidden = PRIVATE_PARTS.filter((p) => parts.has(p));
    const finish = async (ok: boolean, good: string, bad: string) => { if (ok) await saveQuestion(made.id, question.trim(), made.text); setStatus(ok ? good : bad); };
    const copy = async () => finish(await copyText(made.text, field.current), 'Kopiert. Åpne Claude og lim inn teksten.', 'Kunne ikke kopiere. Hold fingeren på teksten, velg alt og kopier.');
    const share = async () => { const r = await shareText(made.text); if (r !== 'avbrutt') await finish(r === 'delt', 'Delt.', 'Kunne ikke dele. Bruk «Kopier».'); };
    return (
      <>
        <main class="prompt">
          <button class="plain back" onClick={() => setShow(false)}><Icon name="venstre" />Endre valgene</button>
          <div><h1>Les gjennom</h1><p class="soft body">Alt under blir med. Rett eller slett det du vil. Appen sender ingenting selv.</p></div>
          {hidden.length > 0 && <p class="notice">Teksten har med private opplysninger: {and(hidden.map((p) => NAME[p].toLowerCase()))}.</p>}
          {made.notes.map((n) => <p key={n} class="soft small">{n}</p>)}
          <textarea ref={field} class="prompt-text" aria-label="Teksten til Claude" maxLength={PROMPT_MAX} value={made.text} onInput={(e) => { setMade({ ...made, text: e.currentTarget.value }); setStatus(''); }} />
          <p class="small muted">{made.text.length.toLocaleString('nb-NO')} av høyst {PROMPT_MAX.toLocaleString('nb-NO')} tegn</p>
        </main>
        <div class="foot">
          <p class="small center" role="status">{status}</p>
          <button class="primary" disabled={!made.text.trim()} onClick={copy}>Kopier</button>
          {canShare() && <button class="wide" disabled={!made.text.trim()} onClick={share}>Del</button>}
        </div>
      </>
    );
  }

  return (
    <>
      <main>
        <button class="plain back" onClick={() => history.back()}><Icon name="venstre" />Tilbake</button>
        <div><h1>Spør Claude</h1><p class="soft body">Appen lager en tekst som du selv limer inn i Claude. Ingenting sendes herfra.</p></div>
        <div class="chips" role="group" aria-label="Hva vil du spørre om?">
          {PRESETS.map((p) => <button key={p.id} aria-pressed={p.id === preset} onClick={() => pick(p.id)}>{p.name}</button>)}
        </div>
        {chosen && (
          <>
            {needs && <button class="item notice" onClick={() => setPicker(true)}><span>Øvelse</span><span class="soft right">{v.exercise?.name ?? 'Velg'}</span><Icon name="hoyre" small /></button>}
            <label class="note">Spørsmålet ditt<textarea rows={3} maxLength={QUESTION_MAX} value={question} onInput={(e) => setOwn(e.currentTarget.value)} /></label>
            {missing.length > 0 && <p class="notice" role="status">Svaret kan bli bedre med {and(missing.map((p) => NAME[p].toLowerCase()))}. Det er av til du slår det på selv.</p>}
            <section class="group">
              <h2>Dette blir med</h2>
              <ul class="list end">{PARTS.map(row)}</ul>
              {parts.has('mål') && <NoteField label="Målene dine, lagres på telefonen" saved="Målene er lagret" rows={2} maxLength={GOALS_MAX} value={v.goals} onSave={setGoals} />}
              <h3 id="uker">Hvor langt tilbake</h3>
              <div class="segments" role="group" aria-labelledby="uker">{WEEKS.map((w) => <button key={w} aria-pressed={w === weeks} onClick={() => setWeeks(w)}>{w} uker</button>)}</div>
            </section>
            <section class="group">
              <h2>Privat</h2>
              <p class="small muted">Er av hver gang, til du slår det på.</p>
              <ul class="list end">{PRIVATE_PARTS.map(row)}</ul>
              <p class="small muted">Kroppsmål finnes ikke i appen ennå. Egne bilder kan aldri tas med.</p>
            </section>
          </>
        )}
        {v.questions.length > 0 && (
          <section class="group">
            <h2>Tidligere spørsmål</h2>
            <ul class="list end">{v.questions.slice(0, 20).map((q) => <li key={q.id}><button class="item" onClick={() => { setStatus(''); setOpen(q); }}><span class="clip">{q.question}</span><span class="muted small nowrap">{dayText(q.createdAt)}</span><Icon name="hoyre" small /></button></li>)}</ul>
          </section>
        )}
      </main>
      {chosen && (
        <div class="foot">
          <button class="primary" disabled={!ready} onClick={view}>Vis teksten</button>
          {!ready && <p class="small muted center">{!question.trim() ? 'Skriv et spørsmål først.' : 'Velg øvelsen først.'}</p>}
        </div>
      )}
      {picker && <ExercisePicker title="Velg øvelse" onClose={() => setPicker(false)} onPick={(id) => { setExercise(id); setPicker(false); }} />}
      {open && <OldQuestion q={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function OldQuestion({ q, onClose }: { q: Question; onClose: () => void }) {
  const [status, setStatus] = useState('');
  const [sure, setSure] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <Sheet title={dayText(q.createdAt)} onClose={onClose}>
      <p>{q.question}</p>
      <textarea ref={field} class="old-text" readOnly aria-label="Teksten som ble laget" value={q.prompt} />
      <p class="small center" role="status">{status}</p>
      <button class="main-button" onClick={async () => setStatus(await copyText(q.prompt, field.current) ? 'Kopiert.' : 'Kunne ikke kopiere.')}>Kopier igjen</button>
      {sure ? <button class="plain warn wide" onClick={async () => { await deleteQuestion(q.id); onClose(); }}>Slett for godt</button>
        : <button class="plain warn wide" onClick={() => setSure(true)}>Slett spørsmålet</button>}
    </Sheet>
  );
}
