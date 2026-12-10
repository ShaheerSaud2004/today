"use client";

import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { clock, duration } from "@/lib/store";

/* ---------------------------------------------------------------
   Colour: the scene is painted from keyframes through the day and
   blended minute by minute, so 7:40 really looks like 7:40.
---------------------------------------------------------------- */

type Paint = { top: string; bottom: string; far: string; mid: string; paper: string; cloud: string; cloudA: number; stars: number };

const NIGHT: Paint = { top: "#0a0f2e", bottom: "#2b2a66", far: "#2a2c63", mid: "#1d1f4a", paper: "#12132e", cloud: "#3a3d7a", cloudA: 0.35, stars: 1 };
const DAWN: Paint = { top: "#7b8fd0", bottom: "#f9c3a8", far: "#d9aaa9", mid: "#bf8f98", paper: "#fbf3ea", cloud: "#ffe6da", cloudA: 0.85, stars: 0.15 };
const DAY: Paint = { top: "#4d98e3", bottom: "#d6ebf9", far: "#a9cdbb", mid: "#7db69b", paper: "#f6f3ea", cloud: "#ffffff", cloudA: 0.95, stars: 0 };
const GOLD: Paint = { top: "#e98a5a", bottom: "#ffdca4", far: "#d9a77f", mid: "#b98566", paper: "#fbf1e2", cloud: "#fff1dc", cloudA: 0.85, stars: 0 };
const DUSK: Paint = { top: "#232b6a", bottom: "#e0807a", far: "#7d5180", mid: "#4b3a6c", paper: "#191a38", cloud: "#c98aa0", cloudA: 0.5, stars: 0.6 };

const KEYS: [number, Paint][] = [
  [0, NIGHT],
  [300, NIGHT],
  [400, DAWN],
  [510, DAY],
  [960, DAY],
  [1050, GOLD],
  [1140, DUSK],
  [1230, NIGHT],
  [1440, NIGHT],
];

const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a: string, b: string, t: number) =>
  "#" +
  hex(a)
    .map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0"))
    .join("");

export function paintAt(min: number): Paint {
  const m = ((min % 1440) + 1440) % 1440;
  let i = 0;
  while (i < KEYS.length - 2 && KEYS[i + 1][0] <= m) i++;
  const [m1, a] = KEYS[i];
  const [m2, b] = KEYS[i + 1];
  const t = m2 === m1 ? 0 : (m - m1) / (m2 - m1);
  const e = t * t * (3 - 2 * t); // smoothstep
  return {
    top: mixHex(a.top, b.top, e),
    bottom: mixHex(a.bottom, b.bottom, e),
    far: mixHex(a.far, b.far, e),
    mid: mixHex(a.mid, b.mid, e),
    paper: mixHex(a.paper, b.paper, e),
    cloud: mixHex(a.cloud, b.cloud, e),
    cloudA: a.cloudA + (b.cloudA - a.cloudA) * e,
    stars: a.stars + (b.stars - a.stars) * e,
  };
}

const isDark = (p: Paint) => {
  const [r, g, b] = hex(p.paper);
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
};

/** Paints the page itself (paper colour, light or dark ink). */
export function usePagePaint(now: number) {
  useEffect(() => {
    const p = paintAt(now);
    const el = document.documentElement;
    el.style.setProperty("--paper", p.paper);
    el.dataset.sky = isDark(p) ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", p.top);
  }, [now]);
}

/* ---------------------------------------------------------------
   Geometry
---------------------------------------------------------------- */

