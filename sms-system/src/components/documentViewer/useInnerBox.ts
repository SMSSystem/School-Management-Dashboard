import { useEffect, useState, type RefObject } from "react";
import { innerBox } from "@/lib/documentViewer/viewerLogic";

// The room inside the pages area or the photo's area (DOCUMENT_VIEWER_SPEC.md sections 6.3 and 7), for Fit width,
// Fit page and the photo's Fit. The padding is read from the element's style, since it is in rem and grows with the
// browser's text size. It follows the window, the text size and, on a phone, the toolbar's height.

export type Size = { width: number; height: number };

export function useInnerBox(element: RefObject<HTMLElement | null>): Size {
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  useEffect(() => {
    const el = element.current;
    if (!el) return;
    const measure = () => {
      const style = getComputedStyle(el);
      setBox(
        innerBox(
          { width: el.clientWidth, height: el.clientHeight },
          {
            left: parseFloat(style.paddingLeft),
            right: parseFloat(style.paddingRight),
            top: parseFloat(style.paddingTop),
            bottom: parseFloat(style.paddingBottom),
          },
        ),
      );
    };
    measure();
    // The content box changes when the padding does, so a new text size is measured too.
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [element]);
  return box;
}
