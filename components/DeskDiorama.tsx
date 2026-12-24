"use client";

/**
 * DeskDiorama: an interactive 3D paper/monochrome desk for paulrosario.com.
 * Zero dependencies: a tiny perspective engine on <canvas> 2D (depth-sorted faces,
 * directional shading, ink edges), Web Audio for the turntable loop, React for the UI.
 *
 * Usage:
 *   import DeskDiorama from "@/components/DeskDiorama";
 *   <DeskDiorama />                       // defaults
 *   <DeskDiorama showDetailCard={false} onSelectObject={(id) => console.log(id)} />
 */
import { useEffect, useRef, useState } from "react";
import type { PointerEvent as RPointerEvent, CSSProperties, ReactNode } from "react";

type V3 = [number, number, number];
export type DeskObjectId = "camera" | "golf" | "ball" | "monitor" | "lamp" | "turntable" | "sticky" | "coffee" | "frame" | "globe";
type Paint = (c: CanvasRenderingContext2D) => void;
export interface DeskPhoto { src: string; thumbnail?: string; alt: string; label: string; date?: string }
type ObjId = DeskObjectId;

const NAMES: Record<ObjId, string> = {
  camera: "Camera", golf: "Golf mug", ball: "Golf ball", monitor: "Monitor", lamp: "Desk lamp",
  turntable: "Turntable", sticky: "Sticky notes", coffee: "Coffee", frame: "Photo frame", globe: "Desk globe",
};
const IDS: ObjId[] = ["camera", "golf", "ball", "monitor", "lamp", "turntable", "sticky", "coffee", "frame", "globe"];
const NOTES: string[] = [
  "Build log: /golf is live. All 18 holes of Augusta with real USGS elevation.",
  "Next: a daily wind challenge on /golf. Same wind for everyone that day.",
  "Idea: tag /photography shots with places and pin them on a little map.",
  "Blog post #1: how the golf game got built.",
];
const SECRET_NOTE = "Back of the stack: tap the golf ball three times and aim for the mug.";
const LINKS = {
  home: "https://www.paulrosario.com",
  photography: "https://www.paulrosario.com/photography",
  golf: "https://www.paulrosario.com/golf",
  x: "https://x.com/PaulRosario_",
  ig: "https://www.instagram.com/paulrosario_/",
  li: "https://www.linkedin.com/in/paulrosario22/",
};

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scl = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3): number => Math.sqrt(dot(a, a));
const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rotY = (v: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const rotAxis = (v: V3, k: V3, a: number): V3 => { const c = Math.cos(a), s = Math.sin(a); return add(add(scl(v, c), scl(cross(k, v), s)), scl(k, dot(k, v) * (1 - c))); };
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c: V3, a?: number): string => "rgba(" + Math.round(clamp(c[0], 0, 255)) + "," + Math.round(clamp(c[1], 0, 255)) + "," + Math.round(clamp(c[2], 0, 255)) + "," + (a === undefined ? 1 : a) + ")";

interface Face { pts: V3[]; n: V3; g: number; id?: ObjId; emit?: number; seam?: boolean; decal?: Paint; dw?: number; dh?: number; lit?: boolean; bias?: number }
interface Hit { id: ObjId; xs?: number[]; ys?: number[]; cx?: number; cy?: number; r?: number }
interface Item { z: number; fn: () => void; hit?: Hit }
interface Wisp { age: number; life: number; seed: number; amp: number }
interface Ball { p: V3; v: V3; mode: "rest" | "air" | "hole" | "drop" | "cup"; t: number; from: V3; hv: V3 }
interface Sim {
  W: number; H: number; dpr: number; font: string; mono: string;
  yaw: number; pitch: number; dist: number; tgt: V3;
  gYaw: number; gPitch: number; gDist: number; gTgt: V3;
  night: number; nightOn: boolean; perf: boolean;
  hover: ObjId | null; lift: Record<ObjId, number>; time: number;
  ball: Ball; ballTaps: number;
  globeA: number; globeV: number; recA: number; recV: number; playing: boolean; arm: number;
  wisps: Wisp[]; spawn: number;
  photo: number; flipFrom: number; flipT: number; auto: boolean; autoT: number;
  note: number; prevNote: number; noteT: number; flash: number;
  hits: Hit[]; dragging: boolean;
}

const HOME_YAW = 0.42, HOME_PITCH = 0.52, HOME_DIST = 17, HOME_TGT: V3 = [0, 0.7, 0];
const POS: Record<ObjId, V3> = {
  monitor: [0, 0, -2.1], lamp: [-4.9, 0, -2.2], frame: [-3.3, 0, -0.5], camera: [-2.1, 0, 1.7],
  sticky: [0.3, 0, 1.9], coffee: [-4.5, 0, 1.5], golf: [2.3, 0, 1.5], ball: [3.05, 0.22, 2.25],
  turntable: [4.0, 0, -1.3], globe: [4.7, 0, 1.6],
};
const BALL_R = 0.22;
const SPOT: V3 = [-2.7, 0, -0.2];
const LAMP_J: V3 = [-3.4, 3.7, -1.4];
const LAMP_DIR: V3 = norm(sub(SPOT, LAMP_J));
const LAMP_O: V3 = add(LAMP_J, scl(LAMP_DIR, 0.9));
const LDAY: V3 = norm([-0.45, 1, 0.55]);
const INK: V3 = [28, 28, 27], PAPER: V3 = [247, 244, 237], NINK: V3 = [9, 9, 11], NPAPER: V3 = [118, 116, 112];

function makeSim(): Sim {
  const lift = {} as Record<ObjId, number>;
  IDS.forEach((id: ObjId) => { lift[id] = 0; });
  return {
    W: 0, H: 0, dpr: 1, font: "sans-serif", mono: "monospace",
    yaw: HOME_YAW - 0.5, pitch: HOME_PITCH + 0.25, dist: HOME_DIST + 5, tgt: [0, 0.7, 0],
    gYaw: HOME_YAW, gPitch: HOME_PITCH, gDist: HOME_DIST, gTgt: [0, 0.7, 0],
    night: 0, nightOn: false, perf: false, hover: null, lift, time: 0,
    ball: { p: [POS.ball[0], BALL_R, POS.ball[2]], v: [0, 0, 0], mode: "rest", t: 0, from: [0, 0, 0], hv: [0, 0, 0] }, ballTaps: 0,
    globeA: 0, globeV: 0.35, recA: 0, recV: 0, playing: false, arm: 0,
    wisps: [], spawn: 0, photo: 0, flipFrom: 0, flipT: 1, auto: true, autoT: 0,
    note: 0, prevNote: 0, noteT: 1, flash: 0, hits: [], dragging: false,
  };
}

function perp(d: V3): [V3, V3] {
  const up: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(d, up));
  return [e1, norm(cross(d, e1))];
}
function box(out: Face[], c: V3, ax: V3, ay: V3, az: V3, g: number, id?: ObjId, noBottom?: boolean, topBias = 0): void {
  const P = (i: number, j: number, k: number): V3 => add(add(add(c, scl(ax, i)), scl(ay, j)), scl(az, k));
  const nx = norm(ax), ny = norm(ay), nz = norm(az);
  out.push({ pts: [P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)], n: nx, g, id });
  out.push({ pts: [P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), P(-1, -1, -1)], n: scl(nx, -1), g, id });
  out.push({ pts: [P(-1, 1, -1), P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1)], n: ny, g, id, bias: topBias });
  if (!noBottom) out.push({ pts: [P(-1, -1, 1), P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1)], n: scl(ny, -1), g, id });
  out.push({ pts: [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], n: nz, g, id });
  out.push({ pts: [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)], n: scl(nz, -1), g, id });
}
function boxY(out: Face[], c: V3, sx: number, sy: number, sz: number, yaw: number, g: number, id?: ObjId, topBias = 0): void {
  box(out, c, rotY([sx / 2, 0, 0], yaw), [0, sy / 2, 0], rotY([0, 0, sz / 2], yaw), g, id, false, topBias);
}
function beam(out: Face[], a: V3, b: V3, t: number, g: number, id?: ObjId): void {
  const d = sub(b, a); const dn = norm(d); const [e1, e2] = perp(dn);
  box(out, scl(add(a, b), 0.5), scl(dn, len(d) / 2), scl(e1, t / 2), scl(e2, t / 2), g, id);
}
interface CylOpts { capA?: boolean; capB?: boolean; gCap?: number; emitB?: number; rot?: number }
function cyl(out: Face[], a: V3, b: V3, ra: number, rb: number, seg: number, g: number, id?: ObjId, o?: CylOpts): void {
  const d = norm(sub(b, a)); const [e1, e2] = perp(d); const rot = o && o.rot ? o.rot : 0;
  const ring = (c: V3, r: number, i: number): V3 => { const t = (i / seg) * Math.PI * 2 + rot; return add(c, add(scl(e1, Math.cos(t) * r), scl(e2, Math.sin(t) * r))); };
  const slope = (ra - rb) / (len(sub(b, a)) || 1);
  for (let i = 0; i < seg; i++) {
    const t = ((i + 0.5) / seg) * Math.PI * 2 + rot;
    const n = add(scl(e1, Math.cos(t)), scl(e2, Math.sin(t)));
    out.push({ pts: [ring(a, ra, i), ring(a, ra, i + 1), ring(b, rb, i + 1), ring(b, rb, i)], n: norm(add(n, scl(d, slope))), g, id, seam: true });
  }
  const gc = o && o.gCap !== undefined ? o.gCap : g;
  if (!o || o.capB !== false) { const pts: V3[] = []; for (let i = 0; i < seg; i++) pts.push(ring(b, rb, i)); out.push({ pts, n: d, g: gc, id, emit: o ? o.emitB : undefined }); }
  if (o && o.capA) { const pts: V3[] = []; for (let i = 0; i < seg; i++) pts.push(ring(a, ra, i)); out.push({ pts, n: scl(d, -1), g: gc, id }); }
}
function decal(out: Face[], tl: V3, tr: V3, bl: V3, dw: number, dh: number, paint: Paint, id?: ObjId, lit?: boolean): void {
  const br = add(tr, sub(bl, tl));
  out.push({ pts: [tl, tr, br, bl], n: norm(cross(sub(bl, tl), sub(tr, tl))), g: 1, id, decal: paint, dw, dh, lit, bias: -0.03 });
}
function wrapText(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number): void {
  const words = text.split(" "); let line = ""; let yy = y;
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (c.measureText(t).width > maxW && line) { c.fillText(line, x, yy); line = w; yy += lh; } else line = t;
  }
  if (line) c.fillText(line, x, yy);
}
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
}
function warmAt(c: V3, n: V3): number {
  const hd = Math.hypot(c[0] - SPOT[0], c[2] - SPOT[2]);
  const k = Math.max(0, 1 - hd / 3.8);
  const lam = Math.max(0, dot(n, norm(sub(LAMP_O, c))));
  return k * k * (0.3 + 0.7 * lam);
}

