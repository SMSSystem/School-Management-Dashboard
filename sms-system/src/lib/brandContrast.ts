// Buttons in the school's colour (--brand-button-bg, set by components/BrandApplicator.tsx) carry white text, and
// WCAG 2.2 AA (1.4.3) needs at least 4.5:1 between them. A school can pick any colour, and even the default sky blue
// (#0284c7) only reaches 4.09:1, so the button colour is the school's colour darkened just enough to reach 4.5:1;
// a colour that already passes is used as it is. The light tints and the sidebar keep the school's own colour
// (--brand-accent). Pure, so it can be tested.

/** WCAG's minimum contrast for normal-size text. */
export const MIN_TEXT_CONTRAST = 4.5;

type Rgb = [number, number, number];

const toRgb = (hex: string): Rgb | null => {
  const h = hex.replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};

const toHex = (rgb: Rgb) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = ([r, g, b]: Rgb) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/**
 * Whether a school's colour can stand for the brand at all: not near white or near black, and not a grey. When it
 * can't, components/BrandApplicator.tsx uses the default sky blue instead. Anything that isn't #rrggbb can't.
 */
export function isBrandColorUsable(hex: string): boolean {
  const rgb = toRgb(hex);
  if (!rgb) return false;
  const lum = luminance(rgb);
  if (lum > 0.85 || lum < 0.02) return false;
  const max = Math.max(...rgb);
  const min = Math.min(...rgb);
  const saturation = max === 0 ? 0 : (max - min) / max;
  return saturation >= 0.15;
}

/** The contrast ratio between white text and this colour (1 to 21), or 0 for a value that isn't a #rrggbb colour. */
export function contrastWithWhite(hex: string): number {
  const rgb = toRgb(hex);
  return rgb ? 1.05 / (luminance(rgb) + 0.05) : 0;
}

/**
 * The colour to use behind white button text: `hex` itself when white on it reaches 4.5:1, otherwise `hex` mixed with
 * black in 1% steps until it does (the same hue, only deeper). A value that isn't a #rrggbb colour comes back as it is.
 */
export function buttonColorFor(hex: string): string {
  const rgb = toRgb(hex);
  if (!rgb) return hex;
  for (let dark = 0; dark <= 100; dark += 1) {
    const mixed = rgb.map((v) => v * (1 - dark / 100)) as Rgb;
    if (1.05 / (luminance(mixed) + 0.05) >= MIN_TEXT_CONTRAST)
      return toHex(mixed);
  }
  return "#000000";
}