const q = (n: number) => Math.round(n * 10) / 10;
// deterministic noise so server and client agree
const rnd = (i: number, n: number) => (((Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1) + 1) % 1;

function hills(w: number, base: number, amp: number, seed: number, h: number) {
  const n = Math.max(4, Math.round(w / 260));
  const step = w / n;
  const pts = Array.from({ length: n + 1 }, (_, i) => ({ x: i * step, y: base - amp * (0.35 + rnd(seed, i) * 0.65) }));
  let d = `M 0 ${h} L 0 ${q(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) / 2;
    d += ` C ${q(mx)} ${q(a.y)}, ${q(mx)} ${q(b.y)}, ${q(b.x)} ${q(b.y)}`;
  }
  return d + ` L ${w} ${h} Z`;
}

type Geo = { w: number; h: number; cx: number; cy: number; rx: number; ry: number };

function geo(w: number, h: number): Geo {
  const cy = h - 64;
  const narrow = w < 640;
  const rx = Math.min(w * (narrow ? 0.43 : 0.34), 560);
  const ry = narrow ? cy - 70 : Math.min(cy - 56, rx * 0.72);
  return { w, h, cx: w / 2, cy, rx, ry };
}

const at = (g: Geo, f: number, grow = 0) => {
  const a = Math.PI * (1 - f);
  return { x: q(g.cx + (g.rx + grow) * Math.cos(a)), y: q(g.cy - (g.ry + grow) * Math.sin(a)) };
};

function arc(g: Geo, f1: number, f2: number) {
  // sample the ellipse so framer can morph it smoothly when blocks move
  const N = 24;
  let d = "";
  for (let i = 0; i <= N; i++) {
    const p = at(g, f1 + ((f2 - f1) * i) / N);
    d += `${i ? " L" : "M"} ${p.x} ${p.y}`;
  }
  return d;
}

/* ---------------------------------------------------------------
   The scene
---------------------------------------------------------------- */

export type Seg = { key: string; title: string; start: number; end: number; color: string; done?: boolean; must?: boolean };

const CLOUDS = Array.from({ length: 7 }, (_, i) => ({
  y: 0.08 + rnd(i, 1) * 0.45,
  s: 0.55 + rnd(i, 2) * 0.8,
  dur: 110 + rnd(i, 3) * 120,
  delay: -rnd(i, 4) * 200,
  shape: i % 3,
}));
const STARS = Array.from({ length: 90 }, (_, i) => ({ x: rnd(i, 5), y: rnd(i, 6) * 0.7, r: q(0.5 + rnd(i, 7) * 1.1), d: q(rnd(i, 8) * 4) }));

function Cloud({ shape, color }: { shape: number; color: string }) {
  // three hand-placed puff arrangements
  const puffs = [
    [[0, 0, 22], [26, -14, 28], [58, -6, 24], [82, 4, 16]],
    [[0, 2, 16], [20, -10, 22], [46, -16, 26], [74, -4, 20], [94, 4, 14]],
    [[0, 0, 18], [24, -10, 20], [48, -2, 16]],
  ][shape];
  const last = puffs[puffs.length - 1];
  return (
    <g fill={color}>
      {puffs.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} />
      ))}
      <rect x={-12} y={-2} width={last[0] + last[2] + 12} height={20} rx={10} />
    </g>
  );
}

function Bird({ delay }: { delay: number }) {
  return (
    <motion.path
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      animate={{ d: ["M -9 0 Q -4.5 -6 0 0 Q 4.5 -6 9 0", "M -9 0 Q -4.5 3 0 0 Q 4.5 3 9 0", "M -9 0 Q -4.5 -6 0 0 Q 4.5 -6 9 0"] }}
      transition={{ duration: 0.7, repeat: Infinity, ease: "easeInOut", delay }}
    />
  );
}

export function Scene({
  now,
  start,
  end,
  segs = [],
  busy = false,
  height = 340,
  children,
}: {
  now: number;
  start: number;
  end: number;
  segs?: Seg[];
  busy?: boolean;
  height?: number;
  children?: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(1200);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = w < 640 ? Math.round(height * 0.95) : height;
  const g = geo(w, h);
  const p = paintAt(now);
  const night = now < 330 || now >= 1230;
  const span = Math.max(60, end - start);
  const f = (t: number) => Math.min(1, Math.max(0, (t - start) / span));

  /* the sun's position is a motion value: it springs to now, or sweeps while a plan is being built */
  const sunF = useMotionValue(f(now));
  useEffect(() => {
    const c = busy
      ? animate(sunF, [0, 1], { duration: 2.6, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.2 })
      : animate(sunF, f(now), { type: "spring", stiffness: 40, damping: 14 });
    return () => c.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy, now, start, end]);
  const sx = useTransform(sunF, (v) => at(g, v).x);
  const sy = useTransform(sunF, (v) => at(g, v).y);

  const hours = useMemo(() => {
    const out: number[] = [];
    for (let hr = Math.ceil(start / 60); hr * 60 <= end; hr++) out.push(hr);
    return out;
  }, [start, end]);
  const step = span > 9 * 60 ? 3 : span > 5 * 60 ? 2 : 1;
  const gap = 0.0025;
  const far = useMemo(() => hills(w, h - 92, 40, 11, h), [w, h]);
  const mid = useMemo(() => hills(w, h - 56, 34, 23, h), [w, h]);
  const near = useMemo(() => hills(w, h - 18, 26, 37, h), [w, h]);

  return (
    <div ref={ref} className="relative w-full select-none" style={{ height: h }}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 block" aria-hidden>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={p.top} />
            <stop offset="100%" stopColor={p.bottom} />
          </linearGradient>
          <radialGradient id="halo">
            <stop offset="0%" stopColor={night ? "#d9d4ff" : "#fff6c8"} stopOpacity={night ? 0.5 : 0.9} />
            <stop offset="100%" stopColor={night ? "#d9d4ff" : "#ffd27a"} stopOpacity="0" />
          </radialGradient>
          <mask id="moon-cut">
            <rect x="-30" y="-30" width="60" height="60" fill="white" />
            <circle cx="8" cy="-6" r="14" fill="black" />
          </mask>
        </defs>

        <rect width={w} height={h} fill="url(#sky)" />

        {/* stars and the occasional shooting star */}
        <g opacity={p.stars}>
          {STARS.map((s, i) => (
            <circle key={i} className="star" cx={q(s.x * w)} cy={q(s.y * h)} r={s.r} fill="#fff" style={{ animationDelay: `${s.d}s` }} />
          ))}
          {p.stars > 0.5 ? <line className="shooting" x1={w * 0.7} y1={30} x2={w * 0.7 + 70} y2={10} stroke="#fff" strokeWidth="1.6" strokeLinecap="round" /> : null}
        </g>

        {/* clouds drift at their own pace */}
        <g opacity={p.cloudA} style={{ ["--w" as string]: `${w + 260}px` }}>
          {CLOUDS.map((c, i) => (
            <g key={i} transform={`translate(0 ${q(c.y * (h - 120) + 30)})`}>
              <g className="drift" style={{ animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }}>
                <g transform={`scale(${q(c.s)})`}>
                  <Cloud shape={c.shape} color={p.cloud} />
                </g>
              </g>
            </g>
          ))}
        </g>

        {/* the path of your day */}
        <path d={arc(g, 0, 1)} fill="none" stroke={night ? "#fff" : "#1b1d3a"} strokeOpacity={0.28} strokeWidth="1.5" strokeDasharray="1 7" strokeLinecap="round" />
        {hours.map((hr, i) => {
          if (i % step) return null;
          const t = at(g, f(hr * 60), 26);
          return (
            <text key={hr} x={t.x} y={t.y + 4} textAnchor="middle" fontSize="12" fontWeight="600" fill={night ? "#fff" : "#1b1d3a"} fillOpacity="0.55">
              {hr % 12 || 12}
              {hr < 12 || hr === 24 ? "a" : "p"}
            </text>
          );
        })}
        {segs.map((s, i) => {
          const f1 = f(s.start) + gap;
          const f2 = f(s.end) - gap;
          if (f2 <= f1) return null;
          const m = at(g, (f1 + f2) / 2);
          return (
            <g key={s.key}>
              <motion.path
                fill="none"
                stroke={s.color}
                strokeWidth="9"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0, d: arc(g, f1, f2) }}
                animate={{ pathLength: 1, opacity: s.done ? 0.35 : 1, d: arc(g, f1, f2) }}
                transition={{ pathLength: { duration: 0.8, delay: 0.1 + i * 0.07, ease: [0.3, 0.7, 0.2, 1] }, opacity: { duration: 0.4 }, d: { type: "spring", stiffness: 90, damping: 18 } }}
              />
              {s.must ? (
                <motion.circle
                  r="4.5"
                  fill="#fff"
                  stroke={s.color}
                  strokeWidth="3"
                  initial={{ scale: 0, cx: m.x, cy: m.y }}
                  animate={{ scale: 1, cx: m.x, cy: m.y }}
                  transition={{ scale: { delay: 0.6 + i * 0.07, type: "spring", stiffness: 400, damping: 15 }, default: { type: "spring", stiffness: 90, damping: 18 } }}
                />
              ) : null}
            </g>
          );
        })}

        {/* sun or moon, behind the hills so it really rises and sets */}
        {night ? (
          <g transform={`translate(${q(w * (w < 640 ? 0.8 : 0.86))} ${q(h * 0.24)})`}>
            <motion.g animate={{ y: [0, -5, 0] }} transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}>
              <circle r="46" fill="url(#halo)" />
              <circle r="16" fill="#f3f0ff" mask="url(#moon-cut)" />
            </motion.g>
          </g>
        ) : null}
        <motion.g style={{ x: sx, y: sy }} animate={{ opacity: night ? 0 : 1 }}>
          <circle r={70} fill="url(#halo)" />
          {
            <>
              <g className="rays">
                {Array.from({ length: 10 }, (_, k) => {
                  const a = (k / 10) * Math.PI * 2;
                  return <line key={k} x1={q(Math.cos(a) * 25)} y1={q(Math.sin(a) * 25)} x2={q(Math.cos(a) * 33)} y2={q(Math.sin(a) * 33)} stroke="#ffb43d" strokeWidth="3" strokeLinecap="round" />;
                })}
              </g>
              <circle r="18" fill="#ffcf4d" />
              <circle r="18" fill="none" stroke="#ff9a3d" strokeWidth="3" />
            </>
          }
        </motion.g>

        {/* birds cross in daylight */}
        {!night && now > 420 && now < 1110 ? (
          <motion.g
            style={{ color: "#2b2d4a" }}
            initial={{ x: -80, y: h * 0.32 }}
            animate={{ x: w + 80, y: [h * 0.32, h * 0.26, h * 0.3] }}
            transition={{ duration: 26, repeat: Infinity, repeatDelay: 14, ease: "linear", delay: 3 }}
          >
            <g transform="scale(0.9)">
              <Bird delay={0} />
            </g>
            <g transform="translate(-22 10) scale(0.7)">
              <Bird delay={0.25} />
            </g>
            <g transform="translate(-40 -4) scale(0.6)">
              <Bird delay={0.45} />
            </g>
          </motion.g>
        ) : null}

        {/* the land; the nearest hill is the page itself */}
        <path d={far} fill={p.far} />
        <path d={mid} fill={p.mid} />
        <path d={near} fill={p.paper} />
      </svg>
      {children ? <div className="absolute inset-x-0 flex justify-center" style={{ top: g.cy - g.ry + Math.min(60, g.ry * 0.38) }}>{children}</div> : null}
    </div>
  );
}

/** The words that sit inside the arc of the day. */
export function ArcCenter({ start, end, now, total, done, next }: { start: number; end: number; now: number; total: number; done: number; next?: { title: string; start: number } }) {
  const before = now < start;
  const after = now >= end;
  const left = end - Math.max(now, start);
  return (
    <div className="pointer-events-none flex flex-col items-center px-4 text-center text-ink">
      <p className="text-[13px] font-semibold opacity-70">{before ? "Your day starts in" : after ? "That's a wrap for today" : "Left in your day"}</p>
      <p className="serif mt-0.5 text-[40px] leading-none sm:text-[58px]">{before ? duration(start - now) : after ? "Rest up" : duration(left)}</p>
      <p className="mt-2 max-w-[90vw] truncate text-[13px] font-medium opacity-75">
        {done} of {total} done
        {next && !after ? (
          <>
            {" "}
            · next: <b className="font-semibold">{next.title}</b> at {clock(next.start).t}
            {clock(next.start).ap}
          </>
        ) : null}
      </p>
    </div>
  );
}