function stepSim(s: Sim, dt: number, onAuto: () => void, onHole: () => void): void {
  s.time += dt;
  const e = 1 - Math.exp(-dt * (s.dragging ? 16 : 4.5));
  s.yaw += (s.gYaw - s.yaw) * e; s.pitch += (s.gPitch - s.pitch) * e; s.dist += (s.gDist - s.dist) * e;
  s.tgt = [lerp(s.tgt[0], s.gTgt[0], e), lerp(s.tgt[1], s.gTgt[1], e), lerp(s.tgt[2], s.gTgt[2], e)];
  s.night += ((s.nightOn ? 1 : 0) - s.night) * (1 - Math.exp(-dt * 4));
  const le = 1 - Math.exp(-dt * 12);
  IDS.forEach((id: ObjId) => { s.lift[id] += ((s.hover === id ? 1 : 0) - s.lift[id]) * le; });
  s.globeA += s.globeV * dt; s.globeV = 0.35 + (s.globeV - 0.35) * Math.exp(-dt * 0.8);
  s.recV += ((s.playing ? 3.49 : 0) - s.recV) * (1 - Math.exp(-dt * 2.2)); s.recA += s.recV * dt;
  s.arm += ((s.playing ? 1 : 0) - s.arm) * (1 - Math.exp(-dt * 3));
  s.wisps.forEach((w: Wisp) => { w.age += dt; });
  s.wisps = s.wisps.filter((w: Wisp) => w.age < w.life);
  s.spawn -= dt;
  if (s.spawn <= 0) { s.wisps.push({ age: 0, life: 3 + Math.random() * 1.5, seed: Math.random() * 10, amp: 0.1 + Math.random() * 0.1 }); s.spawn = s.perf ? 1.5 : 0.85; }
  if (s.flipT < 1) s.flipT = Math.min(1, s.flipT + dt / 0.7);
  if (s.noteT < 1) s.noteT = Math.min(1, s.noteT + dt / 0.6);
  if (s.auto) { s.autoT += dt; if (s.autoT > 4.5) { s.autoT = 0; onAuto(); } }
  s.flash = Math.max(0, s.flash - dt * 2.5);
  const b = s.ball; const G = POS.golf;
  if (b.mode === "air") {
    b.v[1] -= 9.8 * dt; b.p = add(b.p, scl(b.v, dt));
    if (Math.abs(b.p[0]) > 5.9) { b.v[0] *= -0.6; b.p[0] = clamp(b.p[0], -5.9, 5.9); }
    if (Math.abs(b.p[2]) > 3.2) { b.v[2] *= -0.6; b.p[2] = clamp(b.p[2], -3.2, 3.2); }
    const dx = b.p[0] - G[0], dz = b.p[2] - G[2]; const hd = Math.hypot(dx, dz);
    if (hd < 0.42 + BALL_R && b.p[1] < 0.95 + BALL_R * 0.5) {
      const nx = dx / (hd || 1), nz = dz / (hd || 1);
      b.p[0] = G[0] + nx * (0.42 + BALL_R); b.p[2] = G[2] + nz * (0.42 + BALL_R);
      const vn = b.v[0] * nx + b.v[2] * nz; if (vn < 0) { b.v[0] -= 1.6 * vn * nx; b.v[2] -= 1.6 * vn * nz; }
    }
    if (b.p[1] < BALL_R) {
      b.p[1] = BALL_R;
      if (Math.abs(b.v[1]) < 0.9) { b.v = [0, 0, 0]; b.mode = "rest"; }
      else b.v = [b.v[0] * 0.8, -b.v[1] * 0.58, b.v[2] * 0.8];
    }
  } else if (b.mode === "rest") {
    const k = 1 - Math.exp(-dt * 1.4);
    b.p = [lerp(b.p[0], POS.ball[0], k), BALL_R, lerp(b.p[2], POS.ball[2], k)];
  } else if (b.mode === "hole") {
    b.t += dt; const T = 0.9; const tt = Math.min(b.t, T);
    b.p = [b.from[0] + b.hv[0] * tt, b.from[1] + b.hv[1] * tt - 4.9 * tt * tt, b.from[2] + b.hv[2] * tt];
    if (b.t >= T) { b.mode = "drop"; b.v = [0, b.hv[1] - 9.8 * T, 0]; b.p = [G[0], b.p[1], G[2]]; }
  } else if (b.mode === "drop") {
    b.v[1] -= 9.8 * dt; b.p[1] += b.v[1] * dt;
    if (b.p[1] <= 0.45) { b.p[1] = 0.45; b.mode = "cup"; b.t = 0; onHole(); }
  } else if (b.mode === "cup") {
    b.t += dt;
    if (b.t > 2.8) { b.mode = "air"; b.p = [G[0], 1.05, G[2]]; b.v = [1.0, 3.8, 0.8]; }
  }
}

