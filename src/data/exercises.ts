import type { Exercise } from '../types';

type Def = Omit<Exercise, 'createdAt' | 'updatedAt'>;
/** Navn som ofte står på maskiner og utstyr. Øvelser der appens navn alt er engelsk, står ikke her. */
const EN: Record<string, string> = {
  beinpress: 'Leg Press', 'rdl-manualer': 'Romanian Deadlift', 'rdl-stang': 'Romanian Deadlift', brystpress: 'Chest Press', 'skra-brystpress': 'Incline Press',
  kabelroing: 'Seated Cable Row', nedtrekk: 'Lat Pulldown', manualpress: 'Dumbbell Bench Press', 'assistert-pullup': 'Assisted Chin-up', 'skulderpress-maskin': 'Shoulder Press',
  'glute-drive': 'Hip Thrust Machine', larcurl: 'Leg Curl', 'roing-bryststotte': 'Seated Row', 'enarms-roing': 'One-arm Row', skulderpress: 'Shoulder Press', sidehev: 'Lateral Raise', beinspark: 'Leg Extension', 'hofte-ut-maskin': 'Hip Abduction', 'utrotasjon-kabel': 'External Rotation', 'omvendt-flyes': 'Reverse Fly', 'statisk-hold': "Farmer's Hold",
  'goblet-squat-kettlebell': 'Kettlebell Goblet Squat', 'rdl-kettlebell': 'Kettlebell Romanian Deadlift', 'enarms-roing-kettlebell': 'Kettlebell Row', 'glute-bridge-kettlebell': 'Kettlebell Glute Bridge', 'floor-press-kettlebell': 'Kettlebell Floor Press', 'skulderpress-kettlebell': 'Kettlebell Press', 'kneboy-strikk': 'Banded Squat', 'rdl-strikk': 'Banded Romanian Deadlift', 'brystpress-strikk': 'Banded Chest Press', 'skulderpress-strikk': 'Banded Shoulder Press', 'dra-fra-hverandre': 'Band Pull-apart', 'skra-manualpress': 'Incline Dumbbell Press',
};
const e = (
  id: string, name: string, primary: Def['primary'], secondary: Def['secondary'], equipment: Def['equipment'],
  cue: string, alternatives: string[] = [], type: Def['type'] = equipment === 'kropp' || equipment === 'strikk' ? 'kroppsvekt' : 'vekt', perSide = false,
): Def => ({ id, name, primary, secondary, equipment, type, cue, alternatives, perSide, ...(EN[id] ? { en: EN[id] } : {}) });

