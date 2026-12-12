"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

export function SpendCounter({ initialSpend, measuredAt, spendPerSecond }: {
  initialSpend: number;
  measuredAt: number;
  spendPerSecond: number;
}) {
  const reduceMotion = useReducedMotion();
  const [spend, setSpend] = useState(initialSpend);
  const formatter = useMemo(() => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }), []);

  useEffect(() => {
    const calculateManagedSpend = () => initialSpend + Math.max(0, Date.now() - measuredAt) / 1000 * spendPerSecond;
    const frame = window.requestAnimationFrame(() => setSpend(calculateManagedSpend()));
    if (reduceMotion) return () => window.cancelAnimationFrame(frame);
    const timer = window.setInterval(() => setSpend(calculateManagedSpend()), 250);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [initialSpend, measuredAt, reduceMotion, spendPerSecond]);

  return (
    <motion.div className="spend-counter" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.78, duration: 0.55 }}>
      <span className="spend-value" aria-live="off">{formatter.format(spend)}</span>
      <span className="spend-label"><i aria-hidden="true" /> AD SPEND ACTIVELY MANAGED</span>
    </motion.div>
  );
}