function renderScene(ctx: CanvasRenderingContext2D, s: Sim, imgs: (HTMLImageElement | null)[]): void {
  const W = s.W, H = s.H; if (W < 20 || H < 20) return;
  ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
  const nt = s.night; const font = s.font, mono = s.mono;
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0, rgb(mix3([247, 244, 237], [27, 27, 31], nt))); gr.addColorStop(1, rgb(mix3([232, 228, 219], [11, 11, 14], nt)));
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);

  const cp = Math.cos(s.pitch);
  const eye: V3 = add(s.tgt, [s.dist * cp * Math.sin(s.yaw), s.dist * Math.sin(s.pitch), s.dist * cp * Math.cos(s.yaw)]);
  const f = norm(sub(s.tgt, eye)); const r = norm(cross(f, [0, 1, 0])); const u = cross(r, f);
  const focal = Math.min(W * 1.2, H * 2.0); const cx = W / 2, cy = H * clamp(0.42 + (W - 440) * 0.0004, 0.42, 0.56);
  const P = (p: V3): { x: number; y: number; z: number } => {
    const d = sub(p, eye); const z = Math.max(0.1, dot(d, f));
    return { x: cx + (dot(d, r) * focal) / z, y: cy - (dot(d, u) * focal) / z, z };
  };
  const seg = s.perf ? 12 : 22;
  const L = (id: ObjId): number => s.lift[id] * 0.16;
  const edge = rgb(mix3(INK, [255, 236, 205], nt), lerp(0.5, 0.12, nt));

  const shade = (fc: Face, c: V3): string => {
    const g = fc.g, n = fc.n;
    const day = mix3(INK, PAPER, g * (0.66 + 0.34 * Math.max(0, dot(n, LDAY))));
    const w = warmAt(c, n); const amp = w * (0.25 + 0.65 * g);
    const nb = mix3(NINK, NPAPER, g * (0.17 + 0.1 * Math.max(0, n[1])));
    const night: V3 = [nb[0] + 255 * amp, nb[1] + 186 * amp, nb[2] + 112 * amp];
    let col = mix3(day, night, nt);
    if (fc.emit) col = mix3(col, [255, 226, 172], fc.emit * (0.2 + 0.8 * nt));
    return rgb(col);
  };
  const path = (pp: { x: number; y: number }[]): void => {
    ctx.beginPath(); ctx.moveTo(pp[0].x, pp[0].y);
    for (let i = 1; i < pp.length; i++) ctx.lineTo(pp[i].x, pp[i].y);
    ctx.closePath();
  };
  const toItem = (fc: Face): Item | null => {
    let c: V3 = [0, 0, 0]; fc.pts.forEach((p: V3) => { c = add(c, p); }); c = scl(c, 1 / fc.pts.length);
    if (dot(fc.n, sub(eye, c)) <= 0) return null;
    const pp = fc.pts.map((p: V3) => P(p));
    let z = 0; pp.forEach((p: { z: number }) => { z += p.z; }); z = z / pp.length + (fc.bias || 0);
    const hit: Hit | undefined = fc.id ? { id: fc.id, xs: pp.map((p: { x: number }) => p.x), ys: pp.map((p: { y: number }) => p.y) } : undefined;
    if (fc.decal) {
      const paint = fc.decal; const dw = fc.dw || 1, dh = fc.dh || 1; const lit = fc.lit;
      return { z, hit, fn: () => {
        const p0 = pp[0], p1 = pp[1], p3 = pp[3];
        ctx.save(); path(pp); ctx.clip();
        ctx.transform((p1.x - p0.x) / dw, (p1.y - p0.y) / dw, (p3.x - p0.x) / dh, (p3.y - p0.y) / dh, p0.x, p0.y);
        paint(ctx); ctx.restore();
        if (!lit && nt > 0.01) {
          const w = warmAt(c, fc.n);
          path(pp); ctx.fillStyle = "rgba(10,10,14," + (nt * Math.max(0, 0.72 - w * 0.75)).toFixed(3) + ")"; ctx.fill();
          if (w > 0.02) { ctx.fillStyle = "rgba(255,170,80," + (nt * w * 0.16).toFixed(3) + ")"; ctx.fill(); }
        }
      } };
    }
    const col = shade(fc, c); const seam = fc.seam;
    return { z, hit, fn: () => {
      path(pp); ctx.fillStyle = col; ctx.fill();
      ctx.lineJoin = "round";
      if (seam) { ctx.strokeStyle = col; ctx.lineWidth = 0.8; ctx.stroke(); }
      else { ctx.strokeStyle = edge; ctx.lineWidth = 0.9; ctx.stroke(); }
    } };
  };
  const ellipseOnDesk = (x: number, z: number, rx: number, rz: number, y: number): { x: number; y: number; z: number }[] => {
    const out: { x: number; y: number; z: number }[] = [];
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; out.push(P([x + Math.cos(a) * rx, y, z + Math.sin(a) * rz])); }
    return out;
  };

  // floor shadow
  {
    const pp = ellipseOnDesk(0, 0, 8, 4.6, -4.05); const c0 = P([0, -4.05, 0]); const c1 = P([8, -4.05, 0]);
    const g2 = ctx.createRadialGradient(c0.x, c0.y, 0, c0.x, c0.y, Math.max(10, Math.abs(c1.x - c0.x)));
    g2.addColorStop(0, "rgba(0,0,0," + lerp(0.14, 0.45, nt) + ")"); g2.addColorStop(1, "rgba(0,0,0,0)");
    path(pp); ctx.fillStyle = g2; ctx.fill();
  }
  // desk
  const desk: Face[] = [];
  boxY(desk, [0, -0.2, 0], 12.4, 0.4, 6.8, 0, 0.9);
  ([[-5.75, -3.0], [5.75, -3.0], [-5.75, 3.0], [5.75, 3.0]] as [number, number][]).forEach((q: [number, number]) => boxY(desk, [q[0], -2.2, q[1]], 0.36, 3.6, 0.36, 0, 0.8));
  boxY(desk, [0, -1.0, -3.0], 11.2, 0.3, 0.12, 0, 0.8);
  desk.map(toItem).filter((it: Item | null): it is Item => it !== null).sort((a: Item, b: Item) => b.z - a.z).forEach((it: Item) => it.fn());

  // contact shadows + lamp pool
  const shA = lerp(0.1, 0.32, nt);
  const bp = s.ball.p;
  const shadows: [number, number, number, number][] = [
    [0, -0.2, 1.85, 0.62], [0, -2.1, 0.85, 0.55], [-4.9, -2.2, 0.72, 0.72], [-3.3, -0.55, 1.15, 0.5], [-2.1, 1.7, 0.95, 0.5],
    [-4.5, 1.5, 0.55, 0.55], [2.3, 1.5, 0.55, 0.55], [4.0, -1.3, 1.6, 1.25], [4.7, 1.6, 0.45, 0.45], [0.3, 1.9, 0.82, 0.82],
  ];
  if (s.ball.mode !== "cup" && !(s.ball.mode === "drop" && bp[1] < 0.95)) { const k = 1 / (1 + Math.max(0, bp[1] - BALL_R) * 0.8); shadows.push([bp[0], bp[2], 0.26 * k, 0.26 * k]); }
  ctx.fillStyle = "rgba(0,0,0," + shA.toFixed(3) + ")";
  shadows.forEach((q: [number, number, number, number]) => { path(ellipseOnDesk(q[0], q[1], q[2], q[3], 0.004)); ctx.fill(); });
  if (nt > 0.01) {
    const c0 = P(SPOT); const c1 = P(add(SPOT, [3.6, 0, 0])); const rad = Math.max(10, Math.hypot(c1.x - c0.x, c1.y - c0.y));
    const g3 = ctx.createRadialGradient(c0.x, c0.y, 0, c0.x, c0.y, rad);
    g3.addColorStop(0, "rgba(255,196,118," + (0.42 * nt).toFixed(3) + ")"); g3.addColorStop(0.55, "rgba(255,170,90," + (0.14 * nt).toFixed(3) + ")"); g3.addColorStop(1, "rgba(255,160,80,0)");
    path(ellipseOnDesk(SPOT[0], SPOT[2], 3.6, 3.6, 0.006)); ctx.fillStyle = g3; ctx.fill();
  }

  // objects
  const F: Face[] = [];
  const items: Item[] = [];
  // keyboard, mat, mouse (decor)
  // Draw the broad support surfaces behind the keys and vinyl at oblique angles.
  boxY(F, [0.4, 0.01, -0.15], 4.4, 0.02, 1.8, 0, 0.3, undefined, 0.5);
  boxY(F, [0, 0.1, -0.2], 3.2, 0.16, 1.0, 0, 0.95);
  decal(F, [-1.55, 0.183, -0.66], [1.55, 0.183, -0.66], [-1.55, 0.183, 0.26], 320, 95, (c: CanvasRenderingContext2D) => {
    c.fillStyle = "rgba(255,255,255,0.75)"; c.strokeStyle = "rgba(30,30,28,0.35)"; c.lineWidth = 1;
    for (let row = 0; row < 4; row++) for (let k = 0; k < 13; k++) { rr(c, 6 + k * 23.6 + (row % 2) * 4, 6 + row * 20, 19, 16, 3); c.fill(); c.stroke(); }
    rr(c, 80, 6 + 4 * 20 - 2, 150, 10, 3); c.fill(); c.stroke();
  });
  boxY(F, [2.15, 0.08, -0.15], 0.45, 0.14, 0.7, -0.1, 0.95);

  // monitor
  { const dy = L("monitor"); const M = POS.monitor;
    boxY(F, [M[0], 0.06 + dy, M[2]], 1.5, 0.1, 0.9, 0, 0.22, "monitor");
    beam(F, [M[0], 0.1 + dy, M[2] - 0.15], [M[0], 1.45 + dy, M[2] - 0.22], 0.22, 0.22, "monitor");
    boxY(F, [M[0], 2.45 + dy, M[2] - 0.1], 4.5, 2.65, 0.16, 0, 0.16, "monitor");
    const zf = M[2] - 0.1 + 0.085; const blink = Math.floor(s.time * 2) % 2 === 0;
    decal(F, [-2.08, 3.62 + dy, zf], [2.08, 3.62 + dy, zf], [-2.08, 1.28 + dy, zf], 416, 234, (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#121213"; c.fillRect(0, 0, 416, 234);
      c.fillStyle = "#1f1f21"; c.fillRect(0, 0, 416, 22);
      [12, 24, 36].forEach((x: number) => { c.beginPath(); c.arc(x, 11, 3.2, 0, Math.PI * 2); c.fillStyle = "#56544f"; c.fill(); });
      c.fillStyle = "#8f8b84"; c.font = "11px " + mono; c.textAlign = "center"; c.fillText("paulrosario.com/desk", 208, 15); c.textAlign = "left";
      c.fillStyle = "#8f8b84"; c.font = "600 11px " + font; c.fillText("CURRENTLY BUILDING", 20, 50);
      c.fillStyle = "#F4F1EA"; c.font = "700 27px " + font; c.fillText("/desk prototype", 20, 83);
      c.fillStyle = "#b9b5ad"; c.font = "11px " + mono; c.fillText("paulrosario.com \u00b7 3D desk diorama", 20, 103);
      const rows: [string, string, string][] = [["/desk", "3D diorama prototype", "building"], ["/golf", "Augusta National \u00b7 18 holes", "live"], ["/photography", "fresh shots from Chicago", "live"]];
      rows.forEach((row: [string, string, string], i: number) => {
        const y = 134 + i * 22;
        c.beginPath(); c.arc(25, y - 4, 3.5, 0, Math.PI * 2);
        if (i === 0) { c.fillStyle = "#F4F1EA"; c.fill(); } else { c.strokeStyle = "#8f8b84"; c.lineWidth = 1.2; c.stroke(); }
        c.fillStyle = "#F4F1EA"; c.font = "600 13px " + mono; c.fillText(row[0], 38, y);
        c.fillStyle = "#9e9a92"; c.font = "12px " + font; c.fillText(row[1], 150, y);
        c.textAlign = "right"; c.fillStyle = i === 0 ? "#F4F1EA" : "#77746e"; c.font = "11px " + mono; c.fillText(row[2], 398, y); c.textAlign = "left";
      });
      c.fillStyle = "#2a2a2c"; c.fillRect(20, 200, 376, 1);
      c.fillStyle = "#8f8b84"; c.font = "11px " + mono; c.fillText("x \u00b7 instagram \u00b7 linkedin   @PaulRosario_", 20, 222);
      if (blink) { c.fillStyle = "#F4F1EA"; c.fillRect(326, 212, 7, 13); }
    }, "monitor", true);
  }

  // lamp
  { const dy = L("lamp"); const B = POS.lamp; const j1: V3 = [-4.7, 2.85 + dy, -2.0]; const J: V3 = [LAMP_J[0], LAMP_J[1] + dy, LAMP_J[2]]; const O: V3 = [LAMP_O[0], LAMP_O[1] + dy, LAMP_O[2]];
    cyl(F, [B[0], dy, B[2]], [B[0], 0.14 + dy, B[2]], 0.62, 0.6, seg, 0.2, "lamp");
    beam(F, [B[0], 0.14 + dy, B[2]], j1, 0.1, 0.22, "lamp");
    beam(F, [B[0] + 0.12, 0.14 + dy, B[2] + 0.05], [j1[0] + 0.12, j1[1] - 0.05, j1[2] + 0.05], 0.04, 0.6, "lamp");
    beam(F, j1, J, 0.1, 0.22, "lamp");
    cyl(F, add(j1, [-0.12, 0, 0]), add(j1, [0.12, 0, 0]), 0.13, 0.13, 10, 0.5, "lamp", { capA: true });
    cyl(F, add(J, scl(LAMP_DIR, -0.25)), O, 0.18, 0.56, seg, 0.18, "lamp", { capA: true, gCap: 0.95, emitB: 0.95 });
  }

  // photo frame
  { const dy = L("frame"); const Fp = POS.frame; const yaw = 0.45; const tilt = 0.2;
    const t = s.flipT; const phi = t < 0.5 ? t * Math.PI : (t - 1) * Math.PI; const idx = t < 0.5 ? s.flipFrom : s.photo;
    const ay0 = rotY([0, Math.cos(tilt), -Math.sin(tilt)], yaw);
    let ax = rotY([1, 0, 0], yaw); let az = rotY([0, Math.sin(tilt), Math.cos(tilt)], yaw);
    ax = rotAxis(ax, ay0, phi); az = rotAxis(az, ay0, phi);
    const c = add([Fp[0], 0.9 + dy, Fp[2]], [0, 0, 0]);
    box(F, c, scl(ax, 1.0), scl(ay0, 0.78), scl(az, 0.06), 0.12, "frame");
    const front = add(c, scl(az, 0.065));
    const tl = add(add(front, scl(ax, -0.86)), scl(ay0, 0.66)); const tr = add(add(front, scl(ax, 0.86)), scl(ay0, 0.66)); const bl = add(add(front, scl(ax, -0.86)), scl(ay0, -0.66));
    const img = imgs[idx] || null; const label = idx + 1;
    decal(F, tl, tr, bl, 300, 230, (cc: CanvasRenderingContext2D) => {
      cc.fillStyle = "#F5F3EE"; cc.fillRect(0, 0, 300, 230);
      if (img && img.complete && img.naturalWidth > 0) { const iw = img.naturalWidth, ih = img.naturalHeight; const tr = 4 / 3; let sx = 0, sy = 0, sw = iw, sh = ih; if (iw / ih > tr) { sw = ih * tr; sx = (iw - sw) / 2; } else { sh = iw / tr; sy = (ih - sh) * 0.45; } cc.drawImage(img, sx, sy, sw, sh, 30, 20, 240, 180); } else { cc.fillStyle = "#d8d4cb"; cc.fillRect(30, 20, 240, 180); }
      cc.strokeStyle = "rgba(0,0,0,0.25)"; cc.lineWidth = 1; cc.strokeRect(30.5, 20.5, 239, 179);
      cc.fillStyle = "#7a776f"; cc.font = "9px " + mono; cc.textAlign = "center"; cc.fillText("PAULROSARIO.COM/PHOTOGRAPHY \u00b7 " + label + "/" + imgs.length, 150, 219); cc.textAlign = "left";
    }, "frame");
    const back = add(add(c, scl(az, -0.06)), scl(ay0, 0.1));
    beam(F, back, [Fp[0] - Math.sin(yaw) * 0.55, dy, Fp[2] - Math.cos(yaw) * 0.55], 0.08, 0.14, "frame");
  }

  // camera
  { const dy = L("camera"); const C = POS.camera; const yaw = 0.35; const at = (v: V3): V3 => add([C[0], dy, C[2]], rotY(v, yaw));
    boxY(F, at([0, 0.27, 0]), 1.45, 0.52, 0.55, yaw, 0.15, "camera");
    boxY(F, at([0, 0.66, 0]), 1.45, 0.26, 0.55, yaw, 0.82, "camera");
    boxY(F, at([-0.1, 0.9, 0]), 0.52, 0.22, 0.42, yaw, 0.82, "camera");
    cyl(F, at([0, 0.42, 0.27]), at([0, 0.42, 0.62]), 0.33, 0.33, seg, 0.12, "camera", { gCap: 0.08 });
    cyl(F, at([0, 0.42, 0.62]), at([0, 0.42, 0.8]), 0.29, 0.27, seg, 0.2, "camera", { gCap: 0.05 });
    cyl(F, at([0.45, 0.79, 0]), at([0.45, 0.92, 0]), 0.15, 0.15, 12, 0.6, "camera");
    cyl(F, at([-0.5, 0.79, 0.05]), at([-0.5, 0.86, 0.05]), 0.08, 0.08, 10, 0.95, "camera");
    boxY(F, at([0.5, 0.62, 0.285]), 0.26, 0.16, 0.02, yaw, 0.35, "camera");
  }

  // coffee mug + steam
  { const dy = L("coffee"); const C = POS.coffee;
    cyl(F, [C[0], dy, C[2]], [C[0], 0.95 + dy, C[2]], 0.42, 0.44, seg, 0.96, "coffee", { gCap: 0.2 });
    const h: V3[] = [[C[0] + 0.42, 0.78 + dy, C[2]], [C[0] + 0.72, 0.72 + dy, C[2]], [C[0] + 0.72, 0.28 + dy, C[2]], [C[0] + 0.42, 0.22 + dy, C[2]]];
    for (let i = 0; i < 3; i++) beam(F, h[i], h[i + 1], 0.1, 0.96, "coffee");
    const top: V3 = [C[0], 1.0 + dy, C[2]]; const pz = P(top).z - 0.6;
    const col: V3 = mix3([70, 68, 64], [245, 232, 210], nt);
    s.wisps.forEach((w: Wisp) => {
      const life = w.age / w.life; const alpha = Math.sin(Math.PI * life) * (nt > 0.5 ? 0.45 : 0.4);
      const pts: { x: number; y: number; z: number }[] = [];
      for (let k = 0; k <= 12; k++) {
        const q = k / 12; const hgt = q * 1.0 + w.age * 0.55; const amp = w.amp * (0.4 + q * 1.4 + w.age * 0.25);
        const ph = w.seed + hgt * 4.2 - s.time * 1.3;
        pts.push(P(add(top, [Math.sin(ph) * amp, hgt, Math.cos(ph * 0.7) * amp * 0.6])));
      }
      items.push({ z: pz, fn: () => {
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
        ctx.strokeStyle = rgb(col, alpha); ctx.lineWidth = Math.max(1, (0.07 * focal) / pts[0].z); ctx.lineCap = "round"; ctx.stroke();
      } });
    });
  }

  // golf mug + ball
  { const dy = L("golf"); const G = POS.golf;
    cyl(F, [G[0], dy, G[2]], [G[0], 0.95 + dy, G[2]], 0.42, 0.44, seg, 0.16, "golf", { gCap: 0.06 });
    const h: V3[] = [[G[0] - 0.42, 0.78 + dy, G[2] - 0.1], [G[0] - 0.7, 0.72 + dy, G[2] - 0.18], [G[0] - 0.7, 0.28 + dy, G[2] - 0.18], [G[0] - 0.42, 0.22 + dy, G[2] - 0.1]];
    for (let i = 0; i < 3; i++) beam(F, h[i], h[i + 1], 0.1, 0.16, "golf");
    const flagA = P([G[0] + 0.05, 0.62 + dy, G[2] + 0.44]);
    items.push({ z: P([G[0], 0.5, G[2] + 0.44]).z - 0.05, fn: () => {
      const sc = focal / flagA.z;
      if (sc * 0.4 < 4) return;
      ctx.strokeStyle = "rgba(245,242,235,0.85)"; ctx.lineWidth = Math.max(1, sc * 0.02);
      ctx.beginPath(); ctx.moveTo(flagA.x, flagA.y + sc * 0.2); ctx.lineTo(flagA.x, flagA.y - sc * 0.18); ctx.stroke();
      ctx.fillStyle = "rgba(245,242,235,0.85)"; ctx.beginPath(); ctx.moveTo(flagA.x, flagA.y - sc * 0.18); ctx.lineTo(flagA.x + sc * 0.16, flagA.y - sc * 0.12); ctx.lineTo(flagA.x, flagA.y - sc * 0.06); ctx.closePath(); ctx.fill();
    } });
    const b = s.ball;
    const hidden = b.mode === "cup" || (b.mode === "drop" && b.p[1] < 0.95);
    if (!hidden) {
      const bdy = L("ball"); const bc = P([b.p[0], b.p[1] + bdy, b.p[2]]); const R = (BALL_R * focal) / bc.z;
      items.push({ z: bc.z - 0.1, hit: { id: "ball", cx: bc.x, cy: bc.y, r: Math.max(R, 9) }, fn: () => {
        const gb = ctx.createRadialGradient(bc.x - R * 0.35, bc.y - R * 0.4, R * 0.1, bc.x, bc.y, R);
        gb.addColorStop(0, rgb(mix3([255, 255, 255], [255, 236, 205], nt * 0.5))); gb.addColorStop(1, rgb(mix3([200, 196, 188], [70, 62, 52], nt)));
        ctx.beginPath(); ctx.arc(bc.x, bc.y, R, 0, Math.PI * 2); ctx.fillStyle = gb; ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,0.13)";
        [[-0.4, -0.2], [0.1, -0.45], [0.45, -0.05], [-0.15, 0.25], [0.3, 0.4], [-0.5, 0.3], [0.0, 0.0]].forEach((q: number[]) => { ctx.beginPath(); ctx.arc(bc.x + q[0] * R, bc.y + q[1] * R, Math.max(0.6, R * 0.09), 0, Math.PI * 2); ctx.fill(); });
        ctx.strokeStyle = edge; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(bc.x, bc.y, R, 0, Math.PI * 2); ctx.stroke();
      } });
    }
  }

  // sticky notes
  { const dy = L("sticky"); const S0 = POS.sticky;
    boxY(F, [S0[0], 0.025 + dy, S0[2]], 1.3, 0.05, 1.3, -0.2, 0.9, "sticky");
    boxY(F, [S0[0] + 0.05, 0.075 + dy, S0[2] - 0.03], 1.3, 0.05, 1.3, 0.06, 0.93, "sticky");
    const t = s.noteT; const showIdx = t < 0.5 ? s.prevNote : s.note;
    const lift2 = Math.sin(Math.PI * t) * 0.5; const yaw = -0.12 + Math.sin(Math.PI * t) * 0.5;
    const ctr: V3 = [S0[0] + Math.sin(Math.PI * t) * 0.4, 0.125 + dy + lift2, S0[2]];
    boxY(F, ctr, 1.3, 0.05, 1.3, yaw, 0.97, "sticky");
    const y = ctr[1] + 0.028; const at = (v: V3): V3 => add([ctr[0], y, ctr[2]], rotY(v, yaw));
    const secret = showIdx >= NOTES.length; const text = secret ? SECRET_NOTE : NOTES[showIdx];
    decal(F, at([-0.63, 0, -0.63]), at([0.63, 0, -0.63]), at([-0.63, 0, 0.63]), 130, 130, (c: CanvasRenderingContext2D) => {
      c.fillStyle = secret ? "#1d1d1c" : "#FAF5E2"; c.fillRect(0, 0, 130, 130);
      c.fillStyle = secret ? "#bdb9b1" : "#8c877a"; c.font = "600 8px " + font;
      c.fillText(secret ? "SECRET NOTE" : "NOTE " + (showIdx + 1) + "/" + NOTES.length, 10, 16);
      c.fillStyle = secret ? "#F4F1EA" : "#262522"; c.font = "500 12.5px " + font;
      wrapText(c, text, 10, 36, 110, 16);
    }, "sticky");
  }

  // turntable + speaker
  { const dy = L("turntable"); const T = POS.turntable; const yaw = -0.25; const at = (v: V3): V3 => add([T[0], dy, T[2]], rotY(v, yaw));
    boxY(F, at([0, 0.15, 0]), 2.6, 0.3, 2.0, yaw, 0.9, "turntable", 0.32);
    const pc = at([-0.3, 0.3, 0]);
    cyl(F, pc, add(pc, [0, 0.08, 0]), 0.88, 0.88, seg + 6, 0.3, "turntable");
    const ty = pc[1] + 0.085; const ra = s.recA;
    const tp = (v: V3): V3 => add([pc[0], ty, pc[2]], rotY(v, yaw));
    decal(F, tp([-0.86, 0, -0.86]), tp([0.86, 0, -0.86]), tp([-0.86, 0, 0.86]), 200, 200, (c: CanvasRenderingContext2D) => {
      c.beginPath(); c.arc(100, 100, 99, 0, Math.PI * 2); c.fillStyle = "#0f0f10"; c.fill();
      c.strokeStyle = "rgba(255,255,255,0.06)"; c.lineWidth = 1;
      for (let rad = 36; rad < 97; rad += 4) { c.beginPath(); c.arc(100, 100, rad, 0, Math.PI * 2); c.stroke(); }
      c.strokeStyle = "rgba(255,255,255,0.14)"; c.lineWidth = 6; c.beginPath(); c.arc(100, 100, 70, -2.4, -1.9); c.stroke(); c.beginPath(); c.arc(100, 100, 70, 0.75, 1.2); c.stroke();
      c.save(); c.translate(100, 100); c.rotate(ra);
      c.beginPath(); c.arc(0, 0, 30, 0, Math.PI * 2); c.fillStyle = "#F1EEE7"; c.fill();
      c.fillStyle = "#1d1d1c"; c.font = "700 15px " + font; c.textAlign = "center"; c.fillText("PR", 0, -4);
      c.font = "6px " + mono; c.fillText("DESK LOOP \u00b7 33\u2153", 0, 12);
      c.fillRect(-1, -28, 2, 8); c.textAlign = "left";
      c.restore();
      c.beginPath(); c.arc(100, 100, 2.5, 0, Math.PI * 2); c.fillStyle = "#888"; c.fill();
    }, "turntable");
    const pv = at([0.95, 0.3, -0.62]); const pt = add(pv, [0, 0.32, 0]);
    cyl(F, pv, pt, 0.11, 0.09, 10, 0.75, "turntable");
    const dRest = rotY([0, 0, 1], yaw); const dPlay = rotY(norm([-0.62, 0, 1]), yaw);
    const ad = norm([lerp(dRest[0], dPlay[0], s.arm), 0, lerp(dRest[2], dPlay[2], s.arm)]);
    const end = add(add(pt, scl(ad, 1.15)), [0, -0.12 - 0.04 * s.arm, 0]);
    beam(F, pt, end, 0.05, 0.85, "turntable");
    boxY(F, add(end, [0, -0.02, 0]), 0.14, 0.06, 0.22, yaw, 0.2, "turntable");
    boxY(F, at([-1.05, 0.31, 0.78]), 0.22, 0.04, 0.12, yaw, 0.25, "turntable");
    boxY(F, at([-0.75, 0.31, 0.78]), 0.22, 0.04, 0.12, yaw, 0.25, "turntable");
    const sc = at([1.85, 0.62, 0.25]);
    boxY(F, sc, 0.78, 1.24, 0.78, yaw, 0.2, "turntable");
    const sf = (v: V3): V3 => add(sc, rotY(v, yaw)); const pulse = s.playing ? Math.max(0, Math.sin(s.time * Math.PI * 2 / 1.3)) : 0;
    decal(F, sf([-0.37, 0.6, 0.395]), sf([0.37, 0.6, 0.395]), sf([-0.37, -0.6, 0.395]), 80, 130, (c: CanvasRenderingContext2D) => {
      c.fillStyle = "#1c1c1d"; c.fillRect(0, 0, 80, 130);
      ([[40, 36, 18], [40, 90, 27]] as number[][]).forEach((q: number[]) => {
        c.beginPath(); c.arc(q[0], q[1], q[2] + pulse * 1.5, 0, Math.PI * 2); c.fillStyle = "#2b2b2d"; c.fill(); c.strokeStyle = "#5c5a56"; c.lineWidth = 1.5; c.stroke();
        c.beginPath(); c.arc(q[0], q[1], q[2] * 0.32, 0, Math.PI * 2); c.fillStyle = "#4a4946"; c.fill();
      });
    }, "turntable");
  }

  // globe
  { const dy = L("globe"); const Gl = POS.globe;
    cyl(F, [Gl[0], dy, Gl[2]], [Gl[0], 0.09 + dy, Gl[2]], 0.36, 0.33, seg, 0.18, "globe");
    beam(F, [Gl[0], 0.09 + dy, Gl[2]], [Gl[0], 0.72 + dy, Gl[2]], 0.07, 0.2, "globe");
    const gc = P([Gl[0], 1.22 + dy, Gl[2]]); const R = (0.5 * focal) / gc.z; const a = s.globeA;
    items.push({ z: gc.z - 0.2, hit: { id: "globe", cx: gc.x, cy: gc.y, r: R }, fn: () => {
      ctx.save();
      ctx.beginPath(); ctx.arc(gc.x, gc.y, R, 0, Math.PI * 2);
      const gg = ctx.createRadialGradient(gc.x - R * 0.35, gc.y - R * 0.4, R * 0.1, gc.x, gc.y, R);
      gg.addColorStop(0, rgb(mix3([250, 248, 243], [150, 128, 100], nt))); gg.addColorStop(1, rgb(mix3([196, 192, 184], [40, 38, 38], nt)));
      ctx.fillStyle = gg; ctx.fill(); ctx.clip();
      const land = rgb(mix3([52, 51, 48], [20, 19, 18], nt), 0.75);
      ([[0.0, 0.5, 0.32], [0.6, -0.1, 0.42], [1.9, 0.3, 0.38], [2.6, -0.45, 0.28], [3.7, 0.2, 0.46], [4.6, -0.3, 0.3], [5.4, 0.55, 0.25]] as number[][]).forEach((q: number[]) => {
        const lon = q[0] + a; const front = Math.cos(lon); if (front <= 0) return;
        const px = gc.x + R * Math.sin(lon) * Math.cos(q[1]); const py = gc.y - R * Math.sin(q[1]);
        ctx.beginPath(); ctx.ellipse(px, py, Math.max(0.5, q[2] * R * front), q[2] * R * 0.75, 0, 0, Math.PI * 2); ctx.fillStyle = land; ctx.fill();
      });
      ctx.strokeStyle = rgb(mix3(INK, [255, 236, 205], nt), 0.22); ctx.lineWidth = 0.8;
      for (let k = 0; k < 6; k++) { const lon = (k * Math.PI) / 6 + a; ctx.beginPath(); ctx.ellipse(gc.x, gc.y, Math.max(0.1, R * Math.abs(Math.sin(lon))), R, 0, 0, Math.PI * 2); ctx.stroke(); }
      ctx.beginPath(); ctx.ellipse(gc.x, gc.y, R, R * 0.14, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = edge; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(gc.x, gc.y, R, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgb(mix3([60, 60, 58], [150, 140, 125], nt)); ctx.lineWidth = Math.max(1, R * 0.06);
      ctx.beginPath(); ctx.arc(gc.x, gc.y, R * 1.12, Math.PI * 0.55, Math.PI * 1.45); ctx.stroke();
    } });
  }

  F.forEach((fc: Face) => { const it = toItem(fc); if (it) items.push(it); });
  items.sort((a: Item, b: Item) => b.z - a.z);
  const hits: Hit[] = [];
  items.forEach((it: Item) => { it.fn(); if (it.hit) hits.push(it.hit); });
  s.hits = hits;

  // lamp beam
  if (nt > 0.01) {
    const o = P([LAMP_O[0], LAMP_O[1] + L("lamp"), LAMP_O[2]]);
    const ring = ellipseOnDesk(SPOT[0], SPOT[2], 2.2, 2.2, 0.01);
    let lo = ring[0], hi = ring[0];
    ring.forEach((p: { x: number; y: number; z: number }) => { if (p.x < lo.x) lo = p; if (p.x > hi.x) hi = p; });
    const sp = P(SPOT);
    const gb = ctx.createLinearGradient(o.x, o.y, sp.x, sp.y);
    gb.addColorStop(0, "rgba(255,214,150," + (0.2 * nt).toFixed(3) + ")"); gb.addColorStop(1, "rgba(255,190,120,0)");
    ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(lo.x, lo.y); ctx.lineTo(hi.x, hi.y); ctx.closePath(); ctx.fillStyle = gb; ctx.fill();
    if (!s.perf) {
      const gl = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, focal * 0.06);
      gl.addColorStop(0, "rgba(255,226,170," + (0.55 * nt).toFixed(3) + ")"); gl.addColorStop(1, "rgba(255,200,130,0)");
      ctx.fillStyle = gl; ctx.fillRect(o.x - focal * 0.06, o.y - focal * 0.06, focal * 0.12, focal * 0.12);
    }
  }
  if (s.flash > 0) { ctx.fillStyle = "rgba(255,255,255," + (s.flash * 0.65).toFixed(3) + ")"; ctx.fillRect(0, 0, W, H); }
}

