"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";

type IllustrationType = "strategy" | "analysis" | "reporting" | "communication" | "account" | "ai" | "automation";

type Capability = {
  id: IllustrationType;
  label: string;
};

const capabilities: Capability[] = [
  { id: "strategy", label: "Full Funnel Strategy" },
  { id: "analysis", label: "In-Depth Analysis" },
  { id: "reporting", label: "Actionable Reporting" },
  { id: "communication", label: "Client Communication" },
  { id: "account", label: "Campaign Management" },
  { id: "ai", label: "Effective AI Utilization" },
  { id: "automation", label: "Process Automation" },
];

// Replace these three values when real managed-spend figures are available.
export const spendConfig = {
  historicalManagedSpend: 26000000,
  currentMonthlyManagedSpend: 2000000,
  calculationStartDate: "2026-07-20T00:00:00",
};

const spendRatePerSecond = spendConfig.currentMonthlyManagedSpend / 30.4375 / 24 / 60 / 60;
const calculateManagedSpend = () =>
  spendConfig.historicalManagedSpend +
  Math.max(0, (Date.now() - new Date(spendConfig.calculationStartDate).getTime()) / 1000) * spendRatePerSecond;

function SpendCounter() {
  const reduceMotion = useReducedMotion();
  const [spend, setSpend] = useState(spendConfig.historicalManagedSpend);
  const formatter = useMemo(() => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }), []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => setSpend(calculateManagedSpend()));
    if (reduceMotion) return () => window.cancelAnimationFrame(frame);
    const timer = window.setInterval(() => setSpend(calculateManagedSpend()), 250);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [reduceMotion]);

  return (
    <motion.div className="spend-counter" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.78, duration: 0.55 }}>
      <span className="spend-value" aria-live="off">{formatter.format(spend)}</span>
      <span className="spend-label"><i aria-hidden="true" /> AD SPEND ACTIVELY MANAGED</span>
    </motion.div>
  );
}

export function HeroSection() {
  return (
    <main className="portfolio">
      <section className="portfolio-intro" aria-label="About Paul Rosario">
        <h1>Hey! I&apos;m Paul. I love marketing.</h1>
        <figure className="portfolio-portrait">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/paul-headshot.jpg" alt="Paul Rosario" width="1169" height="1169" />
        </figure>
        <div className="portfolio-intro-body">
          <p>I have over 6 years of marketing experience with 3 of those years being in paid media.</p>
          <p>
            I am deeply experienced in analytics, reporting, client communication,
            campaign &amp; project management, strategy, automation, and AI systems.
            I use all of those for our partners everyday.
          </p>
          <p>I&apos;m very much a growth oriented individual who is hungry for meaningful responsibilities.</p>
        </div>
      </section>

      <section className="portfolio-details" aria-label="Performance marketing capabilities">
        <div className="portfolio-details-heading">
          <span className="portfolio-kicker">What I do</span>
          <h2>Strategy, analysis, and systems for smarter growth.</h2>
        </div>
        <div className="portfolio-details-body">
          <ul className="portfolio-capabilities">
            {capabilities.map((capability) => <li key={capability.id}>{capability.label}</li>)}
          </ul>
          <div className="portfolio-illustration">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/paul-illustration.png" alt="Illustration of Paul Rosario" />
          </div>
        </div>
      </section>
      <SpendCounter />
    </main>
  );
}
