import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Maximize } from "lucide-react";
import { useSwipe } from "@/hooks/useSwipe";
import type { SwipeDirection } from "@/lib/examCarousel";
import {
  ViewerError,
  viewerKeyAction,
  viewerText,
  type ViewerKeyAction,
} from "@/lib/documentViewer/viewerLogic";
import ViewerToolbar from "./ViewerToolbar";
import { useTouchZoom } from "./useTouchZoom";
import { onTouchZoom, zoomControls } from "./zoomControls";

// The document viewer's photo view (DOCUMENT_VIEWER_SPEC.md section 7): the photo from an object URL, fitted to the
// screen, with the file name as its alternative text (students' photos of their work have no better description).
// Fit, 100%, and zoom in and out in steps; double-click or double-tap switches between fit and 100%, and a pinch zooms.
// A photo zoomed past the screen pans with a drag (the scroll bars), or with the arrow keys on its area.

/** How far one press of an arrow key moves a zoomed photo. */
const PAN_STEP_PX = 48;
/** The padding around the photo (p-4), taken off the room it can fit into. */
const AREA_PADDING_PX = 32;

type PhotoZoom = { mode: "fit" } | { mode: "level"; level: number };
type Size = { width: number; height: number };

/** An object URL for the photo, revoked when it is no longer shown (section 5.3, step 6). */
function useObjectUrl(blob: Blob): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}

/** The scale "fit" works out to, for the zoom label and the first step in or out; it follows the window's size. */
function useFitScale(
  area: RefObject<HTMLDivElement | null>,
  natural: Size | null,
): number {
  const [fit, setFit] = useState(1);
  useEffect(() => {
    const box = area.current;
    if (!box || !natural) return;
    const measure = () =>
      setFit(
        Math.min(
          1,
          (box.clientWidth - AREA_PADDING_PX) / natural.width,
          (box.clientHeight - AREA_PADDING_PX) / natural.height,
        ),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [area, natural]);
  return fit;
}

export default function PhotoView({
  blob,
  name,
  onFailure,
  announce,
  onSwipe,
}: {
  blob: Blob;
  name: string;
  onFailure: (error: unknown) => void;
  announce: (text: string) => void;
  onSwipe: (direction: SwipeDirection) => void;
}) {
  const url = useObjectUrl(blob);
  const [zoom, setZoom] = useState<PhotoZoom>({ mode: "fit" });
  const [natural, setNatural] = useState<Size | null>(null);
  const [pinch, setPinch] = useState(1);
  const area = useRef<HTMLDivElement | null>(null);
  /** The last pointer pressed: a double-tap is handled by the touch zoom, so only a mouse's double-click counts here. */
  const lastPointer = useRef("mouse");
  const fitScale = useFitScale(area, natural);

  const atFit = zoom.mode === "fit";
  const scale = zoom.mode === "fit" ? fitScale : zoom.level;
  const setLevel = (level: number) => {
    setZoom({ mode: "level", level });
    announce(viewerText.zoomed(level));
  };
  const fit = () => {
    setZoom({ mode: "fit" });
    announce("Fit");
  };
  const toggleFit = () => (atFit ? setLevel(1) : fit());
  const zoom1 = zoomControls(scale, setLevel);

  const touch = useTouchZoom<HTMLDivElement>((event) =>
    onTouchZoom(event, { scale, setPinch, setLevel, toggleFit }),
  );
  const swipe = useSwipe<HTMLDivElement>(onSwipe, atFit, {
    insideDialog: true,
  });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = area.current;
    const keys: Partial<Record<ViewerKeyAction, () => void>> = {
      "zoom-in": zoom1.zoomIn,
      "zoom-out": zoom1.zoomOut,
      fit,
      left: () => el?.scrollBy({ left: -PAN_STEP_PX }),
      right: () => el?.scrollBy({ left: PAN_STEP_PX }),
    };
    const action = viewerKeyAction(e);
    const run = action ? keys[action] : undefined;
    if (!run) return;
    e.preventDefault();
    run();
  };

  const sized =
    natural && !atFit
      ? { width: natural.width * scale, height: natural.height * scale }
      : {};
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="order-last md:order-first">
        <ViewerToolbar
          label="Photo controls"
          items={[
            {
              kind: "button",
              key: "fit",
              label: "Fit",
              icon: <Maximize className="h-5 w-5" aria-hidden="true" />,
              pressed: atFit,
              onPress: fit,
            },
            {
              kind: "button",
              key: "actual",
              label: "100%",
              text: "100%",
              pressed: zoom.mode === "level" && zoom.level === 1,
              onPress: () => setLevel(1),
            },
            ...zoom1.items,
          ]}
        />
      </div>
      <div
        ref={(el) => {
          area.current = el;
          touch.current = el;
          swipe.current = el;
        }}
        tabIndex={0}
        role="region"
        aria-label={viewerText.photoArea(name)}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          lastPointer.current = e.pointerType;
        }}
        onDoubleClick={() => {
          if (lastPointer.current === "mouse") toggleFit();
        }}
        style={{ touchAction: atFit ? "pan-y" : "pan-x pan-y" }}
        className="dv-pages flex min-h-0 flex-1 overflow-auto bg-slate-200 p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 dark:bg-slate-950"
      >
        {url && (
          <img
            src={url}
            alt={name}
            draggable={false}
            onLoad={(e) => {
              const { naturalWidth: width, naturalHeight: height } =
                e.currentTarget;
              if (width > 0 && height > 0) setNatural({ width, height });
              announce(name);
            }}
            onError={() => onFailure(new ViewerError("damaged"))}
            style={{
              ...sized,
              transform: pinch === 1 ? undefined : `scale(${pinch})`,
            }}
            className={`dv-fade-in m-auto block select-none ${atFit ? "max-h-full max-w-full object-contain" : "max-w-none"}`}
          />
        )}
      </div>
    </div>
  );
}
