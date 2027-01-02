import type { Hurt, Past } from './logic/progression';

/** Datamodellen. Alle rader har stabil id og tidspunkt for opprettelse og endring (ms). */
export interface Row { id: string; createdAt: number; updatedAt: number }

export type Muscle = 'bryst' | 'rygg' | 'skuldre' | 'biceps' | 'triceps' | 'forside lår' | 'bakside lår' | 'sete' | 'legger' | 'mage' | 'underarmer';
export type Equipment = 'maskin' | 'kabel' | 'en manual' | 'to manualer' | 'stang' | 'assistert' | 'kropp' | 'bære' | 'kettlebell' | 'strikk';
export type ExerciseType = 'vekt' | 'assistert' | 'kroppsvekt' | 'distanse' | 'tid';
export type Joint = 'kne' | 'fot' | 'ankel' | 'hofte' | 'rygg' | 'skulder' | 'albue' | 'håndledd' | 'fingre' | 'nakke';

export interface Exercise extends Row {
  name: string; primary: Muscle; secondary: Muscle[]; equipment: Equipment; type: ExerciseType;
  perSide?: boolean; cue: string; alternatives: string[];
  /** Navnet som ofte står på maskinen, når det er et annet enn det norske. */
  en?: string;
}

export interface Program extends Row { name: string; locationId: string }

export type RoutinePart = 'oppvarming' | 'kondisjon' | 'toying';
export interface Routine { part: RoutinePart; title: string; minutes: number; items: string[];
  /** Listen når jeg har byttet eller fjernet noe. Ellers brukes standarden i `src/data/moves.ts`. */
  moves?: string[];
  /** Ny øvelse → øvelsen den erstattet i standardlisten. */
  swaps?: Record<string, string>;
  /** Balansetrinnet i «Trinn for trinn», når det ligger i oppvarmingen. `next` er trinnet jeg prøver, i `tries` av rundene. */
  balance?: { step: string; next?: string; tries?: number };
}
export type Side = 'venstre' | 'høyre';
/** Hvor jeg er i oppvarmingen eller tøyingen. Lagres hele tiden, så klokken er riktig etter at appen har vært lukket. */
export interface RoutineRun {
  part: RoutinePart; key: string; /** «ferdig»: øvelsen er gjort, og appen venter på «Neste». */ stage: 'klar' | 'aktiv' | 'ferdig';
  /** Når klokken går ut. Null når den står. */
  endsAt: number | null;
  /** Millisekunder igjen når klokken står. Null når steget ikke har klokke. */
  left: number | null;
}
/** Innholdet i en økt med bare tøying. */
export interface StretchPlan { minutes: number; moves: { id: string; rounds: number; sec?: number }[] }

export type Workout = WorkoutTemplate;
export interface WorkoutTemplate extends Row {
  programId: string; name: string; short: string; order: number; routines: Routine[];
}

/** Målene for en øvelse. reps, meter eller sekunder, avhengig av øvelsens type. */
export interface Targets {
  sets: number; min: number; max: number;
  easySets: number; easyMin: number; easyMax: number;
  restSec: number;
  /** Gjøres alltid i rolig tempo. Har egen fremgang, atskilt fra samme øvelse i vanlig tempo. */
  slow?: boolean;
}
export interface TemplateExercise extends Row, Targets { workoutId: string; exerciseId: string; order: number;
  /** Ekstra fokus fra oppsettet. Er ikke med i rolig start. */
  afterEasy?: boolean;
  /** Veien i «Trinn for trinn» som styrer raden, og det som sto her før. */
  path?: PathId; was?: { exerciseId: string } & Targets;
  /** Bare mens økten settes sammen. Lagres aldri i programmet. */
  on?: Stage }

export type PathId = 'pushup' | 'pullup' | 'planke' | 'hofteloft' | 'stol' | 'gulv' | 'balanse' | 'poser' | 'gange' | 'trapper';
/** Trinnet en øvelse i økten hører til. */
export interface Stage { id: PathId; step: string;
  /** Øvelsen er neste trinn, som jeg prøver. */
  trying?: boolean;
  /** Samme øvelse på begge trinn: så mange av settene, de første, gjelder neste trinn. */
  next?: string; tries?: number }
