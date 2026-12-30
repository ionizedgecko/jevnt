import { fitWithin } from '../logic/image';
import type { CustomImage } from '../types';
import { db, row } from './db';

export async function imagesOf(exerciseId: string): Promise<CustomImage[]> {
  return db.customImages.where('exerciseId').equals(exerciseId).sortBy('slot');
}

/**
 * Tegner bildet på nytt i riktig størrelse og lagrer bare pikslene. Da følger verken stedsdata eller andre opplysninger med.
 * Originalen lagres ikke i appen, og ingenting sendes noe sted.
 */
export async function saveImage(exerciseId: string, slot: 0 | 1, file: Blob): Promise<void> {
  let source: ImageBitmap;
  try { source = await createImageBitmap(file); } catch { throw new Error('Telefonen kunne ikke lese bildet. Prøv et annet bilde, eller ta et nytt.'); }
  const size = fitWithin(source.width, source.height);
  const canvas = document.createElement('canvas');
  canvas.width = size.width; canvas.height = size.height;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, size.width, size.height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(source, 0, 0, size.width, size.height);
  source.close();
  const data = canvas.toDataURL('image/jpeg', 0.82);
  if (!data.startsWith('data:image/jpeg;base64,')) throw new Error('Bildet kunne ikke lagres. Prøv et annet bilde.');
  try {
    await db.customImages.put({ ...row(`${exerciseId}:${slot}`), exerciseId, slot, ...size, data });
  } catch { throw new Error('Bildet ble ikke lagret. Kontroller at telefonen har ledig plass.'); }
}

export const deleteImage = (id: string): Promise<void> => db.customImages.delete(id);
export const putImage = (image: CustomImage): Promise<string> => db.customImages.put(image);

export async function imageSummary(): Promise<{ count: number; bytes: number }> {
  let count = 0, bytes = 0;
  await db.customImages.each((i) => { count++; bytes += i.data.length; });
  return { count, bytes };
}
