import type { ImgHTMLAttributes } from "react";

// A light and a dark copy of one picture: the one for the other theme is `display: none`, which keeps it out of the
// accessibility tree and, being lazy, never downloaded. One place for the pair (Screenshot and PhoneShot use it).
type Source = { src: string; srcSet?: string };

export default function ThemedImage({
  light,
  dark,
  alt,
  className = "",
  ...img
}: {
  light: Source;
  dark: Source;
  alt: string;
  className?: string;
} & Pick<
  ImgHTMLAttributes<HTMLImageElement>,
  "sizes" | "width" | "height" | "fetchPriority"
>) {
  const common = {
    ...img,
    loading: "lazy" as const,
    decoding: "async" as const,
  };
  return (
    <>
      <img
        alt={alt}
        {...common}
        {...light}
        className={`block dark:hidden ${className}`.trim()}
      />
      <img
        alt={alt}
        {...common}
        {...dark}
        className={`hidden dark:block ${className}`.trim()}
      />
    </>
  );
}