/** En vei jeg følger, eller har fulgt. */
export interface PathState { id: PathId;
  /** Trinnet jeg startet på, og når. */
  start: string; startedAt: number;
  /** Trinnet jeg er på, og trinnet som er målet mitt. */
  step: string; goal: string;
  /** Økter etter dette teller mot neste trinn. */
  at: number;
  /** Når jeg sa ja til å prøve neste trinn. */
  tryAt?: number | null; next?: string | null;
  /** «Ikke ennå» eller «Bli her». */
  laterAt?: number | null;
  /** Trinn jeg har klart, og når. De blir stående. */
  reached: Record<string, number>;
  /** Vekten målet gjelder, på det siste trinnet med handleposer. */
  kg?: number | null;
  /** Avsluttet. Det jeg har klart, huskes. */
  ended?: boolean }

export type Phase = 'rolig' | 'styrke';
export type Readiness = 'god' | 'middels' | 'dårlig';
/** Dagsformen jeg oppga før økten. */
export interface Form {
  energy: Readiness; body: Readiness;
  /** Leddene som er vonde i dag. */
  joints: Joint[];
  /** Hovent, varmt eller tydelig verre enn vanlig. */
  swollen?: boolean;
}
export type CardioType = 'rolig' | 'kort' | 'intervaller' | '4x4' | 'fri';
export interface CardioStep { kind: 'varm' | 'jobb' | 'pause' | 'rolig' | 'ned'; sec: number }
/** `elapsed` er millisekunder før siste start. `since` er når klokken sist ble startet, eller null når den står. */
export interface CardioClock { elapsed: number; since: number | null }
export interface Cardio {
  type: CardioType; activity: string; steps: CardioStep[]; clock: CardioClock;
  /** Tiden og rundene som ble gjort. Settes når økten avsluttes. */
  minutes: number | null; rounds: number | null;
  km: number | null; resistance: number | null; pulse: number | null;
  /** 1–10. */
  effort: number | null;
  /** Ledd som ble verre. Tom liste betyr ingen, null betyr ikke besvart. */
  worse: Joint[] | null;
  /** Trapper: trinnet på veien, og om jeg gikk uten pause. */
  stairs?: { step: string; ok: boolean | null };
}
/** Klokken på et sett som går på tid. Lagres, så tiden er riktig etter at appen har vært i bakgrunnen eller lukket. */
export interface HoldRun { ex: string; exerciseId: string; slot: number; goal: number; cap: number;
  /** Samme tid på hver side. `side` er siden jeg er på, og `first` er tiden på den første. */
  sides: boolean; side: 0 | 1; first?: number;
  stage: 'klar' | 'aktiv' | 'ferdig';
  /** Når klokken starter, eller startet. Null når den venter på meg. */
  at: number | null;
  /** Sekundene jeg får til å gjøre meg klar. */
  wait: number;
  /** Signalet for målet er gitt. */
  reached?: boolean;
  /** Tiden som ble målt. */
  sec?: number }
