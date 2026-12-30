/** Tyngre varianter når den tyngste vekten er blitt for lett. `id` finnes bare når varianten er en egen øvelse i appen. */
export const VARIANTS: Record<string, { text: string; id?: string }> = {
  'floor-press': { text: 'Push-ups er neste steg. Start på knærne, og gå videre til push-ups på gulvet.', id: 'pushup-knestaende' },
  'pushup-knestaende': { text: 'Push-ups mot en lav benk er neste steg, og deretter på gulvet.' },
  'rdl-stang': { text: 'Prøv ett bein av gangen med støtte. Start med lettere vekt.' },
  'glute-bridge': { text: 'Glute bridge med stang er neste steg.', id: 'glute-bridge-stang' },
  'glute-bridge-stang': { text: 'Prøv ett bein av gangen. Start uten vekt.' },
  'goblet-squat': { text: 'Prøv smal utfallsstilling med støtte, hvis knærne tåler det. Start med lettere vekt.' },
  'enarms-roing': { text: 'Prøv foroverbøyd roing med stang.' },
  skulderpress: { text: 'Prøv én arm av gangen.' },
};