function pointIn(h: Hit, x: number, y: number): boolean {
  if (h.r !== undefined && h.cx !== undefined && h.cy !== undefined) return Math.hypot(x - h.cx, y - h.cy) <= h.r;
  const xs = h.xs || [], ys = h.ys || []; let inside = false;
  for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
    if ((ys[i] > y) !== (ys[j] > y) && x < ((xs[j] - xs[i]) * (y - ys[i])) / (ys[j] - ys[i]) + xs[i]) inside = !inside;
  }
  return inside;
}
function pick(s: Sim, x: number, y: number): ObjId | null {
  for (let i = s.hits.length - 1; i >= 0; i--) if (pointIn(s.hits[i], x, y)) return s.hits[i].id;
  return null;
}

interface AudioState { ctx: AudioContext | null; master: GainNode | null; noise: AudioBufferSourceNode | null; timer: number | null; next: number; step: number }
const BAR = 2.6;
const CHORDS: number[][] = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]];
const BASS: number[] = [41, 40, 38, 36];
const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
function voice(ac: AudioContext, out: AudioNode, freq: number, t: number, dur: number, peak: number, type: OscillatorType, detune: number, attack: number): void {
  const o = ac.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
  const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack); g.gain.setTargetAtTime(0.0001, t + dur, dur > 1 ? 0.35 : 0.12);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 1.6);
}
function playBar(ac: AudioContext, out: AudioNode, step: number, t: number): void {
  const ch = CHORDS[step % 4];
  ch.forEach((m: number, i: number) => voice(ac, out, mtof(m), t, BAR - 0.25, 0.045, "triangle", (i % 2 ? 5 : -5), 0.35));
  voice(ac, out, mtof(BASS[step % 4]), t, BAR - 0.3, 0.09, "sine", 0, 0.08);
  [[0.25, ch[3] + 12], [0.5, ch[1] + 12], [0.625, ch[2] + 12], [0.875, ch[0] + 24]].forEach((q: number[]) => voice(ac, out, mtof(q[1]), t + BAR * q[0], 0.18, 0.035, "sine", 0, 0.01));
  [0, 0.5].forEach((q: number) => {
    const tt = t + BAR * q; const o = ac.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(110, tt); o.frequency.exponentialRampToValueAtTime(42, tt + 0.14);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(0.22, tt + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.3);
    o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.35);
  });
}


