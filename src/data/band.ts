/** Skal alltid være synlig i den korte forklaringen for strikkøvelser. */
export const BAND_KEEP = 'Ikke slipp strikken mens den er stram, og hold ansiktet unna den.';
export const BAND_KNEES = 'Bøy knærne når du tar tak i strikken.';
/** Det som står på øvelsesskjermen i økten, uten å åpne noe. */
export const bandSafety = (e: { id: string; equipment: string }): string | null => (e.equipment !== 'strikk' ? null : e.id === 'rdl-strikk' ? `${BAND_KNEES} ${BAND_KEEP}` : BAND_KEEP);
