/** Spørsmål om småutstyr. Forklaringen følger svaret. */
export interface GearOption { id: string; label: string; cue: string; steps: string[] }
export interface GearQuestion { gear: string; question: string; options: GearOption[] }
const o = (id: string, label: string, cue: string, steps: string[]): GearOption => ({ id, label, cue, steps });

const STROPP = 'Har du stropp?', HANDTAK = 'Har du push-up-håndtak?', POLSTRING = 'Har du polstring til stangen?';
const pushup = (start: string, body: string) => [
  o('handtak', 'Ja', `Hold håndleddene rette på håndtakene. ${body}`, ['Sett håndtakene støtt i gulvet, litt bredere enn skuldrene.', start, 'Senk brystet rolig mellom håndtakene, ikke dypere enn skuldrene liker.', 'Press deg opp igjen.']),
  o('gulv', 'Nei', body, ['Sett håndflatene i gulvet, litt bredere enn skuldrene, og spre fingrene.', start, 'Senk brystet rolig mot gulvet.', 'Press deg opp igjen.']),
];
const lift = (last: string) => (id: string, label: string, pad: string) => o(id, label, `${pad} Klem setet på toppen.`, [
  `${pad} Sitt på gulvet, og få stangen trygt på plass over hoften. Er skivene for små til å rulle over beina, start lett eller få hjelp.`, last, 'Hold stangen i ro med begge hender.', 'Press hælene ned, og løft til kroppen er rett fra skulder til kne.', 'Klem setet, og senk rolig.']);
const padded = (last: string) => { const p = lift(last); return [
  p('pute', 'Ja', 'Fest polstringen midt på stangen.'), p('matte', 'Nei', 'Brett en matte eller et tykt håndkle, og legg det mellom stangen og hoften.')]; };

/** Nøkkelen er øvelsens id. Øvelser med samme `gear` deler svaret. */
export const GEAR: Record<string, GearQuestion> = {
  'bakside-lar': { gear: 'stropp', question: STROPP, options: [
    o('stropp', 'Stropp', 'Legg stroppen midt under foten, og hold en ende i hver hånd.', ['Ligg på ryggen, og legg stroppen midt under foten.', 'Hold en ende i hver hånd, med skuldrene mot gulvet.', 'Løft beinet til det strekker rolig bak på låret.', 'Pust rolig, og hold.']),
    o('handkle', 'Håndkle', 'Legg et langt håndkle rundt foten, og hold i begge endene.', ['Ligg på ryggen, og legg et langt håndkle midt under foten.', 'Hold godt i begge endene, med skuldrene mot gulvet.', 'Løft beinet til det strekker rolig bak på låret.', 'Pust rolig, og hold.']),
    o('hender', 'Bare hendene', 'Flett hendene bak låret, ikke bak kneet.', ['Ligg på ryggen, og trekk det ene kneet mot deg.', 'Flett hendene bak låret, ikke bak kneet.', 'Strekk kneet rolig til det strekker bak på låret.', 'Pust rolig, og hold.']),
  ] },
  'forside-lar': { gear: 'stropp', question: STROPP, options: [
    o('stropp', 'Stropp', 'Legg stroppen rundt ankelen, og hold i noe stødig med den andre hånden. Pass på at endene ikke ligger der du kan snuble i dem.', ['Legg stroppen rundt ankelen før du reiser deg.', 'Hold i noe stødig, og hold stroppen bak deg.', 'Hold knærne ved siden av hverandre.', 'Før hælen rolig mot setet med stroppen. Pass på at endene ikke ligger der du kan snuble i dem.']),
    o('handkle', 'Håndkle', 'Legg håndkleet rundt ankelen, og hold i noe stødig med den andre hånden. Pass på at endene ikke ligger der du kan snuble i dem.', ['Legg håndkleet rundt ankelen før du reiser deg.', 'Hold i noe stødig, og ta begge endene i én hånd bak deg.', 'Hold knærne ved siden av hverandre.', 'Før hælen rolig mot setet med håndkleet. Pass på at endene ikke ligger der du kan snuble i dem.']),
    o('hender', 'Bare hendene', 'Ta tak rundt ankelen eller i buksebeinet, og hold i noe stødig.', ['Hold i noe stødig.', 'Bøy kneet, og ta tak rundt ankelen eller i buksebeinet.', 'Hold knærne ved siden av hverandre, og før hælen rolig mot setet.']),
  ] },
  firetall: { gear: 'stropp', question: STROPP, options: [
    o('stropp', 'Stropp', 'Legg ankelen over motsatt kne, og trekk låret mot deg med stroppen.', ['Ligg på ryggen med bøyde knær.', 'Legg den ene ankelen over det andre kneet.', 'Legg stroppen bak låret på beinet under, og trekk det rolig mot deg.']),
    o('handkle', 'Håndkle', 'Legg ankelen over motsatt kne, og trekk låret mot deg med håndkleet.', ['Ligg på ryggen med bøyde knær.', 'Legg den ene ankelen over det andre kneet.', 'Legg håndkleet bak låret på beinet under, og trekk det rolig mot deg.']),
    o('hender', 'Bare hendene', 'Legg ankelen over motsatt kne, og trekk låret rolig mot deg.', ['Ligg på ryggen med bøyde knær.', 'Legg den ene ankelen over det andre kneet.', 'Ta tak bak låret på beinet under, og trekk det rolig mot deg.']),
  ] },
  'pushup-knestaende': { gear: 'pushup', question: HANDTAK, options: pushup('Sett knærne på en matte, og hold kroppen rett fra kne til skulder.', 'Hold kroppen rett fra kne til skulder.') },
  pushup: { gear: 'pushup', question: HANDTAK, options: pushup('Strekk beina bak deg, og hold kroppen rett.', 'Hold kroppen rett fra hode til hæl.') },
  'hip-thrust': { gear: 'polstring', question: POLSTRING, options: padded('Legg øvre del av ryggen mot en benk som ikke kan gli.') },
  'glute-bridge-stang': { gear: 'polstring', question: POLSTRING, options: padded('Ligg på ryggen med bøyde knær og føttene i hoftebredde.') },
};

/** Svaret jeg har gitt på stedet, hvis øvelsen har et spørsmål. */
export const gearAnswer = (id: string, answers: Record<string, string> | undefined): GearOption | undefined => {
  const q = GEAR[id];
  return q?.options.find((x) => x.id === answers?.[q.gear]);
};