export interface Session extends Row {
  locationId: string; workoutId: string | null; name: string;
  startedAt: number; endedAt: number | null;
  /** «utkast» er en økt jeg legger inn i etterkant, og som ikke er lagret ennå. */
  status: 'aktiv' | 'fullført' | 'utkast';
  phase: Phase; bonus: boolean; short: boolean; light: boolean; blockId: string | null;
  rating: number | null; note: string; currentIndex: number;
  /** Når pausen er ferdig. Lagres, så klokken er riktig også etter at appen har vært lukket. */
  restEndsAt: number | null;
  /** Mangler på økter fra før tøying kunne gjøres alene. De er alle styrkeøkter. */
  kind?: 'styrke' | 'tøying' | 'kondisjon';
  /** Kondisjon: hele økten, eller et tillegg etter styrken. */
  cardio?: Cardio | null;
  /** Delen av økten som vises. */
  part?: RoutinePart | 'styrke';
  run?: RoutineRun | null;
  hold?: HoldRun | null;
  stretch?: StretchPlan;
  /** Mindre økt enn hele programmet. Teller som en vanlig økt. Mangler i full økt og i økter fra før størrelsene kom. */
  size?: 'liten' | 'middels';
  /** «Bare noen øvelser»: jeg valgte dem selv. */
  picked?: boolean;
  /** Vanlig oppvarming i en liten økt. */
  fullWarm?: boolean;
  /** Færre enn tre øvelser gjort. Da går ikke rolig start videre. Mangler i økter fra før regelen kom. */
  few?: boolean;
  /** «Lang økt». Teller som en vanlig økt. */
  long?: boolean;
  /** Del av en lettere uke mellom periodene. Teller i ukemålet, men ikke i perioden. */
  easyWeek?: boolean;
  /** Lagret uten å telle i ukemål, periode og A/B-rekke. Settene er fortsatt historikk for vektene. */
  uncounted?: boolean;
  /** Mangler når jeg hoppet over dagsformen. */
  form?: Form | null;
  /** Når en avsluttet økt sist ble rettet. */
  editedAt?: number;
  /** Det som skjedde på veiene i «Trinn for trinn» i denne økten. */
  pathNotes?: string[];
  /** Lagt inn i etterkant. */
  late?: boolean;
}

/** Det jeg så om øvelsen da økten startet: forrige gang, notat og smertemarkering. */
export interface Prior { last: SetRow[]; lastAt: number | null; note: string; pain: SessionExercise['pain'];
  /** Grunnlaget for vektforslaget. Mangler i økter som var i gang før forslagene kom. */
  past?: Past[]; strength?: number[];
  /** Vekter som gjorde vondt de siste tre månedene, på samme sted. */
  hurt?: Hurt[];
  /** Når jeg byttet til dette stedet for godt. */
  arrivedAt?: number;
  /** Sist brukte vekt på et annet senter, når øvelsen er i en maskin jeg ikke har brukt her. */
  other?: { kg: number } | null;
  /** Vekter fra før appen gjelder et annet senter enn dette. */
  foreign?: boolean;
}

export interface SessionExercise extends Row {
  sessionId: string; exerciseId: string; order: number; note: string;
  /** `at` er når jeg markerte. Vekter brukt før det foreslås ikke igjen i økten. */
  pain: { joint: Joint | null; at?: number } | null;
  /** «Gjør vondt» fra en tidligere økt, som fortsatt gjaldt da øvelsen ble lagt i økten. */
  marked?: { joint: Joint | null } | null;
  /** Når jeg fjernet markeringen. */
  clearedAt?: number | null;
  /** Ekstra øvelse i «Lang økt». Kan hoppes over uten at økten blir ufullstendig. */
  extra?: boolean;
  /** Finnes når jeg hoppet over resten fordi det gjorde vondt: antall sett som var planlagt før det. */
  skipped?: number | null;
  /** Valget mitt da øvelsen sto stille. */
  chose?: 'fortsett' | 'ned' | null;
  /** Gjort med rolig tempo på den tyngste vekten. */
  tempo?: boolean;
  /** Trinnet i «Trinn for trinn» da økten startet. */
  path?: Stage;
  /** Kopi av målene som gjaldt da. */
  targets: Targets;
  plannedSets: number;
  /** Finnes bare mens økten pågår. Da endres ikke forslagene hvis jeg retter en eldre økt samtidig. */
  prior?: Prior;
}

/** Hvordan settet kjentes: 0–1, 2–3 eller 4 og flere reps igjen. */
export type Feel = 'tungt' | 'passe' | 'lett';
export type SetType = 'oppvarming' | 'arbeid' | 'dropp';
export interface SetRow extends Row {
  sessionId: string; sessionExerciseId: string; exerciseId: string; locationId: string;
  order: number; type: SetType;
  /** For øvelser med strikk er tallet styrken: 1 er lett, 2 er middels og 3 er tung. Det vises aldri som kg. */
  kg: number | null; reps: number | null; meters: number | null; seconds: number | null;
  /** Svar fra første versjon, i reps. Beholdes uendret, men brukes ikke for nye sett. */
  rir: number | null;
  feel?: Feel | null;
  completedAt: number;
}

