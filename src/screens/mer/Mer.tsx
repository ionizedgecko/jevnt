import { useState } from 'preact/hooks';
import { go, useLive } from '../../components/hooks';
import { Icon } from '../../components/Icon';
import { EndDateSheet } from '../../components/EndDate';
import { Sheet } from '../../components/Sheet';
import { Switch } from '../../components/Switch';
import { ABOUT } from '../../data/about';
import { READY_CHOICES, READY_SEC } from '../../logic/hold';
import { SWITCH_CHOICES, SWITCH_SEC } from '../../logic/routine';
import { download, shareFile } from '../../components/share';
import { type Signal, signal, unlockAudio, type VibrationResult } from '../../components/signal';
import { exportBackup, markBackedUp, restoreBackup } from '../../db/backup';
import { db } from '../../db/db';
import { usePrevious } from '../../db/setup';
import { imageSummary } from '../../db/images';
import { importStartFile } from '../../db/seed';
import { describeBackup, parseBackup, type Backup } from '../../logic/backup';
import { estimateBackup, sizeText } from '../../logic/image';
import { kitText } from '../../logic/kit';
import { accessList, accessText, currentAccess } from '../../logic/access';
import { dateText } from '../../logic/move';
import { byPlace } from '../../logic/place';
import type { Location, Settings } from '../../types';

const dateTime = (t: number | string) => new Date(t).toLocaleString('nb-NO', { dateStyle: 'medium', timeStyle: 'short' });

