/** Kopierer teksten. Virker ikke utklippstavlen, brukes den eldre metoden på tekstfeltet. */
export async function copyText(text: string, field: HTMLTextAreaElement | null): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* Prøver den eldre metoden under. */ }
  if (!field) return false;
  field.focus();
  field.select();
  return document.execCommand('copy');
}

export const canShare = (): boolean => typeof navigator.share === 'function';

/** Åpner telefonens delingsmeny med bare tekst. «avbrutt» når jeg lukker menyen. */
export async function shareText(text: string): Promise<'delt' | 'avbrutt' | 'feil'> {
  try { await navigator.share({ text }); return 'delt'; } catch (e) { return e instanceof DOMException && e.name === 'AbortError' ? 'avbrutt' : 'feil'; }
}

/**
 * Åpner telefonens delingsmeny med en fil, for eksempel til Google Disk. Filen må være tekst (.txt), for Chrome deler ikke .json.
 * «støttes ikke» når nettleseren ikke kan dele filer.
 */
export async function shareFile(text: string, filename: string): Promise<'delt' | 'avbrutt' | 'feil' | 'støttes ikke'> {
  const files = [new File([text], filename, { type: 'text/plain' })];
  if (!navigator.canShare?.({ files })) return 'støttes ikke';
  try { await navigator.share({ files }); return 'delt'; } catch (e) { return e instanceof DOMException && e.name === 'AbortError' ? 'avbrutt' : 'feil'; }
}

/** Lagrer en fil i nedlastinger på telefonen. */
export function download(text: string, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