export interface RoutineStep extends Row {
  sessionId: string; part: RoutinePart; name: string; status: 'fullført' | 'hoppet over';
  /** Finnes bare på enkeltsteg. Raden uten nøkkel gjelder hele delen. */
  key?: string; side?: Side | null; sec?: number | null; reps?: string | null;
}

export interface Plate { kg: number; count: number }
export interface Barbell { bar: number; collars: number; plates: Plate[] }
/** `count` er antall håndtak. Mangler det, er det to. */
export interface Dumbbells { count?: 1 | 2; handle: number; plates: Plate[]; singleConfirmed: boolean; singleUnconfirmedMax: number }
/** Vekt fra før appen ble tatt i bruk. Merkes «tidligere». */
export interface Reference { kg: number; text: string; unconfirmed?: boolean }

export type HomeGear = 'stang' | 'manualer' | 'kettlebell' | 'benk' | 'justerbar' | 'trinnkasse' | 'pullupstang' | 'strikk' | 'kabel' | 'tredemølle' | 'sykkel' | 'romaskin' | 'ellipsemaskin';
/** Manualer uten løse skiver. Har jeg bare én av en vekt, er `two` falsk. */
export type HandWeights = { kind: 'fast'; list: { kg: number; two: boolean }[] } | { kind: 'justerbar'; min: number; max: number; step: number; two: boolean };
export type Band = 'lett' | 'middels' | 'tung';

/** Svarene fra oppsettet. Et felt som mangler, er hoppet over. */
export type FocusArea = 'bein' | 'sete' | 'rygg' | 'bryst' | 'skuldre' | 'mage';
export interface Answers {
  mode: 'standard' | 'tilpasset';
  places?: string[]; main?: string; days?: 1 | 2 | 3 | 4; start?: 'rolig' | 'vanlig' | 'fortsett'; joints?: Joint[]; avoid?: string[];
  goal?: 'styrke' | 'armer' | 'kondisjon' | 'bevegelighet'; focus?: FocusArea; /** Størrelsen på øktene. */ size?: 'liten' | 'middels' | 'full'; /** Svar fra før størrelsene kom. Brukes ikke lenger. */ time?: number; experience?: 'ny' | 'litt' | 'vant';
  gear?: HomeGear[]; stretch?: 'kort' | 'vanlig' | 'lang'; cardio?: 'ingen' | 'litt' | 'mer';
  /** Veier jeg har lyst til å gå. Trinnet velger jeg selv etterpå. */
  wishes?: PathId[];
}
export interface Profile extends Answers { at: number }
/** Alt oppsettet endret, slik det var før. */
export interface Previous { at: number;
  /** Laget da jeg byttet øvelser etter en endring i utstyret. Da hentes bare øvelsene tilbake. */
  kind?: 'utstyr';
  /** Det som kunne hentes tilbake før det, fra oppsettet. */
  older?: Previous;
  settings: Partial<Settings>; programs: { programId: string; list: TemplateExercise[] }[]; routines: { id: string; routines: Routine[] }[];
  locations: { id: string; before: Partial<Location>; after: Partial<Location> }[] }

/** En periode med tilgang til treningssenter. Datoene er «ÅÅÅÅ-MM-DD», og begge dagene er med. */
export interface Access { id: string;
  /** Null bare på den som ble laget av sluttdatoen fra før tilgangene fantes. */
  from: string | null;
  /** Null når tilgangen ikke har noen slutt. */
  to: string | null;
  name: string;
  /** Samme verdi på tilganger til samme senter. */
  gym: string;
  /** Kom fra startfilen, og kan oppdateres av den til jeg har endret noe selv. */
  imported?: boolean;
  startAnswered?: boolean; endAnswered?: boolean;
  /** Til-datoen jeg har svart «Ikke nå» på før den er kommet. Spørsmålet på selve dagen kommer likevel. */
  warnAnswered?: string;
  /** Dagen hele spørsmålet om slutten først ble vist. */
  endAsked?: string;
  /** Slettet, men har økter. Vises aldri, og brukes bare til å vite hvilket senter øktene hører til. */
  deleted?: boolean;
}

