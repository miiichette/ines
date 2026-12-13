// Cover pictures: shrunk in the browser before they are saved, so a record stays small and nothing is uploaded anywhere.

/** Only a picture stored inside the record is ever shown. A web address here would make the browser fetch it. */
export const COVER_PATTERN = /^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
export const isCover = (s: unknown): s is string => typeof s === 'string' && COVER_PATTERN.test(s);

export const COVER_MAX_W = 360;
export const COVER_MAX_H = 540;
/** Largest data URL we keep (the schema allows 200000 characters). */
export const COVER_MAX_CHARS = 120000;

/** The size to draw at: never bigger than the picture itself, and inside the box, with the same proportions. */
export function fitSize(w: number, h: number, maxW = COVER_MAX_W, maxH = COVER_MAX_H): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const scale = Math.min(1, maxW / w, maxH / h);
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

export class CoverError extends Error {}

/** Read a picture the person chose, draw it smaller on a canvas and return it as a JPEG data URL. */
export interface ShrinkOptions { maxW?: number; maxH?: number; maxChars?: number }
/** The size and weight used for pictures that are looked at larger than a cover: inspiration images and before and after photos. */
export const PICTURE_OPTIONS: ShrinkOptions = { maxW: 900, maxH: 1200, maxChars: 190000 };

export async function shrinkCover(file: File, opts: ShrinkOptions = {}): Promise<string> {
  const maxChars = opts.maxChars ?? COVER_MAX_CHARS;
  if (!file.type.startsWith('image/')) throw new CoverError('That file is not a picture.');
  if (file.size > 25 * 1024 * 1024) throw new CoverError('That picture is too large. Choose one under 25 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new CoverError('That picture could not be opened.'));
      i.src = url;
    });
    const base = fitSize(img.naturalWidth, img.naturalHeight, opts.maxW ?? COVER_MAX_W, opts.maxH ?? COVER_MAX_H);
    if (!base.w) throw new CoverError('That picture could not be opened.');
    // try smaller and softer until it fits; a normal photo fits the first time
    for (const [scale, quality] of [[1, 0.82], [1, 0.68], [0.8, 0.68], [0.6, 0.6], [0.45, 0.55]] as const) {
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(base.w * scale));
      c.height = Math.max(1, Math.round(base.h * scale));
      const ctx = c.getContext('2d');
      if (!ctx) throw new CoverError('This browser cannot shrink pictures.');
      ctx.fillStyle = '#ffffff'; // a transparent picture would otherwise turn black
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', quality);
      if (isCover(out) && out.length <= maxChars) return out;
    }
    throw new CoverError('That picture is too detailed to keep small. Try another one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
