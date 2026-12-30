import { SHOT_WIDTHS, type ShotName } from "../content";
import ThemedImage from "./ThemedImage";

// A screenshot of the demo school in the page's current theme. Each shot exists in light and dark, at several widths
// (public/landing/shots/<name>[-dark]-<width>.webp), so the browser picks the sharpest one the screen needs, from a
// phone to a 4K TV. Both theme twins are in the HTML (ThemedImage); only the current theme's one downloads.
//
// Every shot is lazy, the hero's included, so a visitor never downloads both twins; `priority` raises the hero's
// fetch priority so it still loads first.
const srcSet = (name: ShotName, dark: boolean) =>
  SHOT_WIDTHS.map(
    (w) => `/landing/shots/${name}${dark ? "-dark" : ""}-${w}.webp ${w}w`,
  ).join(", ");

export default function Screenshot({
  name,
  alt,
  sizes,
  priority = false,
  className = "",
  width = 800,
  height = 500,
}: {
  name: ShotName;
  alt: string;
  /** How wide the image is drawn, for srcset (CSS lengths; rem follows the page's root size). */
  sizes: string;
  priority?: boolean;
  className?: string;
  /** The smallest file's size, which reserves the picture's space: 800x500 for full screens, 800x600 for the 4:3
   *  step crops. */
  width?: number;
  height?: number;
}) {
  return (
    <ThemedImage
      alt={alt}
      sizes={sizes}
      width={width}
      height={height}
      fetchPriority={priority ? "high" : "auto"}
      className={className}
      light={{
        src: `/landing/shots/${name}-800.webp`,
        srcSet: srcSet(name, false),
      }}
      dark={{
        src: `/landing/shots/${name}-dark-800.webp`,
        srcSet: srcSet(name, true),
      }}
    />
  );
}
