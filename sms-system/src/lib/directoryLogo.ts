// The registration_directory entry's copy of a school's logo (docs/login/LOGIN_ARCHITECTURE.md §6). Every login
// visitor downloads every entry, and the login page draws the logo at 48 px, so the entry keeps a copy at most
// 128 px across, as WebP. A browser that cannot encode WebP gives PNG instead (the HTML canvas rule), which keeps
// transparency. The full logo stays on institutions/{id}.
//
// Because the copy never equals the full logo, the entry also keeps logoSource: a short fingerprint of the full
// logo it was made from. A writer compares fingerprints to tell whether the copy is out of date.
// scripts/directoryLogosLogic.mjs repeats these rules for the backfill script; directoryLogo.test.ts keeps the two
// in step.

/** The longest side of the directory's logo copy, in pixels. */
export const DIRECTORY_LOGO_PX = 128;
/** WebP quality of the copy (0 to 1). */
export const DIRECTORY_LOGO_QUALITY = 0.85;

/** The fields a directory entry stores for its logo. Both are null when the school has no logo. */
export type DirectoryLogo = {
  logoUrl: string | null;
  logoSource: string | null;
};

/** The width and height of an image scaled to fit within `max` pixels; never enlarged. */
export function fitWithin(
  width: number,
  height: number,
  max: number,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** The first 16 hex digits of the SHA-256 of the full logo, or null for no logo. */
export async function logoFingerprint(
  logoUrl: string | null | undefined,
): Promise<string | null> {
  if (!logoUrl) return null;
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(logoUrl),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  )
    .join("")
    .slice(0, 16);
}

/**
 * What the registration switch's keep-fresh check must rewrite (components/RegistrationDirectoryToggle.tsx): the
 * logo when the entry's logoSource is not the current logo's fingerprint (an entry from before the copies has
 * none, so it gets one), and whether anything at all is out of date. `logoSourceNow` is
 * logoFingerprint(the school's current logo).
 */
export function keepFreshPlan(args: {
  entry: { name?: string; logoSource?: string | null };
  name: string;
  logoSourceNow: string | null;
  calendarStale: boolean;
}): { write: boolean; logo: boolean } {
  const logo = (args.entry.logoSource ?? null) !== args.logoSourceNow;
  return {
    logo,
    write: logo || args.calendarStale || args.entry.name !== args.name,
  };
}

function shrink(logoUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      // A logo stored as a link from another site taints the canvas, and toDataURL then throws: reject, so the
      // caller keeps the link instead of waiting forever.
      try {
        const { width, height } = fitWithin(
          img.naturalWidth,
          img.naturalHeight,
          DIRECTORY_LOGO_PX,
        );
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/webp", DIRECTORY_LOGO_QUALITY));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("The logo could not be read."));
    img.src = logoUrl;
  });
}

/**
 * The directory's copy of a logo and its fingerprint. The smaller of the copy and the original is kept, so a logo
 * that is already small, or a link, is stored as it is; so is a logo the browser cannot redraw.
 */
export async function directoryLogo(
  logoUrl: string | null | undefined,
): Promise<DirectoryLogo> {
  if (!logoUrl) return { logoUrl: null, logoSource: null };
  const [copy, logoSource] = await Promise.all([
    shrink(logoUrl).catch(() => logoUrl),
    logoFingerprint(logoUrl),
  ]);
  return { logoUrl: copy.length < logoUrl.length ? copy : logoUrl, logoSource };
}