/** Øvelsene, med bare det appen selv vet om dem. */
export const EXERCISES: Def[] = [
  // Treningssenter
  e('beinpress', 'Beinpress', 'forside lår', ['sete'], 'maskin', 'Bruk en dybde knærne tåler. Press med hele foten.', ['goblet-squat', 'glute-bridge']),
  e('rdl-manualer', 'Rumensk markløft med manualer', 'bakside lår', ['sete', 'rygg'], 'to manualer', 'Skyv hoften bakover, og hold manualene tett på lårene.', ['kabel-pull-through', 'glute-drive', 'rdl-kettlebell', 'rdl-strikk']),
  e('brystpress', 'Brystpressmaskin', 'bryst', ['triceps', 'skuldre'], 'maskin', 'Velg et grep som er godt for fingre og håndledd.', ['manualpress', 'pushup-knestaende', 'skra-brystpress']),
  e('kabelroing', 'Sittende kabelroing', 'rygg', ['biceps'], 'kabel', 'Trekk albuene bak, uten å lene deg langt tilbake.', ['roing-bryststotte', 'enarms-roing']),
  e('farmers-carry', 'Farmer\'s carry', 'mage', ['rygg'], 'bære', 'Gå rolig og rakt. Bytt til statisk hold hvis føtter eller ankler plager.', ['statisk-hold'], 'distanse'),
  e('nedtrekk', 'Nedtrekk', 'rygg', ['biceps'], 'kabel', 'Trekk stangen mot øvre del av brystet. Velg et godt grep.', ['assistert-pullup', 'kabelroing']),
  e('goblet-squat', 'Goblet squat', 'forside lår', ['sete', 'mage'], 'en manual', 'Bruk en dybde knærne tåler, gjerne til benk eller boks.', ['beinpress', 'glute-bridge', 'goblet-squat-kettlebell', 'kneboy-strikk']),
  e('hip-thrust', 'Hip thrust', 'sete', ['bakside lår'], 'stang', 'Hold ribbeina nede, og klem setet på toppen.', ['glute-drive', 'glute-bridge-stang', 'glute-bridge']),
  e('manualpress', 'Manualpress på benk', 'bryst', ['triceps', 'skuldre'], 'to manualer', 'Hold håndleddene rette, og senk rolig.', ['brystpress', 'floor-press', 'skra-manualpress']),
  e('assistert-pullup', 'Assistert pull-up', 'rygg', ['biceps'], 'assistert', 'Tallet er kg hjelp. Mindre hjelp er tyngre.', ['nedtrekk'], 'assistert'),
  e('skulderpress-maskin', 'Skulderpressmaskin', 'skuldre', ['triceps'], 'maskin', 'Stopp før skuldrene klager. Velg et godt grep.', ['sidehev', 'skulderpress']),
  e('pallof', 'Pallof press', 'mage', [], 'kabel', 'Stå stødig, og ikke la kabelen vri deg.', ['dead-bug'], 'vekt', true),
  // Hjemme
  e('rdl-stang', 'Rumensk markløft med stang', 'bakside lår', ['sete', 'rygg'], 'stang', 'Skyv hoften bakover, og hold stangen tett på lårene.', ['glute-bridge-stang', 'glute-bridge', 'rdl-kettlebell', 'rdl-strikk']),
  e('glute-bridge-stang', 'Glute bridge med stang', 'sete', ['bakside lår'], 'stang', 'Bruk polstring på hoften. Klem setet på toppen.', ['glute-bridge', 'glute-bridge-kettlebell']),
  e('glute-bridge', 'Glute bridge med manual', 'sete', ['bakside lår'], 'en manual', 'Hold manualen på hoften. Klem setet på toppen.', ['glute-bridge-stang', 'glute-bridge-kettlebell']),
  e('floor-press', 'Floor press', 'bryst', ['triceps', 'skuldre'], 'to manualer', 'La overarmene berøre gulvet rolig før du presser.', ['pushup-knestaende', 'floor-press-kettlebell', 'brystpress-strikk']),
  e('enarms-roing', 'Enarms roing', 'rygg', ['biceps'], 'en manual', 'Støtt deg godt, og trekk albuen mot hoften.', ['kabelroing', 'roing-bryststotte', 'enarms-roing-kettlebell', 'strikk-roing'], 'vekt', true),
  e('skulderpress', 'Skulderpress', 'skuldre', ['triceps'], 'to manualer', 'Hold ribbeina nede, og stopp før skuldrene klager.', ['sidehev', 'skulderpress-kettlebell', 'skulderpress-strikk']),
  e('dead-bug', 'Dead bug', 'mage', [], 'kropp', 'Hold korsryggen mot gulvet hele tiden.', ['pallof', 'beinloft-side'], 'kroppsvekt', true),
  e('pushup-knestaende', 'Knestående push-ups', 'bryst', ['triceps', 'skuldre'], 'kropp', 'Hold kroppen rett fra kne til skulder.', ['floor-press', 'brystpress', 'puteklem']),
  // Trinn mot push-ups og pull-ups
  e('pushup-vegg', 'Push-ups mot vegg', 'bryst', ['triceps', 'skuldre'], 'kropp', 'Hold kroppen rett fra hode til hæl.', ['floor-press', 'puteklem']),
  e('pushup-hoy-benk', 'Push-ups mot høy benk', 'bryst', ['triceps', 'skuldre'], 'kropp', 'Bruk noe høyt og stødig som ikke kan gli.', ['pushup-vegg', 'floor-press', 'puteklem']),
  e('pushup-lav-benk', 'Push-ups mot lav benk', 'bryst', ['triceps', 'skuldre'], 'kropp', 'Bruk noe lavt og stødig som ikke kan gli.', ['pushup-knestaende', 'floor-press', 'puteklem']),
  e('pushup', 'Push-ups på gulvet', 'bryst', ['triceps', 'skuldre'], 'kropp', 'Hold kroppen rett fra hode til hæl.', ['pushup-knestaende', 'floor-press', 'puteklem']),
  e('heng', 'Heng i stangen', 'rygg', ['skuldre'], 'kropp', 'Ha føttene lett i gulvet eller på en stødig krakk.', ['enarms-roing'], 'tid'),
  e('skulderblad-heng', 'Skulderblad ned i heng', 'rygg', ['skuldre'], 'kropp', 'Armene er strake hele tiden. Bare skulderbladene beveger seg.', ['heng', 'enarms-roing']),
  e('senkefase', 'Rolig senkefase', 'rygg', ['biceps'], 'kropp', 'Bruk krakk for å komme opp. Senk på 3–5 sekunder.', ['skulderblad-heng', 'enarms-roing']),
  e('pullup', 'Pull-up eller chin-up', 'rygg', ['biceps'], 'kropp', 'Velg grepet som er best for fingre, håndledd og skuldre.', ['senkefase', 'enarms-roing']),
  // Uten utstyr
  e('kneboy-stol', 'Knebøy til stol', 'forside lår', ['sete'], 'kropp', 'Sett stolen mot en vegg, så den ikke kan gli.', ['utfall-stotte', 'glute-bridge-gulv', 'beinloft-side']),
  e('glute-bridge-gulv', 'Glute bridge uten vekt', 'sete', ['bakside lår'], 'kropp', 'Press hælene ned, og klem setet på toppen.', ['glute-bridge-ett-bein', 'beinloft-side']),
  e('skulderbladtrekk', 'Mageliggende skulderbladtrekk', 'rygg', ['skuldre'], 'kropp', 'Se ned i gulvet, og løft bare litt.', ['handkle-roing', 'strikk-roing']),
  e('tahev', 'Tåhev', 'legger', [], 'kropp', 'Støtt deg lett, og senk rolig.', ['tahev-sittende', 'beinloft-side']),
  e('utfall-stotte', 'Utfall på stedet med støtte', 'forside lår', ['sete'], 'kropp', 'Gjør ferdig den ene siden, ta 10–15 sekunder pause, og ta den andre. Hold i noe stødig, og bruk en dybde knærne tåler.', ['kneboy-stol', 'glute-bridge-gulv', 'beinloft-side'], 'kroppsvekt', true),
  e('glute-bridge-ett-bein', 'Glute bridge på ett bein', 'sete', ['bakside lår'], 'kropp', 'Gjør ferdig den ene siden, ta 10–15 sekunder pause, og ta den andre. Hold hoften vannrett hele veien.', ['glute-bridge-gulv', 'beinloft-side'], 'kroppsvekt', true),
  e('handkle-roing', 'Statisk roing med håndkle', 'rygg', ['biceps'], 'kropp', 'Trekk albuene bakover mens føttene holder igjen. Pust hele tiden.', ['strikk-roing', 'skulderbladtrekk'], 'tid'),
  e('sideplanke-kne', 'Sideplanke fra knærne', 'mage', ['skuldre'], 'kropp', 'Gjør ferdig den ene siden, ta 10–15 sekunder pause, og ta den andre. Hold kroppen rett fra kne til skulder.', ['dead-bug'], 'tid', true),
  e('hoftehinge-ett-bein', 'Hoftehinge på ett bein med støtte', 'bakside lår', ['sete'], 'kropp', 'Gjør ferdig den ene siden, ta 10–15 sekunder pause, og ta den andre. Hold i noe stødig, og skyv hoften bakover.', ['glute-bridge-gulv', 'beinloft-side'], 'kroppsvekt', true),
  e('strikk-roing', 'Roing med strikk', 'rygg', ['biceps'], 'strikk', 'Se over strikken først, og fest den godt rundt føttene.', ['handkle-roing', 'skulderbladtrekk']),
  e('puteklem', 'Klem en pute mellom underarmene', 'bryst', [], 'kropp', 'Press rolig, og pust hele tiden. Hendene er avslappet.', ['pushup-vegg'], 'tid'),
  e('tahev-sittende', 'Sittende tåhev', 'legger', [], 'kropp', 'Sitt på en stødig stol, og løft hælene rolig.', ['beinloft-side']),
  e('beinloft-side', 'Sideliggende beinløft', 'sete', [], 'kropp', 'Gjør ferdig den ene siden, ta 10–15 sekunder pause, og ta den andre. Løft bare så høyt at hoften ligger stille.', [], 'kroppsvekt', true),
  // Ekstra i «Lang økt»
  e('larcurl', 'Lårcurl i maskin', 'bakside lår', [], 'maskin', 'Bøy knærne rolig, og brems hele veien tilbake.', ['kabel-pull-through', 'glute-drive']),
  e('beinspark', 'Beinspark i maskin', 'forside lår', [], 'maskin', 'Bruk lett vekt. Strekk knærne rolig, og brems tilbake.', ['kneboy-stol', 'steg-opp']),
  e('hofte-ut-maskin', 'Hofte ut til siden i maskin', 'sete', [], 'maskin', 'Press knærne rolig ut, og brems inn igjen.', ['beinloft-side', 'glute-drive']),
  e('utrotasjon-kabel', 'Utoverrotasjon i kabel', 'skuldre', [], 'kabel', 'Bruk veldig lett vekt. Hold albuen inntil siden.', ['utrotasjon-side'], 'vekt', true),
  e('utrotasjon-side', 'Sideliggende utoverrotasjon', 'skuldre', [], 'kropp', 'Hold albuen inntil siden, og løft hånden rolig.', ['skulderbladtrekk'], 'kroppsvekt', true),
  e('omvendt-flyes', 'Omvendt flyes i maskin', 'skuldre', ['rygg'], 'maskin', 'Før armene rolig ut til siden med litt bøy i albuene.', ['roing-bryststotte', 'skulderbladtrekk']),
  e('steg-opp', 'Steg opp på trinn', 'forside lår', ['sete'], 'kropp', 'Bruk et lavt trinn, og hold i noe stødig.', ['kneboy-stol', 'glute-bridge-gulv'], 'kroppsvekt', true),
  e('ett-bein', 'Stå på ett bein', 'legger', ['sete'], 'kropp', 'Ha noe stødig i nærheten, så du kan støtte deg.', ['tahev-sittende', 'tahev'], 'tid', true),
  e('handklem', 'Håndklem', 'underarmer', [], 'kropp', 'Klem rolig rundt en myk ball, med halv kraft.', [], 'tid', true),
  // Kettlebell, strikk og justerbar benk
  e('goblet-squat-kettlebell', 'Goblet squat med kettlebell', 'forside lår', ['sete', 'mage'], 'kettlebell', 'Bruk en dybde knærne tåler, gjerne til en stol.', ['goblet-squat', 'kneboy-strikk', 'kneboy-stol']),
  e('rdl-kettlebell', 'Rumensk markløft med kettlebell', 'bakside lår', ['sete', 'rygg'], 'kettlebell', 'Skyv hoften bakover, og hold kettlebellen nær beina.', ['rdl-manualer', 'rdl-stang', 'rdl-strikk', 'glute-bridge-kettlebell']),
  e('enarms-roing-kettlebell', 'Enarms roing med kettlebell', 'rygg', ['biceps'], 'kettlebell', 'Støtt deg godt, og trekk albuen mot hoften.', ['enarms-roing', 'strikk-roing', 'handkle-roing'], 'vekt', true),
  e('glute-bridge-kettlebell', 'Glute bridge med kettlebell', 'sete', ['bakside lår'], 'kettlebell', 'Hold kettlebellen på hoften. Klem setet på toppen.', ['glute-bridge', 'glute-bridge-stang', 'glute-bridge-gulv']),
  e('floor-press-kettlebell', 'Enarms floor press med kettlebell', 'bryst', ['triceps', 'skuldre'], 'kettlebell', 'Hold håndleddet rett, og la kulen hvile mot underarmen.', ['floor-press', 'brystpress-strikk', 'pushup-hoy-benk'], 'vekt', true),
  e('skulderpress-kettlebell', 'Enarms skulderpress med kettlebell', 'skuldre', ['triceps'], 'kettlebell', 'Hold ribbeina nede, og stopp før skulderen klager.', ['skulderpress', 'skulderpress-strikk', 'sidehev'], 'vekt', true),
  e('kneboy-strikk', 'Knebøy med strikk', 'forside lår', ['sete'], 'strikk', 'Stå midt på strikken, og bruk en dybde knærne tåler.', ['goblet-squat-kettlebell', 'goblet-squat', 'kneboy-stol']),
  e('rdl-strikk', 'Rumensk markløft med strikk', 'bakside lår', ['sete', 'rygg'], 'strikk', 'Skyv hoften bakover, og reis deg med setet.', ['rdl-kettlebell', 'rdl-manualer', 'glute-bridge-gulv']),
  e('brystpress-strikk', 'Brystpress med strikk', 'bryst', ['triceps', 'skuldre'], 'strikk', 'Ha strikken over skulderbladene, og press rett frem.', ['floor-press', 'floor-press-kettlebell', 'pushup-hoy-benk']),
  e('skulderpress-strikk', 'Skulderpress med strikk', 'skuldre', ['triceps'], 'strikk', 'Hold ribbeina nede, og stopp før skuldrene klager.', ['skulderpress', 'skulderpress-kettlebell', 'dra-fra-hverandre']),
  e('dra-fra-hverandre', 'Dra strikken fra hverandre', 'skuldre', ['rygg'], 'strikk', 'Bruk en lett strikk, og klem skulderbladene sammen.', ['omvendt-flyes', 'sidehev', 'skulderbladtrekk']),
  e('skra-manualpress', 'Manualpress på skrå benk', 'bryst', ['skuldre', 'triceps'], 'to manualer', 'Still ryggen lavt, og hold håndleddene rette.', ['manualpress', 'floor-press', 'skra-brystpress']),
  // Trinn for trinn
  e('planke-hoy', 'Planke mot høy benk', 'mage', ['skuldre'], 'kropp', 'Hold kroppen rett fra hode til hæl.', ['planke-lav'], 'tid'),
  e('planke-lav', 'Planke mot lav benk', 'mage', ['skuldre'], 'kropp', 'Hold kroppen rett, og ikke la hoften synke.', ['planke-hoy', 'planke-kne'], 'tid'),
  e('planke-kne', 'Planke på knærne', 'mage', ['skuldre'], 'kropp', 'Hold kroppen rett fra kne til skulder.', ['planke-lav', 'planke'], 'tid'),
  e('planke', 'Planke på tærne', 'mage', ['skuldre'], 'kropp', 'Hold kroppen rett fra hode til hæl.', ['planke-kne'], 'tid'),
  e('hofteloft-pause', 'Hofteløft med pause på toppen', 'sete', ['bakside lår'], 'kropp', 'Hold 3 sekunder på toppen i hver rep.', ['glute-bridge-gulv', 'hofteloft-mest-ett']),
  e('hofteloft-mest-ett', 'Hofteløft med mest vekt på ett bein', 'sete', ['bakside lår'], 'kropp', 'Det fremste beinet hjelper bare litt.', ['hofteloft-pause'], 'kroppsvekt', true),
  e('stol-hoy', 'Reise seg fra høy stol', 'forside lår', ['sete'], 'kropp', 'Reis deg uten å bruke hendene, om du kan.', ['kneboy-stol', 'stol-mest-ett']),
  e('stol-mest-ett', 'Reise seg med mest vekt på ett bein', 'forside lår', ['sete'], 'kropp', 'Den fremste foten hjelper bare litt.', ['stol-hoy', 'stol-ett-stotte'], 'kroppsvekt', true),
  e('stol-ett-stotte', 'Reise seg på ett bein med støtte', 'forside lår', ['sete'], 'kropp', 'Hold i noe stødig hele veien.', ['stol-mest-ett', 'stol-ett-hoy'], 'kroppsvekt', true),
  e('stol-ett-hoy', 'Reise seg på ett bein fra høy stol', 'forside lår', ['sete'], 'kropp', 'Senk deg rolig ned på puten.', ['stol-ett-stotte', 'stol-ett'], 'kroppsvekt', true),
  e('stol-ett', 'Reise seg på ett bein', 'forside lår', ['sete'], 'kropp', 'Senk deg rolig, uten å slippe deg ned.', ['stol-ett-hoy'], 'kroppsvekt', true),
  e('gulv-stol', 'Ned på gulvet og opp med stol', 'forside lår', ['sete', 'mage'], 'kropp', 'Ta den tiden du trenger.', ['gulv-hender']),
  e('gulv-hender', 'Ned på gulvet og opp med begge hendene på kneet', 'forside lår', ['sete', 'mage'], 'kropp', 'Press begge hendene mot kneet når du reiser deg.', ['gulv-stol', 'gulv-hand']),
  e('gulv-hand', 'Ned på gulvet og opp med én hånd på kneet', 'forside lår', ['sete', 'mage'], 'kropp', 'La hånden hvile lett på kneet, og la beina gjøre jobben.', ['gulv-hender', 'gulv-uten']),
  e('gulv-uten', 'Ned på gulvet og opp uten støtte', 'forside lår', ['sete', 'mage'], 'kropp', 'Hold armene foran deg.', ['gulv-hand']),
  e('ett-bein-stotte', 'Stå på ett bein med støtte', 'legger', ['sete'], 'kropp', 'Hold i støtten med begge hendene.', ['ett-bein-finger'], 'tid', true),
  e('ett-bein-finger', 'Stå på ett bein med en fingertupp', 'legger', ['sete'], 'kropp', 'La bare én fingertupp hvile på støtten.', ['ett-bein-stotte', 'ett-bein'], 'tid', true),
  // Alternativer
  e('skra-brystpress', 'Skrå brystpress', 'bryst', ['skuldre', 'triceps'], 'maskin', 'Press skrått opp. Hold skuldrene nede og ryggen mot puten.', ['brystpress', 'manualpress', 'pushup-knestaende']),
  e('kabel-pull-through', 'Kabel pull-through', 'sete', ['bakside lår'], 'kabel', 'Skyv hoften bakover, og reis deg med setet.', ['glute-drive']),
  e('glute-drive', 'Glute drive', 'sete', ['bakside lår'], 'maskin', 'Press med hælene, og klem setet på toppen.', ['hip-thrust']),
  e('roing-bryststotte', 'Romaskin med bryststøtte', 'rygg', ['biceps'], 'maskin', 'Hold brystet mot puten, og trekk albuene bak.', ['kabelroing']),
  e('statisk-hold', 'Statisk hold', 'mage', ['rygg'], 'bære', 'Stå rakt med en vekt i hver hånd.', ['farmers-carry'], 'tid'),
  e('sidehev', 'Sidehev', 'skuldre', [], 'to manualer', 'Bruk lett vekt, og løft til skulderhøyde.', ['skulderpress', 'dra-fra-hverandre']),
];

/** Øvelser med løse vekter som også kan gjøres uten: knebøy, markløft, hip thrust, skulderpress og lignende. I press og roing gir bevegelsen ingenting uten vekt. */
export const BARE: ReadonlySet<string> = new Set(EXERCISES.filter((x) => ['stang', 'en manual', 'to manualer', 'kettlebell'].includes(x.equipment) && ['sete', 'forside lår', 'bakside lår', 'skuldre'].includes(x.primary)).map((x) => x.id));