export interface Location extends Row {
  /** Tilgangene til treningssenteret. Går foran `endDate`, som blir stående urørt. */
  access?: Access[];
  name: string; programId: string; nextIndex: number; endDate: string | null;
  barbell: Barbell | null; dumbbells: Dumbbells | null;
  /** Manualer med fast vekt eller justerbare manualer. Går foran `dumbbells`. */
  hand?: HandWeights;
  /** Kettlebellene jeg har, i kg, lettest først. */
  kettlebells?: number[];
  /** Strikkene jeg har. */
  bands?: Band[];
  /** Vektsteg valgt for enkelte øvelser. Ellers brukes standarden for utstyret. */
  steps: Record<string, number>;
  references: Record<string, Reference>;
  /** Egen hviletid i sekunder for enkelte øvelser. Ellers brukes tiden i programmet. */
  rest?: Record<string, number>;
  /** Egen hviletid i Liten og Middels. */
  restSmall?: Record<string, number>;
  /** Hva stangen veier for enkelte øvelser, når stedet ikke har en egen stang registrert. Ellers 20 kg. */
  bars?: Record<string, number>;
  /** Farten jeg sist brukte på tredemøllen, i km/t, per steg i oppvarmingen eller kondisjonen. */
  speeds?: Record<string, number>;
  /** Egen tid og antall runder for tøyningene. */
  stretch?: { sec?: number; rounds?: number };
  /** Når jeg sist byttet til stedet for godt. Mangler på stedet jeg startet med. */
  arrivedAt?: number;
  /** Sluttdatoen jeg har svart på. Da spør ikke appen om den igjen. */
  endAnswered?: string;
  /** Som `warnAnswered` i Access. */
  warnAnswered?: string;
  /** Dagen hele spørsmålet om sluttdatoen først ble vist. */
  endAsked?: string;
  /** Jeg har selv endret sluttdatoen, så startfilen skal ikke overskrive den. */
  endEdited?: boolean;
  /** Småutstyr jeg har svart på, for eksempel «stropp» → «handkle». Forklaringene følger svaret. */
  gear?: Record<string, string>;
  /** Hva som finnes hjemme. Et felt som mangler, er ikke besvart. */
  has?: Partial<Record<HomeGear, boolean>>;
  /** Jeg har sett gjennom vektene under «Utstyr hjemme». */
  kitSeen?: boolean;
  /** Jeg har treningsstrikk. Brukes bare på steder uten annet utstyr. */
  band?: boolean;
  /** Ekstra øvelser jeg har valgt i «Lang økt», per økt. Mangler økten, brukes standarden. */
  extras?: Record<string, string[]>;
  /** Senteret har ingen stang til pull-up. Da fortsetter veien med assistert pull-up med mindre hjelp. */
  noBar?: boolean;
  /** Tilbudet om pull-up-trinn er besvart. */
  pullAsked?: boolean;
}

/** Et valg jeg tok etter gjennomgangen, med det som gjaldt før, så det kan angres. */
export interface PeriodChoice { at: number; text: string;
  before: { focus?: string; easyWeek?: Settings['easyWeek']; rows?: { programId: string; list: TemplateExercise[] };
    /** Programmene på andre steder som fulgte etter. */
    more?: { programId: string; list: TemplateExercise[] }[] } }
export interface TrainingBlock extends Row { start: number; end: number | null; focus: string; length: number;
  /** Perioden raden gjelder fra. Mangler på den første. */
  number?: number;
  choices?: PeriodChoice[];
}