export const DEFAULT_PHOTOS: DeskPhoto[] = [
  { src: "/photography/undated/2026-11-19-unknown-location-006-960w.webp", thumbnail: "/photography/undated/2026-11-19-unknown-location-006-480w.webp", alt: "Chicago skyline viewed along a city street at dusk", label: "Chicago skyline at dusk", date: "Nov 19, 2026" },
  { src: "/photography/undated/archive-046-chicago-river-864w.webp", thumbnail: "/photography/undated/archive-046-chicago-river-480w.webp", alt: "View from a boat on the Chicago River toward a bridge and city buildings", label: "Chicago River by boat", date: "Archive" },
  { src: "/photography/undated/2026-11-21-rice-bowl-001-960w.webp", thumbnail: "/photography/undated/2026-11-21-rice-bowl-001-480w.webp", alt: "Rice and seasoned meat with orange sauce in a glass dish", label: "Rice bowl", date: "Nov 21, 2026" },
  { src: "/photography/undated/2026-11-21-hamburgers-roadside-001-960w.webp", thumbnail: "/photography/undated/2026-11-21-hamburgers-roadside-001-480w.webp", alt: "Hamburgers restaurant across a road beneath a cloudy sky", label: "Roadside hamburgers", date: "Nov 21, 2026" },
  { src: "/photography/undated/2026-12-19-unknown-location-001-960w.webp", thumbnail: "/photography/undated/2026-12-19-unknown-location-001-480w.webp", alt: "Man seated beside an outdoor ice skating rink at night", label: "Ice rink at night", date: "Dec 19, 2026" },
  { src: "/photography/undated/archive-039-golf-putt-960w.webp", thumbnail: "/photography/undated/archive-039-golf-putt-480w.webp", alt: "Golfer putting on a green beneath a clear blue sky", label: "Golf putt", date: "Archive" },
];

