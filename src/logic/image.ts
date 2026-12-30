export const MAX_SIDE = 1000;

/** Størrelsen etter skalering. Den lengste siden blir høyst `max`, og små bilder forstørres ikke. */
export function fitWithin(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const k = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** Anslått størrelse på sikkerhetskopien uten bilder, i byte. Regnes fra antall rader, så det går fort også med mange økter. */
export function estimateBackup(rows: { sessions: number; exercises: number; sets: number; steps: number }): number {
  return 25_000 + rows.sessions * 430 + rows.exercises * 320 + rows.sets * 385 + rows.steps * 315;
}

/** «850 kB» eller «3,2 MB». */
export function sizeText(bytes: number): string {
  if (bytes < 1000) return 'under 1 kB';
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} kB`;
  return `${(bytes / 1_000_000).toFixed(1).replace('.', ',')} MB`;
}
