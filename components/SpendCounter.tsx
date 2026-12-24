"use client";

import { useEffect, useMemo, useState } from "react";

export function SpendCounter({ initialSpend, startTime, spendPerSecond }: {
  initialSpend: number;
  startTime: number;
  spendPerSecond: number;
}) {
  const [spend, setSpend] = useState(initialSpend);
  const formatter = useMemo(() => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }), []);

  useEffect(() => {
    const calculateManagedSpend = () => initialSpend + Math.max(0, Date.now() - startTime) / 1000 * spendPerSecond;
    const frame = window.requestAnimationFrame(() => setSpend(Math.round(calculateManagedSpend())));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return () => window.cancelAnimationFrame(frame);
    const timer = window.setInterval(() => setSpend(Math.round(calculateManagedSpend())), 250);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [initialSpend, startTime, spendPerSecond]);

  return (
    <div className="spend-counter">
      <span className="spend-value" aria-live="off">{formatter.format(spend)}</span>
      <span className="spend-label"><i aria-hidden="true" /> AD SPEND ACTIVELY MANAGED</span>
    </div>
  );
}