/** Self-contained paper / monochrome palette matching paulrosario.com's paper look. */
const THEME = {
  font: {
    family: "var(--font-roboto), Roboto, Arial, sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    body1: { fontSize: "16px", lineHeight: "24px", letterSpacing: "0" },
    subtext: { fontSize: "14px", lineHeight: "20px", letterSpacing: "0" },
    label: { fontSize: "12px", lineHeight: "16px", letterSpacing: "0" },
    caption: { fontSize: "11px", lineHeight: "16px", letterSpacing: "0" },
    heading2: { fontSize: "24px", lineHeight: "30px", letterSpacing: "-0.01em" },
  },
  weight: { regular: 400, medium: 500, semibold: 600 },
  radius: { sm: 4, md: 8, lg: 12, xl: 16, full: 9999 },
  motion: { hover: "150ms", easing: "ease" },
  bg: { base: "#f7f4ed", elevated: "#fbfaf6" },
  text: { primary: "#1c1c1b", secondary: "rgba(28,28,27,0.62)", tertiary: "rgba(28,28,27,0.42)", onPrimary: "#f7f4ed" },
  fill: { primary: "#1c1c1b", secondary: "rgba(28,28,27,0.08)" },
  border: { default: "rgba(28,28,27,0.15)", weak: "rgba(28,28,27,0.10)" },
} as const;

export interface DeskDioramaProps {
  /** Photos for the flipping desk frame. Defaults to recent shots from /photography. */
  photos?: DeskPhoto[];
  /** Show the object detail card below the desk (default true). */
  showDetailCard?: boolean;
  /** Called whenever the selected desk object changes (null when cleared). */
  onSelectObject?: (id: DeskObjectId | null) => void;
  className?: string;
  style?: CSSProperties;
}

