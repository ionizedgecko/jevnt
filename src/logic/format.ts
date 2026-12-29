/** Tall med komma som desimaltegn og høyst to desimaler: 62.5 → «62,5». */
export function num(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

export function kg(n: number): string {
  return `${num(n)} kg`;
}

/** Leser et tall skrevet med komma eller punktum. Gir null når teksten ikke er et tall. */
export function parseNum(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return null;
  return Number(t);
}

/** Sekunder som «m:ss». */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
