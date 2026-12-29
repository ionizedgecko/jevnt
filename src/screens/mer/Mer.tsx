import { useState } from 'preact/hooks';
import { useLive } from '../../components/hooks';
import { Sheet } from '../../components/Sheet';
import { signal, unlockAudio } from '../../components/signal';
import { exportBackup, markBackedUp, restoreBackup } from '../../db/backup';
import { db } from '../../db/db';
import { importStartFile } from '../../db/seed';
import { describeBackup, parseBackup, type Backup } from '../../logic/backup';
import { num } from '../../logic/format';
import { loadsFor } from '../../logic/weights';
import type { Settings } from '../../types';

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const dateTime = (t: number | string) => new Date(t).toLocaleString('nb-NO', { dateStyle: 'medium', timeStyle: 'short' });

export function Mer() {
  const v = useLive(async () => ({
    settings: (await db.settings.get('app'))!, home: await db.locations.get('hjemme'), snapshot: await db.snapshots.orderBy('createdAt').last(),
    active: await db.sessions.where('status').equals('aktiv').count(),
  }), []);
  const persisted = useLive(async () => (await navigator.storage?.persisted?.()) ?? false, []);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Backup | null>(null);
  if (!v) return null;
  const { settings, home, snapshot } = v;
  const set = (patch: Partial<Settings>) => db.settings.update('app', { ...patch, updatedAt: Date.now() });
  const guard = async (f: () => Promise<string>) => {
    try { setMessage(await f()); } catch (e) { setMessage(`${e instanceof Error ? e.message : 'Noe gikk galt.'} Ingenting er endret.`); }
  };
  const file = (use: (text: string) => Promise<string>) => (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) void guard(async () => use(await f.text()));
  };
  const backup = () => guard(async () => {
    const b = await exportBackup();
    download(b.text, b.filename);
    await markBackedUp(b.sessions);
    return `Kopien ${b.filename} er sendt til nedlastinger. Kontroller at den ligger der, og flytt den gjerne til et trygt sted.`;
  });
  const info = pending && describeBackup(pending);
  const single = home && loadsFor(home, 'en manual')?.at(-1)?.kg;

  return (
    <main>
      <h1>Mer</h1>
      {message && <p class="card accent" role="status">{message}</p>}

      <section class="card">
        <h2>Sikkerhetskopi</h2>
        <p class="small muted">{settings.lastBackupAt ? `Sist lagret ${dateTime(settings.lastBackupAt)}.` : 'Du har ikke tatt noen kopi ennå.'} Treningsdataene finnes bare på denne telefonen.</p>
        <button class="primary wide" onClick={backup}>Lagre sikkerhetskopi</button>
        <label class="button wide">Gjenopprett fra fil<input type="file" accept=".json,application/json" class="hidden-file" onChange={file(async (t) => { setPending(parseBackup(t)); return ''; })} /></label>
        {snapshot && <button class="wide" onClick={() => guard(async () => { setPending(parseBackup(snapshot.json)); return ''; })}>Hent tilbake dataene fra før siste gjenoppretting</button>}
        <p class="small muted">{persisted ? 'Nettleseren har lovet å ikke rydde bort dataene.' : 'Nettleseren har ikke lovet varig lagring. Det blir ofte gitt når appen er installert.'}</p>
      </section>

      <section class="card">
        <h2>Utstyr hjemme</h2>
        {home?.barbell
          ? <p class="small muted">Stang opp til {num(loadsFor(home, 'stang')!.at(-1)!.kg)} kg.{home.dumbbells ? ` To manualer opp til ${num(loadsFor(home, 'to manualer')!.at(-1)!.kg)} kg hver. Én manual opp til ${num(single!)} kg.` : ''}</p>
          : <p class="small muted">Ikke lagt inn ennå. Velg den private startfilen fra telefonen.</p>}
        {home?.dumbbells && (
          <label class="check">
            <input type="checkbox" checked={home.dumbbells.singleConfirmed} onChange={(e) => db.locations.update('hjemme', { dumbbells: { ...home.dumbbells!, singleConfirmed: e.currentTarget.checked }, updatedAt: Date.now() })} />
            Jeg har sjekket at alle skivene får plass på én manual
          </label>
        )}
        <label class="button wide">Les inn startfil<input type="file" accept=".json,application/json" class="hidden-file" onChange={file(importStartFile)} /></label>
      </section>

      <section class="card">
        <h2>Under økten</h2>
        <label class="check"><input type="checkbox" checked={settings.sound} onChange={(e) => set({ sound: e.currentTarget.checked })} />Lyd når pausen er over</label>
        <label class="check"><input type="checkbox" checked={settings.vibration} onChange={(e) => set({ vibration: e.currentTarget.checked })} />Vibrasjon når pausen er over</label>
        <button class="wide" onClick={() => { unlockAudio(); signal(settings.sound, settings.vibration); }}>Prøv signalet</button>
        <p class="small muted">Signalet virker når appen er åpen. Er skjermen låst eller en annen app åpen, kan det utebli. Tiden er likevel riktig når du kommer tilbake.</p>
      </section>

      <section class="card">
        <h2>Utseende</h2>
        <div class="segments" role="group" aria-label="Tema">
          {(['mørk', 'lys'] as const).map((t) => <button key={t} aria-pressed={settings.theme === t} onClick={() => set({ theme: t })}>{t === 'mørk' ? 'Mørkt' : 'Lyst'}</button>)}
        </div>
      </section>
      <p class="small muted">Jevnt gir treningsforslag, ikke medisinske råd. Rådene fra din egen behandler går foran.</p>

      {pending && info && (
        <Sheet title="Erstatte alle data?" onClose={() => setPending(null)}>
          <p>Kopien er fra {dateTime(info.exportedAt)} og har {info.sessions} økter og {info.sets} sett.</p>
          <p>Alt som ligger i appen nå, blir erstattet.{v.active ? ' Det gjelder også den uferdige økten.' : ''} Dagens data lagres først i appen, så du kan hente dem tilbake.</p>
          <button class="primary wide" onClick={() => { const b = pending; setPending(null); void guard(async () => { await restoreBackup(b); return 'Kopien er hentet tilbake.'; }); }}>Erstatt med kopien</button>
          <button class="wide" onClick={() => setPending(null)}>Avbryt</button>
        </Sheet>
      )}
    </main>
  );
}