export default function DeskDiorama({ photos, showDetailCard = true, onSelectObject, className, style }: DeskDioramaProps) {
  const theme = THEME;
  const PHOTOS: DeskPhoto[] = photos && photos.length ? photos : DEFAULT_PHOTOS;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const sim = useRef<Sim>(makeSim());
  const imgs = useRef<(HTMLImageElement | null)[]>(PHOTOS.map(() => null));
  const audio = useRef<AudioState>({ ctx: null, master: null, noise: null, timer: null, next: 0, step: 0 });
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean; id: number } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [sel, setSel] = useState<ObjId | null>(null);
  const [night, setNight] = useState<boolean>(false);
  const [perf, setPerf] = useState<boolean>(false);
  const [playing, setPlaying] = useState<boolean>(false);
  const [photo, setPhoto] = useState<number>(0);
  const [note, setNote] = useState<number>(0);
  const [auto, setAuto] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [found, setFound] = useState<string[]>([]);

  const say = (msg: string): void => {
    setToast(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  };
  const discover = (name: string): void => { setFound((prev: string[]) => (prev.indexOf(name) >= 0 ? prev : prev.concat([name]))); };
  const flipTo = (i: number): void => {
    const s = sim.current; const n = (i + PHOTOS.length) % PHOTOS.length;
    s.flipFrom = s.photo; s.photo = n; s.flipT = 0; s.autoT = 0; setPhoto(n);
  };
  const nextNote = (): void => {
    const s = sim.current; const n = (s.note + 1) % (NOTES.length + 1);
    s.prevNote = s.note; s.note = n; s.noteT = 0; setNote(n);
    if (n === NOTES.length) { say("You flipped to the back of the stack."); discover("Secret sticky note"); }
  };
  const getAC = (): AudioContext | null => {
    if (audio.current.ctx) return audio.current.ctx;
    const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const C = w.AudioContext || w.webkitAudioContext; if (!C) return null;
    try { const ac = new C(); audio.current.ctx = ac; return ac; } catch { return null; }
  };
  const stopMusic = (): void => {
    const A = audio.current; const ac = A.ctx;
    if (A.timer !== null) { window.clearInterval(A.timer); A.timer = null; }
    const m = A.master, n = A.noise; A.master = null; A.noise = null;
    if (ac && m) m.gain.setTargetAtTime(0.0001, ac.currentTime, 0.2);
    window.setTimeout(() => { try { if (n) n.stop(); if (m) m.disconnect(); } catch { /* already stopped */ } }, 1200);
  };
  const startMusic = (): boolean => {
    const ac = getAC(); if (!ac) { say("Audio is not available in this browser."); return false; }
    void ac.resume();
    const A = audio.current;
    const master = ac.createGain(); master.gain.value = 0.0001;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1700;
    master.connect(lp); lp.connect(ac.destination);
    master.gain.setTargetAtTime(0.5, ac.currentTime, 0.5);
    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.05 + (Math.random() < 0.0005 ? (Math.random() * 2 - 1) * 0.9 : 0);
    const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1400;
    const ng = ac.createGain(); ng.gain.value = 0.06; src.connect(hp); hp.connect(ng); ng.connect(master); src.start();
    A.master = master; A.noise = src; A.next = ac.currentTime + 0.12; A.step = 0;
    const tick = (): void => { while (A.master && A.next < ac.currentTime + 0.9) { playBar(ac, master, A.step, A.next); A.next += BAR; A.step += 1; } };
    tick(); A.timer = window.setInterval(tick, 250);
    return true;
  };
  const setMusic = (on: boolean): void => {
    const s = sim.current;
    if (on) { if (startMusic()) { s.playing = true; setPlaying(true); } }
    else { stopMusic(); s.playing = false; setPlaying(false); }
  };
  const shutter = (): void => {
    const ac = getAC(); if (!ac) return; void ac.resume();
    const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.07), ac.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const src = ac.createBufferSource(); src.buffer = buf; const bp = ac.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 2600;
    const g = ac.createGain(); g.gain.value = 0.35; src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start();
  };
  const setNightMode = (on: boolean): void => { sim.current.nightOn = on; setNight(on); };
  const setPerfMode = (on: boolean): void => { sim.current.perf = on; setPerf(on); };
  const setAutoFlip = (on: boolean): void => { sim.current.auto = on; sim.current.autoT = 0; setAuto(on); };
  const bounce = (): void => {
    const b = sim.current.ball; if (b.mode === "hole" || b.mode === "drop" || b.mode === "cup") return;
    b.mode = "air"; b.v = [(Math.random() - 0.5) * 1.4, 4.4 + Math.random() * 1.2, (Math.random() - 0.5) * 1.2];
  };
  const holeInOne = (): void => {
    const b = sim.current.ball; if (b.mode !== "rest" && b.mode !== "air") return;
    const G = POS.golf; const T = 0.9;
    b.from = [b.p[0], b.p[1], b.p[2]];
    b.hv = [(G[0] - b.from[0]) / T, (1.2 - b.from[1] + 4.9 * T * T) / T, (G[2] - b.from[2]) / T];
    b.mode = "hole"; b.t = 0;
  };
  const focusOn = (id: ObjId): void => {
    const s = sim.current; const p = id === "ball" ? POS.golf : POS[id];
    const yOff = id === "monitor" ? 2.0 : id === "lamp" ? 1.8 : id === "frame" ? 0.9 : id === "globe" ? 0.9 : 0.6;
    s.gTgt = [p[0] * 0.85, yOff, p[2] * 0.85]; s.gDist = id === "monitor" || id === "lamp" || id === "turntable" ? 11 : 9;
  };
  const act = (id: ObjId): void => {
    const s = sim.current;
    focusOn(id);
    setSel(id === "ball" ? "golf" : id);
    if (id === "camera") { s.flash = 1; shutter(); }
    else if (id === "golf") bounce();
    else if (id === "ball") { s.ballTaps += 1; if (s.ballTaps % 3 === 0) holeInOne(); else bounce(); }
    else if (id === "lamp") setNightMode(!s.nightOn);
    else if (id === "turntable") setMusic(!s.playing);
    else if (id === "sticky") nextNote();
    else if (id === "coffee") { for (let i = 0; i < (s.perf ? 3 : 6); i++) s.wisps.push({ age: Math.random() * 0.3, life: 2.6 + Math.random() * 1.2, seed: Math.random() * 10, amp: 0.22 + Math.random() * 0.16 }); }
    else if (id === "frame") flipTo(s.photo + 1);
    else if (id === "globe") { s.globeV += 16; say("Whee. Flick it again."); discover("Desk globe flick"); }
  };
  const resetView = (): void => { const s = sim.current; s.gYaw = HOME_YAW; s.gPitch = HOME_PITCH; s.gDist = HOME_DIST; s.gTgt = [HOME_TGT[0], HOME_TGT[1], HOME_TGT[2]]; setSel(null); };

  const onSelRef = useRef<typeof onSelectObject>(onSelectObject); onSelRef.current = onSelectObject;
  useEffect(() => { if (onSelRef.current) onSelRef.current(sel); }, [sel]);

  const actRef = useRef<(id: ObjId) => void>(act); actRef.current = act;
  const autoRef = useRef<() => void>(() => undefined); autoRef.current = () => flipTo(sim.current.photo + 1);
  const holeRef = useRef<() => void>(() => undefined); holeRef.current = () => { say("Hole-in-one! Straight into the mug."); discover("Hole-in-one"); };

  useEffect(() => {
    const s = sim.current;
    if (s.photo >= PHOTOS.length) { s.photo = 0; s.flipFrom = 0; s.flipT = 1; setPhoto(0); }

    // The canvas decal is just 300px across. The detail card keeps the full image.
    const list = imgs.current;
    list.length = PHOTOS.length;
    function load(index: number) {
      const item = PHOTOS[index];
      const src = item.thumbnail ?? item.src;
      if (list[index]?.getAttribute("src") === src) return;
      const image = new Image();
      image.decoding = "async";
      image.src = src;
      list[index] = image;
    }
    load(s.photo);
    if (auto && PHOTOS.length > 1) {
      // Prepare the next frame shortly before the automatic flip at 4.5 seconds.
      const timer = window.setTimeout(() => load((s.photo + 1) % PHOTOS.length), 3000);
      return () => window.clearTimeout(timer);
    }
  }, [photo, auto, PHOTOS]);

  useEffect(() => {
    const wrap = wrapRef.current, cv = canvasRef.current; if (!wrap || !cv) return;
    const ctx = cv.getContext("2d"); if (!ctx) return;
    sim.current.font = getComputedStyle(cv).fontFamily;
    sim.current.mono = THEME.font.mono;
    const size = (): void => {
      const s = sim.current; const w = cv.clientWidth; const h = cv.clientHeight;
      s.dpr = s.perf ? 1 : Math.min(2, window.devicePixelRatio || 1);
      s.W = w; s.H = h; cv.width = Math.round(w * s.dpr); cv.height = Math.round(h * s.dpr);
    };
    size();
    const ro = new ResizeObserver(() => size()); ro.observe(wrap);
    let raf = 0; let last = performance.now(); let lastPerf = sim.current.perf;
    let lastActive = last;
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      if (entry.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(loop); }
    });
    const loop = (now: number): void => {
      const s = sim.current;
      // Keep full refresh during interactions. Steam and the slowly rotating
      // globe only need 30 fps when the desk is otherwise stationary.
      if (s.dragging || s.playing || s.ball.mode !== "rest" || s.flipT < 1 || s.noteT < 1 ||
          Math.abs(s.globeV - 0.35) > 0.1 || Math.abs(s.gDist - s.dist) > 0.01 ||
          Math.abs(Number(s.nightOn) - s.night) > 0.01 || s.flash > 0 || s.hover) lastActive = now;
      if (now - lastActive > 1000 && now - last < 32) {
        raf = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (s.perf !== lastPerf) { lastPerf = s.perf; size(); }
      stepSim(s, dt, () => autoRef.current(), () => holeRef.current());
      renderScene(ctx, s, imgs.current);
      raf = requestAnimationFrame(loop);
    };
    visibility.observe(cv);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); visibility.disconnect(); };
  }, []);

  useEffect(() => () => {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    const A = audio.current; if (A.timer !== null) window.clearInterval(A.timer);
    if (A.ctx) { void A.ctx.close(); }
  }, []);

  const local = (e: RPointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect(); return [e.clientX - rect.left, e.clientY - rect.top];
  };
  const onDown = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const [x, y] = local(e); const s = sim.current;
    drag.current = { x, y, yaw: s.gYaw, pitch: s.gPitch, moved: false, id: e.pointerId };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const [x, y] = local(e); const s = sim.current; const d = drag.current; const tip = tipRef.current;
    if (d) {
      const dx = x - d.x, dy = y - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > 5) { d.moved = true; s.dragging = true; }
      if (d.moved) { s.gYaw = clamp(d.yaw - dx * 0.006, -1.25, 1.25); s.gPitch = clamp(d.pitch + dy * 0.004, 0.24, 1.15); if (tip) tip.style.opacity = "0"; return; }
    }
    const id = pick(s, x, y); s.hover = id;
    e.currentTarget.style.cursor = id ? "pointer" : d ? "grabbing" : "grab";
    if (tip) {
      if (id) { tip.textContent = NAMES[id]; tip.style.opacity = "1"; tip.style.transform = "translate(" + Math.round(x + 14) + "px," + Math.round(y - 30) + "px)"; }
      else tip.style.opacity = "0";
    }
  };
  const onUp = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const d = drag.current; drag.current = null; sim.current.dragging = false;
    if (!d || d.moved) return;
    const [x, y] = local(e); const id = pick(sim.current, x, y);
    if (id) actRef.current(id); else { setSel(null); const s = sim.current; s.gTgt = [HOME_TGT[0], HOME_TGT[1], HOME_TGT[2]]; s.gDist = HOME_DIST; }
  };
  const onLeave = (): void => { sim.current.hover = null; if (tipRef.current) tipRef.current.style.opacity = "0"; };

  // chrome styles
  const fs = (k: "subtext" | "body1" | "label" | "heading2" | "caption"): CSSProperties => ({ fontSize: theme.font[k].fontSize, lineHeight: theme.font[k].lineHeight, letterSpacing: theme.font[k].letterSpacing });
  const btn = (active: boolean): CSSProperties => ({
    ...fs("subtext"), fontFamily: "inherit", padding: "6px 12px", borderRadius: theme.radius.full, cursor: "pointer",
    border: "1px solid " + (active ? theme.fill.primary : theme.border.default),
    background: active ? theme.fill.primary : "transparent", color: active ? theme.text.onPrimary : theme.text.primary,
    transition: "background " + theme.motion.hover + " " + theme.motion.easing,
  });
  const linkS: CSSProperties = { color: theme.text.primary, textDecoration: "underline", textUnderlineOffset: "3px" };
  const muted: CSSProperties = { ...fs("subtext"), color: theme.text.secondary, margin: 0 };
  const a = (href: string, label: string): ReactNode => <a href={href} target="_blank" rel="noopener noreferrer" style={linkS}>{label}</a>;
  const row = (children: ReactNode): ReactNode => <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 12 }}>{children}</div>;

  const card = (): ReactNode => {
    if (!sel) return null;
    const ph = PHOTOS[photo] ?? PHOTOS[0];
    let body: ReactNode = null;
    if (sel === "camera") body = <>
      <p style={muted}>Where /photography starts: Chicago streets, the river, food, and plenty of cats. Click it again for another shutter.</p>
      {row(a(LINKS.photography, "Open /photography"))}
    </>;
    else if (sel === "golf") body = <>
      <p style={muted}>The /golf page: all 18 holes of Augusta National with USGS elevation, green contours, and wind. The ball bounces on every click, and it has one more trick if you keep tapping it.</p>
      {row(<>{a(LINKS.golf, "Play /golf")}<button type="button" style={btn(false)} onClick={() => act("ball")}>Tap the ball</button></>)}
    </>;
    else if (sel === "monitor") body = <>
      <p style={muted}>Currently building on paulrosario.com:</p>
      <div style={{ ...fs("subtext"), marginTop: 8, display: "grid", gap: 4 }}>
        <div><b>/desk</b> <span style={{ color: theme.text.secondary }}>3D diorama prototype (this one)</span></div>
        <div>{a(LINKS.golf, "/golf")} <span style={{ color: theme.text.secondary }}>Augusta National, 18 holes</span></div>
        <div>{a(LINKS.photography, "/photography")} <span style={{ color: theme.text.secondary }}>recent shots</span></div>
      </div>
      {row(<>{a(LINKS.x, "X")}{a(LINKS.ig, "Instagram")}{a(LINKS.li, "LinkedIn")}</>)}
    </>;
    else if (sel === "lamp") body = <>
      <p style={muted}>{night ? "Night mode: the lamp is on and the desk sits in a warm pool of light." : "Day mode: soft paper light. Click the lamp to switch on night mode."}</p>
      {row(<><button type="button" style={btn(!night)} onClick={() => setNightMode(false)}>Day</button><button type="button" style={btn(night)} onClick={() => setNightMode(true)}>Night</button></>)}
    </>;
    else if (sel === "turntable") body = <>
      <p style={muted}>{playing ? "Now playing: Desk loop, a soft Fmaj7, Em7, Dm7, Cmaj7 progression made live in your browser." : "Click the record or press play. The lo-fi loop is made live in your browser, with no audio files."}</p>
      {row(<button type="button" style={btn(playing)} onClick={() => setMusic(!playing)}>{playing ? "Stop the loop" : "Play the loop"}</button>)}
    </>;
    else if (sel === "sticky") body = <>
      <p style={{ ...fs("body1"), margin: 0, color: theme.text.primary }}>{note >= NOTES.length ? SECRET_NOTE : NOTES[note]}</p>
      <p style={{ ...muted, marginTop: 6 }}>{note >= NOTES.length ? "Secret note" : "Note " + (note + 1) + " of " + NOTES.length}</p>
      {row(<button type="button" style={btn(false)} onClick={nextNote}>Flip to the next note</button>)}
    </>;
    else if (sel === "coffee") body = <>
      <p style={muted}>A fresh pour for the build session. Click the mug again for another swirl of steam.</p>
      {row(<button type="button" style={btn(false)} onClick={() => act("coffee")}>Stir</button>)}
    </>;
    else if (sel === "frame") body = <>
      {/* Reuse the same image URL that the canvas has already loaded. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ph.src} alt={ph.alt} style={{ width: "100%", aspectRatio: "4 / 3", objectFit: "cover", borderRadius: theme.radius.md, display: "block", border: "1px solid " + theme.border.default }} />
      <p style={{ ...fs("subtext"), margin: "8px 0 0", color: theme.text.primary }}>{ph.label} <span style={{ color: theme.text.secondary }}>{"\u00b7 " + ph.date + " \u00b7 " + (photo + 1) + "/" + PHOTOS.length}</span></p>
      {row(<>
        <button type="button" style={btn(false)} onClick={() => flipTo(sim.current.photo - 1)}>Prev</button>
        <button type="button" style={btn(false)} onClick={() => flipTo(sim.current.photo + 1)}>Next</button>
        <button type="button" style={btn(auto)} onClick={() => setAutoFlip(!auto)}>{auto ? "Auto-flip on" : "Auto-flip off"}</button>
      </>)}
      {row(a(LINKS.photography, "See the full gallery"))}
    </>;
    else if (sel === "globe") body = <>
      <p style={muted}>A little desk globe. Flick it as many times as you like; it slows down on its own.</p>
      {row(<button type="button" style={btn(false)} onClick={() => act("globe")}>Flick it</button>)}
    </>;
    return (
      <div style={{ background: theme.bg.elevated, border: "1px solid " + theme.border.default, borderRadius: theme.radius.lg, padding: 16, color: theme.text.primary, boxShadow: "none" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
          <div style={{ ...fs("body1"), fontWeight: theme.weight.semibold }}>{sel === "golf" ? "Golf ball & mug" : NAMES[sel]}</div>
          <button type="button" style={{ ...btn(false), padding: "2px 10px" }} onClick={() => setSel(null)}>Close</button>
        </div>
        {body}
      </div>
    );
  };


  const [cardIn, setCardIn] = useState<boolean>(true);
  useEffect(() => {
    setCardIn(false);
    const id = requestAnimationFrame(() => setCardIn(true));
    return () => cancelAnimationFrame(id);
  }, [sel, photo, note]);

  const stripBtn = (active: boolean): CSSProperties => ({ ...btn(active), padding: "7px 11px", whiteSpace: "nowrap", background: active ? theme.fill.primary : "transparent", border: "1px solid " + (active ? theme.fill.primary : "transparent") });
  const slotStyle: CSSProperties = { opacity: cardIn ? 1 : 0, transform: cardIn ? "translateY(0)" : "translateY(6px)", transition: "opacity 220ms ease, transform 220ms ease", marginTop: 14 };

  return (
    <div className={className} style={{ color: theme.text.primary, fontFamily: theme.font.family, width: "100%", ...style }}>
      <div ref={wrapRef} style={{ containerType: "inline-size", position: "relative", width: "100%", borderRadius: theme.radius.xl, overflow: "hidden", border: "1px solid " + theme.border.default }}>
        <canvas ref={canvasRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerLeave={onLeave} onPointerCancel={() => { drag.current = null; sim.current.dragging = false; onLeave(); }}
          aria-label="Interactive 3D desk. Drag to look around and click objects." role="img"
          style={{ display: "block", width: "100%", height: "clamp(380px, 72cqw, 600px)", touchAction: "none", cursor: "grab" }} />
        <div ref={tipRef} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", opacity: 0, transition: "opacity 120ms", ...fs("label"), padding: "4px 8px", borderRadius: theme.radius.sm, background: theme.fill.primary, color: theme.text.onPrimary, whiteSpace: "nowrap" }} />
        {toast ? <div style={{ position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", ...fs("subtext"), padding: "6px 14px", borderRadius: theme.radius.full, background: theme.bg.elevated, border: "1px solid " + theme.border.default, color: theme.text.primary, pointerEvents: "none", textAlign: "center", width: "max-content", maxWidth: "94%" }}>{toast}</div> : null}
        <div style={{ position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)", width: "max-content", maxWidth: "calc(100% - 20px)", display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 2, padding: 3, borderRadius: 22, background: theme.bg.elevated, border: "1px solid " + theme.border.default }}>
          <div style={{ display: "flex", gap: 2 }}>
            <button type="button" style={stripBtn(!night)} onClick={() => setNightMode(false)}>Day</button>
            <button type="button" style={stripBtn(night)} onClick={() => setNightMode(true)}>Night</button>
            <button type="button" style={stripBtn(playing)} onClick={() => setMusic(!playing)}>{playing ? "Stop loop" : "Play loop"}</button>
          </div>
          <div style={{ display: "flex", gap: 2 }}>
            <button type="button" style={stripBtn(perf)} onClick={() => setPerfMode(!perf)}>Performance</button>
            <button type="button" style={stripBtn(false)} onClick={resetView}>Reset view</button>
          </div>
        </div>
      </div>
      {showDetailCard && sel ? <div style={slotStyle}>{card()}</div> : null}
      {showDetailCard && !sel ? (
        <div style={{ ...fs("label"), color: theme.text.secondary, marginTop: 10 }}>
          {"Click any object on the desk to explore. Easter eggs found: " + found.length + " of 3" + (found.length ? " \u00b7 " + found.join(", ") : "")}
        </div>
      ) : null}
    </div>
  );
}