export function Mer() {
  const v = useLive(async () => ({
    settings: (await db.settings.get('app'))!, home: await db.locations.get('hjemme'), places: (await db.locations.toArray()).sort(byPlace), snapshot: await db.snapshots.orderBy('createdAt').last(),
    active: await db.sessions.where('status').equals('aktiv').count(),
  }), []);
  const size = useLive(async () => {
    const [sessions, exercises, sets, steps] = await Promise.all([db.sessions.count(), db.sessionExercises.count(), db.sets.count(), db.routineSteps.count()]);
    return { data: estimateBackup({ sessions, exercises, sets, steps }), images: await imageSummary() };
  }, []);
  const persisted = useLive(async () => (await navigator.storage?.persisted?.()) ?? false, []);
  const [message, setMessage] = useState('');
  const [test, setTest] = useState<VibrationResult | null>(null);
  const [about, setAbout] = useState(false);
  const [ending, setEnding] = useState<Location | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [pending, setPending] = useState<Backup | null>(null);
  if (!v) return <main />;
  const { settings, home, snapshot } = v;
  const access = v.places.find((l) => l.id === 'senter')?.access, now = currentAccess(access, Date.now());
  const withImages = settings.backupImages ?? true;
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
    const b = await exportBackup(withImages);
    download(b.text, b.filename, 'application/json');
    await markBackedUp(b.sessions);
    return `Kopien ${b.filename} er sendt til nedlastinger. Bruk «Del» hvis du også vil ha den et annet sted enn på telefonen.`;
  });
  const share = () => guard(async () => {
    const b = await exportBackup(withImages), name = b.filename.replace(/\.json$/, '.txt'), result = await shareFile(b.text, name);
    if (result === 'delt') { await markBackedUp(b.sessions); return `Kopien ${name} er sendt dit du valgte. Kontroller gjerne at den ligger der.`; }
    return result === 'avbrutt' ? 'Delingen ble avbrutt. Ingen kopi er sendt.' : 'Denne nettleseren kan ikke dele filen. Bruk «Lagre sikkerhetskopi», og flytt filen fra Nedlastinger.';
  });
  const play = (kind: Signal) => { unlockAudio(); setTest(signal(settings, kind)); };
  const info = pending && describeBackup(pending);

  return (
    <main>
      <h1>Mer</h1>
      {message && <p class="notice" role="status">{message}</p>}

      <section class="group">
        <h2>Sikkerhetskopi</h2>
        <button class="primary" onClick={backup}>Lagre sikkerhetskopi</button>
        <button class="wide" onClick={share}>Del sikkerhetskopi</button>
        <p class="small soft">«Lagre» legger filen i Nedlastinger på telefonen. Med «Del» velger du selv hvor den sendes, for eksempel til Google Disk.</p>
        <p class="small muted">{settings.lastBackupAt ? `Sist lagret ${dateTime(settings.lastBackupAt)}.` : 'Du har ikke tatt noen kopi ennå.'} Treningsdataene finnes bare på denne telefonen.{persisted ? '' : ' Nettleseren har ikke lovet varig lagring, så ta kopi jevnlig.'}</p>
        {size && <p class="small soft">Anslått størrelse på kopien: {sizeText(size.data + (withImages ? size.images.bytes : 0))}</p>}
        <ul class="list end">
          {size && size.images.count > 0 && <li class="flat"><Switch checked={withImages} onChange={(on) => set({ backupImages: on })}>Ta med egne bilder<span class="sub">{size.images.count} {size.images.count === 1 ? 'bilde' : 'bilder'}, {sizeText(size.images.bytes)}</span></Switch></li>}
          <li><button class="item" onClick={() => go('eksport')}><span>Eksport<small>Rapport til PDF, og fil til Excel</small></span><Icon name="hoyre" small /></button></li>
          <li><label class="item link"><span>Gjenopprett fra fil</span><Icon name="hoyre" small /><input type="file" accept=".json,.txt,application/json,text/plain" class="hidden-file" onChange={file(async (t) => { setPending(parseBackup(t)); return ''; })} /></label></li>
          {snapshot && <li><button class="item" onClick={() => guard(async () => { setPending(parseBackup(snapshot.json)); return ''; })}><span>Angre siste gjenoppretting<small>Henter dataene fra rett før</small></span><Icon name="hoyre" small /></button></li>}
        </ul>
      </section>

      <section class="group">
        <h2>Hjelp</h2>
        <ul class="list end"><li><button class="item" onClick={() => go('claude')}><span>Spør Claude<small>Lag en tekst du selv limer inn. Appen sender ingenting.</small></span><Icon name="hoyre" small /></button></li></ul>
      </section>

      <section class="group">
        <h2>Programmet</h2>
        <ul class="list end">
          <li><button class="item" onClick={() => go('oppsett')}><span>Kjør oppsettet<small>Svar på noen spørsmål, og få et forslag</small></span><Icon name="hoyre" small /></button></li>
          {settings.previous && <li><button class="item" onClick={() => setUndoing(true)}><span>Forrige program<small>Fra før {settings.previous.kind === 'utstyr' ? 'du byttet øvelser' : 'oppsettet'} {dateTime(settings.previous.at)}</small></span><Icon name="hoyre" small /></button></li>}
        </ul>
      </section>

      <section class="group">
        <h2>Under økten</h2>
        <ul class="list end">
          <li class="flat"><Switch checked={!settings.hideArt} onChange={(on) => set({ hideArt: !on })}>Vis bilder av øvelsene</Switch></li>
          <li class="flat"><Switch checked={settings.sound} onChange={(on) => set({ sound: on })}>Lyd<span class="sub">Ett signal ved bytte av side, to når øvelsen eller hvilen er ferdig</span></Switch></li>
          <li class="flat"><Switch checked={settings.vibration} onChange={(on) => set({ vibration: on })}>Vibrasjon<span class="sub">Sammen med lyden</span></Switch></li>
          <li class="flat"><Switch checked={!!settings.autoNext} onChange={(on) => set({ autoNext: on })}>Gå videre av seg selv<span class="sub">Gjelder oppvarming og tøying. Av: appen venter på «Neste» etter hver øvelse.</span></Switch></li>
        </ul>
        <h3 id="lydstyrke">Lydstyrke</h3>
        <div class="segments" role="group" aria-labelledby="lydstyrke">
          {(['vanlig', 'høy'] as const).map((l) => <button key={l} aria-pressed={l === (settings.volume ?? 'vanlig')} onClick={() => set({ volume: l })}>{l === 'høy' ? 'Høy' : 'Vanlig'}</button>)}
        </div>
        <button class="wide" onClick={() => play('ferdig')}>Prøv lyden</button>
        <div><h3 id="byttetid">Byttetid i oppvarming og tøying</h3><p class="small muted">Tid til å flytte deg før klokken starter.</p></div>
        <div class="segments" role="group" aria-labelledby="byttetid">
          {SWITCH_CHOICES.map((s) => <button key={s} aria-pressed={s === (settings.switchSec ?? SWITCH_SEC)} onClick={() => set({ switchSec: s })}>{s} sek</button>)}
        </div>
        <div><h3 id="klartid">Klar til øvelser på tid</h3><p class="small muted">Tid til å komme på plass før klokken teller, for eksempel i planke.</p></div>
        <div class="segments" role="group" aria-labelledby="klartid">
          {READY_CHOICES.map((s) => <button key={s} aria-pressed={s === (settings.readySec ?? READY_SEC)} onClick={() => set({ readySec: s })}>{s} sek</button>)}
        </div>
      </section>

      <section class="group">
        <h2>Treningssteder</h2>
        <ul class="list end">
          <li><button class="item" onClick={() => go('tilgang')}><span>Tilgang til treningssenter<small>{now ? accessText(now) : accessList(access).length ? 'Ingen tilgang nå' : 'Ikke lagt inn'}</small></span><Icon name="hoyre" small /></button></li>
          {v.places.filter((l) => l.id !== 'senter').map((l) => <li key={l.id}><button class="item" onClick={() => setEnding(l)}><span>{l.name}<small>Sluttdato</small></span><span class="soft right">{l.endDate ? dateText(l.endDate) : 'Ingen'}</span><Icon name="hoyre" small /></button></li>)}</ul>
      </section>

      <section class="group">
        <h2>Utstyr hjemme</h2>
        <p class="small muted">{(home && kitText(home)) || (home?.kitSeen ? 'Vektene er ikke lagt inn. Du velger dem selv.' : 'Ikke lagt inn ennå.')}</p>
        <ul class="list end">
          <li><button class="item" onClick={() => go('utstyr')}><span>Endre utstyr hjemme<small>Vekter, benk, strikk og kondisjon</small></span><Icon name="hoyre" small /></button></li>
          {home?.dumbbells && (
            <li class="flat"><Switch checked={home.dumbbells.singleConfirmed} onChange={(on) => db.locations.update('hjemme', { dumbbells: { ...home.dumbbells!, singleConfirmed: on }, updatedAt: Date.now() })}>
              Alle skivene får plass på én manual<span class="sub">Slå på når du har sjekket det</span>
            </Switch></li>
          )}
          <li><label class="item link"><span>Les inn startfil</span><Icon name="hoyre" small /><input type="file" accept=".json,application/json" class="hidden-file" onChange={file(importStartFile)} /></label></li>
        </ul>
      </section>

      <section class="group">
        <h2>Utseende</h2>
        <ul class="list end"><li class="flat"><Switch checked={settings.theme === 'lys'} onChange={(on) => set({ theme: on ? 'lys' : 'mørk' })}>Lyst tema</Switch></li></ul>
      </section>
      <section class="group">
        <h2>Om</h2>
        <ul class="list end"><li><button class="item" onClick={() => setAbout(true)}><span>Om Jevnt<small>Hva appen er, og ikke er</small></span><Icon name="hoyre" small /></button></li></ul>
      </section>

      {about && <Sheet title="Om Jevnt" onClose={() => setAbout(false)}><p>{ABOUT}</p></Sheet>}

      {test && (
        <Sheet title="Prøv lyden" onClose={() => setTest(null)}>
          <div class="row"><button class="push-even" onClick={() => play('bytte')}>Bytte av side</button><button class="push-even" onClick={() => play('ferdig')}>Ferdig</button></div>
          <p class="small soft">Bytte av side er ett signal. Ferdig er to. {settings.sound ? 'Lyden følger medievolumet på telefonen, det samme som musikken.' : 'Lyden er slått av i appen.'}</p>
          <ul class="list" role="status">
            <li class="row between"><span>Vibrasjon er slått på i appen</span><strong>{settings.vibration ? 'Ja' : 'Nei'}</strong></li>
            <li class="row between"><span>Nettleseren støtter vibrasjon</span><strong>{test === 'støttes ikke' ? 'Nei' : 'Ja'}</strong></li>
            <li class="row between"><span>Nettleseren godtok forsøket</span><strong>{test === 'godtatt' ? 'Ja' : 'Nei'}</strong></li>
          </ul>
          {test === 'støttes ikke' ? <p>Denne nettleseren kan ikke vibrere. Prøv Chrome på Android.</p> : (
            <>
              <p>Kjente du at telefonen vibrerte? Hvis ikke, sjekk dette på telefonen:</p>
              <ol class="routine small">
                <li>Står telefonen på lydløs? Da stopper Chrome vibrasjonen, selv om forsøket godtas. Velg lyd eller vibrering, og test på nytt.</li>
                <li>Åpne Innstillinger, og søk etter «vibrasjon». Slå på vibrasjon, også for medier og berøring hvis telefonen har egne valg for det.</li>
                <li>Slå av strømsparing, og test på nytt.</li>
                <li>Oppdater Chrome i Play Butikk.</li>
              </ol>
            </>
          )}
          <p class="small muted">Signalet virker når appen er åpen. Er skjermen låst eller en annen app åpen, kan det utebli. Tiden er likevel riktig når du kommer tilbake.</p>
        </Sheet>
      )}
      {undoing && settings.previous && (
        <Sheet title="Hente tilbake forrige program?" onClose={() => setUndoing(false)}>
          {settings.previous.kind === 'utstyr' ? <p>Øvelsene hjemme fra før du byttet dem {dateTime(settings.previous.at)}, kommer tilbake. Endringer du har gjort i hjemmeprogrammet etterpå, forsvinner. Utstyret du har lagt inn, blir stående.</p>
            : <p>Øvelsene, dagene i uka, stedet og valgene fra før oppsettet {dateTime(settings.previous.at)} kommer tilbake. Endringer du har gjort i programmet etterpå, forsvinner.</p>}
          <p class="soft">Økter, vekter og rekorder røres ikke.{v.active ? ' Økten som pågår, endres ikke.' : ''}</p>
          <button class="primary" onClick={() => { setUndoing(false); void guard(async () => { await usePrevious(); return 'Det forrige programmet er tilbake.'; }); }}>Hent tilbake</button>
          <button class="plain wide" onClick={() => setUndoing(false)}>Avbryt</button>
        </Sheet>
      )}
      {ending && <EndDateSheet loc={ending} onClose={() => setEnding(null)} />}
      {pending && info && (
        <Sheet title="Erstatte alle data?" onClose={() => setPending(null)}>
          <p>Kopien er fra {dateTime(info.exportedAt)} og har {info.sessions} økter og {info.sets} sett{info.images ? ` og ${info.images} ${info.images === 1 ? 'eget bilde' : 'egne bilder'}` : ''}.</p>
          {info.images === null && !!size?.images.count && <p>Kopien er uten bilder. De egne bildene på telefonen blir stående.</p>}
          <p>Alt som ligger i appen nå, blir erstattet.{v.active ? ' Det gjelder også den uferdige økten.' : ''} Dagens data lagres først i appen, så du kan hente dem tilbake.</p>
          <button class="primary" onClick={() => { const b = pending; setPending(null); void guard(async () => { await restoreBackup(b); return 'Kopien er hentet tilbake.'; }); }}>Erstatt med kopien</button>
          <button class="plain wide" onClick={() => setPending(null)}>Avbryt</button>
        </Sheet>
      )}
    </main>
  );
}
