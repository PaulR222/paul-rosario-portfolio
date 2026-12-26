"use client";

import { Children, useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

type Motion = { front: number; back: number; phase: "drag" | "throw" | "restore" | "return" };

function reduceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Update just the two visible layers during a drag, without rendering the entire archive.
function positionCards(stage: HTMLElement, x: number, y: number, width: number) {
  const progress = Math.min(1, Math.abs(x) / Math.min(300, width * 0.55));
  stage.style.setProperty("--swipe-x", x + "px");
  stage.style.setProperty("--swipe-y", Math.max(-48, Math.min(48, y * 0.34)) + "px");
  stage.style.setProperty("--tilt", Math.sign(x) * progress * 12 + "deg");
  stage.style.setProperty("--reveal", String(progress));
}

export function PhotoViewer({ children }: { children: ReactNode }) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const [motion, setMotion] = useState<Motion | null>(null);
  // Each pass through the looping gallery can dismiss the same photo differently.
  const exits = useRef<{ side: number; dy: number }[]>([]);
  const gesture = useRef<{
    id: number; x: number; y: number; time: number; width: number; dragging: boolean;
  } | null>(null);

  const navigate = useCallback((action: "next" | "back", dx = 0, dy = 0) => {
    const surface = stage.current;
    if (!surface || count < 2) return;
    const back = action === "back";
    const next = (index + (back ? -1 : 1) + count) % count;
    const exit = back
      ? exits.current.pop() ?? { side: -1, dy: 0 }
      : { side: dx > 0 ? 1 : -1, dy };
    if (!back) exits.current.push(exit);
    if (reduceMotion()) {
      setMotion(null);
    } else {
      positionCards(surface, dx, exit.dy, gesture.current?.width ?? surface.clientWidth);
      surface.style.setProperty("--exit-side", String(exit.side));
      setMotion(back
        ? { front: next, back: index, phase: "restore" }
        : { front: index, back: next, phase: "throw" });
    }
    gesture.current = null;
    setIndex(next);
  }, [count, index]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      navigate(event.key === "ArrowLeft" ? "back" : "next");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  useEffect(() => {
    const slide = stage.current?.children[index];
    if (!slide) return;
    // Warm the two possible reveals before the next gesture.
    for (const step of [-1, 1]) {
      const neighbor = stage.current?.children[(index + step + count) % count];
      const image = neighbor?.querySelector("img");
      if (image) image.loading = "eager";
      const moulding = neighbor?.querySelector<HTMLElement>("[data-moulding]")?.dataset.moulding;
      if (moulding) new Image().src = moulding;
    }
    const video = slide.querySelector("video");
    if (video) void video.play().catch(() => { /* Keep the poster if playback is blocked. */ });
    return () => video?.pause();
  }, [index, count]);

  function cancel() {
    if (!gesture.current) return;
    gesture.current = null;
    setMotion(current => current?.phase === "drag" ? { ...current, phase: "return" } : null);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary) return cancel();
    if (event.button !== 0 || count < 2) return;
    const surface = event.currentTarget;
    surface.setPointerCapture(event.pointerId);
    setMotion(null);
    gesture.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      width: surface.clientWidth, dragging: false,
    };
  }

  function drag(event: PointerEvent<HTMLDivElement>) {
    const from = gesture.current;
    if (from?.id !== event.pointerId || reduceMotion()) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.dragging) {
      if (Math.abs(dx) < Math.max(4, Math.abs(dy))) return;
      from.dragging = true;
      setMotion({ front: index, back: (index + 1) % count, phase: "drag" });
    }
    positionCards(event.currentTarget, dx, dy, from.width);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const from = gesture.current;
    if (from?.id !== event.pointerId) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    const threshold = event.timeStamp - from.time < 250 ? 24 : 52;
    if (Math.abs(dx) < threshold || Math.abs(dx) <= Math.abs(dy)) return cancel();
    navigate("next", dx, dy);
  }

  return (
    <section className="photo-viewer" aria-label="Photography archive" aria-roledescription="carousel">
      <div className="photo-stage" ref={stage} onPointerDown={start} onPointerMove={drag}
        onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
        data-motion={motion?.phase}
        onAnimationEnd={event => {
          if (["photo-throw", "photo-return", "photo-restore"].includes(event.animationName)) {
            setMotion(null);
          }
        }}>
        {slides.map((slide, i) => (
          <div key={i} className="photo-slide"
            hidden={i !== index && i !== motion?.front && i !== motion?.back}
            aria-hidden={i !== index}
            data-layer={i === motion?.front ? "front" : i === motion?.back ? "back" : undefined}>
            {slide}
          </div>
        ))}
      </div>
      {count > 1 && (
        <>
          <button type="button" className="photo-prev" aria-label="Previous photo" onClick={() => navigate("back")}>
            <Chevron />
          </button>
          <button type="button" className="photo-next" aria-label="Next photo" onClick={() => navigate("next")}>
            <Chevron />
          </button>
        </>
      )}
      <span className="sr-only" role="status" aria-atomic="true">
        {index + 1} of {count}.
      </span>
    </section>
  );
}

function Chevron() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}
