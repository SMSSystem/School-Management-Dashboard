// Photos made smaller in the browser before they are handed in (SUBMISSION_FILES_SPEC.md S5 and section 5.1, PR D1).
// A JPEG, PNG or WEBP over 1 MB, or longer than 2,400 px on its long side, is redrawn at most 2,400 px long and saved
// as JPEG at quality 0.85. The copy is kept only when it is smaller. Redrawing also drops the photo's metadata,
// location included (section 12). PDF, Word and PowerPoint files are never passed here.
//
// Loaded with import() only when a photo is added, so none of it is in the page's first download. The resize follows
// imageUpload.ts (profile photos), with its own limits. The decisions are pure and unit-tested; the drawing needs a
// browser and is checked by hand, on a real iPhone too (photo orientation).

const MIB = 1024 * 1024;
/** A photo over this many bytes is made smaller. */
const PHOTO_COMPRESS_OVER_BYTES = 1 * MIB;
/** The longest side a photo keeps, in pixels. */
export const PHOTO_MAX_PX = 2400;
/** The JPEG quality of the smaller copy. */
const PHOTO_JPEG_QUALITY = 0.85;

/** Whether a photo of this size and these dimensions is made smaller. */
export function needsCompression(photo: {
  size: number;
  width: number;
  height: number;
}): boolean {
  return (
    photo.size > PHOTO_COMPRESS_OVER_BYTES ||
    Math.max(photo.width, photo.height) > PHOTO_MAX_PX
  );
}

/** The dimensions to draw at: at most PHOTO_MAX_PX on the long side, the shape kept, never larger than the photo. */
export function targetSize(
  width: number,
  height: number,
): { width: number; height: number } {
  const scale = Math.min(1, PHOTO_MAX_PX / Math.max(width, height, 1));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The copy is kept only when it is smaller than the photo. */
export const keepCompressed = (
  originalBytes: number,
  compressedBytes: number,
): boolean => compressedBytes > 0 && compressedBytes < originalBytes;

/** The copy's name: the photo's name with a ".jpg" extension, since the copy is always a JPEG. */
export function compressedName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot >= 0 ? name.slice(0, dot) : name).trim();
  return `${base || "photo"}.jpg`;
}

export type CompressedPhoto = {
  /** The file to hand in: the smaller copy, or the photo as it was. */
  file: File;
  /** The photo's size before, when the copy is kept. */
  compressedFrom?: number;
};

type Decoded = {
  image: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
};

// createImageBitmap turns the photo the right way up from its orientation data. Where that fails (older Safari has
// had bugs with it), an <img> is used instead, which browsers turn the right way by default.
async function decode(file: File): Promise<Decoded> {
  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    });
    return {
      image: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  } catch {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
    return {
      image: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  }
}

// A white background first, so a PNG's transparent parts don't turn black in the JPEG.
async function encodeJpeg(
  image: CanvasImageSource,
  width: number,
  height: number,
): Promise<Blob | null> {
  const offscreen = typeof OffscreenCanvas !== "undefined";
  const canvas = offscreen
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement("canvas"), { width, height });
  const ctx = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) return null;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if (canvas instanceof HTMLCanvasElement) {
    return new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", PHOTO_JPEG_QUALITY),
    );
  }
  return canvas.convertToBlob({
    type: "image/jpeg",
    quality: PHOTO_JPEG_QUALITY,
  });
}

/**
 * The photo made smaller when it needs to be and the copy is smaller; otherwise the photo as it was. Never throws:
 * a photo the browser can't draw is handed in unchanged, and its first bytes are checked as usual.
 */
export async function compressPhoto(file: File): Promise<CompressedPhoto> {
  let decoded: Decoded;
  try {
    decoded = await decode(file);
  } catch {
    return { file };
  }
  try {
    if (
      !needsCompression({
        size: file.size,
        width: decoded.width,
        height: decoded.height,
      })
    )
      return { file };
    const { width, height } = targetSize(decoded.width, decoded.height);
    const blob = await encodeJpeg(decoded.image, width, height);
    if (!blob || !keepCompressed(file.size, blob.size)) return { file };
    return {
      file: new File([blob], compressedName(file.name), {
        type: "image/jpeg",
        lastModified: file.lastModified,
      }),
      compressedFrom: file.size,
    };
  } catch {
    return { file };
  } finally {
    decoded.close();
  }
}
