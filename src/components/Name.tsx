/** Siste ledd i de lange ordene i øvelsesnavnene. */
const PARTS = /(?<=[a-zæøå]{3})(maskin|press|støtte|blad|trekk|roing|mølle|rotasjon|liggende|stående|armene|bøyer|hinge|løft|sirkler|spark|tupp|poser|planke|fase|bell|andre|stert|varming)/gi;
/** Deler et langt ord der det naturlig kan brytes: «Brystpressmaskin» blir «Bryst», «press» og «maskin». */
export const wordParts = (word: string): string[] => (word.length < 9 ? [word] : word.replace(PARTS, '|$1').split('|'));

/** Navn som kan deles pent når linjen er smal. Bindestreken kommer fra stilen, så teksten er uendret for søk, kopiering og skjermleser. */
export function Name({ children }: { children: string }) {
  const parts = children.split(/([a-zæøå]+)/i).flatMap((w) => wordParts(w).flatMap((p, i) => (i ? [<i key={i} class="shy" />, p] : [p])));
  return parts.some((p) => typeof p !== 'string') ? <span class="name">{parts}</span> : <>{children}</>;
}