export interface Settings extends Row {
  locationId: string;
  /** Sted som bare gjelder én dag, som «ÅÅÅÅ-MM-DD». */
  today: { locationId: string; date: string } | null;
  weeklyGoal: number; easySessions: number;
  /** Størrelsen på øktene fra nå av. Mangler den, er den Full. */
  size?: 'liten' | 'middels' | 'full';
  /** Størrelsen bare for én dag. */
  sizeToday?: { size: 'liten' | 'middels' | 'full' | 'lang'; date: string;
    /** Rolig kondisjon etter styrken i den lange økten. */ cardio?: { minutes: number; activity: string } } | null;
  /** Øvelser jeg har svart på spørsmålet om etter tre hopp på rad, og når. */
  skipAsked?: Record<string, number>;
  /** Rolig start på nytt fra dette tidspunktet. `before` er valget som gjaldt før, så det kan angres. */
  easyRestart?: { at: number; before: { at: number } | null } | null;
  /** Gikk over til vanlig trening før rolig start var ferdig. Gjelder til rolig start velges på nytt. `before` er tidspunktet som gjaldt før. */
  easyEnd?: { at: number; before: number | null } | null;
  /** Starten på siste styrkeøkt da jeg takket nei til rolig start på nytt. */
  easyDeclined?: number;
  /** Startet rett på vanlige økter. Gjelder ikke rolig start på nytt. */
  easySkipped?: boolean;
  /** «ny» til oppsettet er gjort eller lukket. Finnes aldri på en app som alt var i bruk. */
  setup?: 'ny';
  profile?: Profile;
  /** Det gamle programmet, så det kan hentes tilbake. */
  previous?: Previous;
  /** Veiene i «Trinn for trinn». */
  paths?: PathState[];
  /** Rolige kondisjonsøkter i uka som jeg har valgt i oppsettet. */
  cardioGoal?: number;
  /** Målene mine med egne ord. Brukes bare i «Spør Claude». */
  goals?: string;
  /** Lettere uke: så mange styrkeøkter fra dette tidspunktet. */
  easyWeek?: { at: number; count: number } | null;
  /** Dagsformen gjelder bare datoen, som «ÅÅÅÅ-MM-DD». */
  form?: (Form & { date: string }) | null;
  sound: boolean; vibration: boolean;
  /** Styrken på signalene. Mangler den, er den vanlig. */
  volume?: 'vanlig' | 'høy';
  /** Neste øvelse i oppvarming og tøying starter av seg selv. */
  autoNext?: boolean;
  /** Sekunder mellom stegene i oppvarming og tøying. Mangler den, brukes standarden. */
  switchSec?: number;
  /** Sekunder til å komme på plass før klokken på en øvelse starter. Mangler den, brukes standarden. */
  readySec?: number; theme: 'mørk' | 'lys';
  /** Om egne bilder skal være med i sikkerhetskopien. Mangler den, er de med. */
  backupImages?: boolean;
  /** Skjuler tegninger og egne bilder under økten. Forklaringen kan fortsatt åpnes. */
  hideArt?: boolean;
  sessionsAtBackup: number; lastBackupAt: number | null; seedVersion: number;
}

/** Mitt eget bilde av en øvelse. Ligger bare på telefonen. Høyst to per øvelse. */
export interface CustomImage extends Row { exerciseId: string; slot: 0 | 1; width: number; height: number;
  /** JPEG som data-adresse. Laget på nytt fra pikslene, så sted, tid og kamera fra originalen er ikke med. */
  data: string;
}

/** En forkastet økt, som ligger her i noen sekunder så den kan hentes tilbake. */
export interface Discarded { id: string; at: number; name: string; session: Session; exercises: SessionExercise[]; sets: SetRow[]; steps: RoutineStep[];
  /** Finnes når økten var avsluttet. Sier hva som skal settes tilbake hvis jeg angrer. */
  deleted?: { bonus: { id: string; bonus: boolean }[]; chain: { id: string; before: number; after: number } | null } }

/** Et spørsmål til Claude, slik teksten var da jeg kopierte eller delte den. */
export interface Question extends Row { question: string; prompt: string }

/** Automatisk kopi som tas før en gjenoppretting. */
export interface Snapshot extends Row { json: string }
