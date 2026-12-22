"use client";

import { useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

const dateLabel = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

type Props = { start: number; counts: number[]; children: ReactNode };

export function ContributionGrid({ start, counts, children }: Props) {
  const [selected, setSelected] = useState<number | null>(null);
  const last = counts.length - 1;
  const index = selected ?? last;
  const count = counts[index];
  const date = dateLabel.format(start + index * 86_400_000);
  const label = `${count || "No"} ${count === 1 ? "contribution" : "contributions"} on ${date}`;

  // Match the SVG's 8-unit squares and 2-unit gutters, including empty days.
  const width = Math.ceil(counts.length / 7) * 10 - 2;
  const x = (Math.floor(index / 7) * 10 + 4) / width;
  const y = ((index % 7) * 10 + 4) / 68;

  function inspect(event: PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const col = Math.floor(((event.clientX - box.left) * width / box.width + 1) / 10);
    const row = Math.floor(((event.clientY - box.top) * 68 / box.height + 1) / 10);
    const day = col * 7 + row;
    setSelected(col >= 0 && row >= 0 && row < 7 && day <= last ? day : null);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, number> = {
      ArrowLeft: index - 7, ArrowRight: index + 7, ArrowUp: index - 1, ArrowDown: index + 1,
      Home: 0, End: last,
    };
    if (event.key === "Escape") setSelected(null);
    if (!Object.hasOwn(keys, event.key)) return;
    event.preventDefault();
    setSelected(Math.max(0, Math.min(last, keys[event.key])));
  }

  return (
    <div
      className="github-days" role="slider" tabIndex={0} aria-label="Daily contributions"
      aria-valuemin={0} aria-valuemax={last} aria-valuenow={index} aria-valuetext={label}
      onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setSelected(last); }}
      onBlur={() => setSelected(null)} onKeyDown={navigate}
      onPointerDown={event => { event.currentTarget.focus({ preventScroll: true }); inspect(event); }}
      onPointerMove={inspect} onPointerCancel={() => setSelected(null)}
      onPointerLeave={event => { if (event.pointerType !== "touch") setSelected(null); }}
    >
      {children}
      {selected !== null && (
        <>
          <span className="github-highlight" style={{ left: `${100 * x}%`, top: `${100 * y}%`, width: `${800 / width}%` }} />
          <span className="github-tooltip" aria-hidden="true" style={{
            left: `${100 * x}%`, bottom: `${100 * (1 - y)}%`, transform: `translateX(-${100 * x}%)`,
          }}>{label}</span>
        </>
      )}
    </div>
  );
}
