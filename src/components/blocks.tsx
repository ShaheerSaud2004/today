"use client";

import { type ComponentRenderProps } from "@openuidev/react-lang";
import { animate, AnimatePresence, motion, Reorder, useDragControls, useMotionValue } from "framer-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { safeIcon } from "@/lib/icons";
import { clock, duration, toMin, useStore, type Placed } from "@/lib/store";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P<T> = ComponentRenderProps<T> & { renderNode: (n: any) => React.ReactNode };

export const Icon = ({ name, className = "", style }: { name: string; className?: string; style?: React.CSSProperties }) => (
  <span aria-hidden className={`icon ${className}`} style={style}>
    {name}
  </span>
);

const cx = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");

export const KIND: Record<string, { color: string; soft: string; label: string; icon: string }> = {
  focus: { color: "#6d5efc", soft: "#efedff", label: "Focus", icon: "psychology" },
  meeting: { color: "#2f7ff6", soft: "#e8f1ff", label: "Meeting", icon: "groups" },
  errand: { color: "#e8930c", soft: "#fff3dd", label: "Errand", icon: "shopping_cart" },
  personal: { color: "#e0457b", soft: "#ffe9f0", label: "Personal", icon: "favorite" },
  exercise: { color: "#ef5a3c", soft: "#ffebe5", label: "Move", icon: "fitness_center" },
  meal: { color: "#b98545", soft: "#f8efe3", label: "Meal", icon: "restaurant" },
  break: { color: "#9b948a", soft: "#f1eee9", label: "Break", icon: "coffee" },
  admin: { color: "#5b6b82", soft: "#edf0f4", label: "Admin", icon: "mail" },
  travel: { color: "#109e8f", soft: "#e2f6f3", label: "Travel", icon: "directions_car" },
};
export const kindOf = (k: unknown) => KIND[typeof k === "string" ? k : ""] ?? KIND.admin;

function Check({ on, onClick, color = "#1c1a17", label }: { on: boolean; onClick: () => void; color?: string; label: string }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      aria-pressed={on}
      aria-label={label}
      className="check relative grid size-7 shrink-0 place-items-center rounded-full"
    >
      <motion.svg viewBox="0 0 28 28" className="absolute inset-0" whileTap={{ scale: 0.85 }} animate={on ? { scale: [1, 1.18, 1] } : { scale: 1 }} transition={{ duration: 0.35 }}>
        <circle cx="14" cy="14" r="12.5" fill="none" stroke="var(--line-strong)" strokeWidth="2" />
        <motion.circle cx="14" cy="14" r="12.5" fill={color} initial={false} animate={{ scale: on ? 1 : 0 }} style={{ transformOrigin: "14px 14px" }} transition={{ type: "spring", stiffness: 500, damping: 28 }} />
        <motion.path
          d="M8.5 14.5 L12.4 18.2 L19.5 10.2"
          fill="none"
          stroke="#fff"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: on ? 1 : 0, opacity: on ? 1 : 0 }}
          transition={{ pathLength: { duration: 0.28, delay: on ? 0.08 : 0, ease: "easeOut" }, opacity: { duration: 0.1 } }}
        />
      </motion.svg>
      {on ? <Burst color={color} /> : null}
    </button>
  );
}

/** A little ring of sparks when something gets ticked off. */
function Burst({ color }: { color: string }) {
  return (
    <span className="pointer-events-none absolute inset-0">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return (
          <motion.span
            key={i}
            className="absolute left-1/2 top-1/2 h-[3px] w-[7px] rounded-full"
            style={{ background: color, rotate: `${Math.round((a * 180) / Math.PI)}deg`, marginLeft: -3.5, marginTop: -1.5 }}
            initial={{ x: 0, y: 0, opacity: 1, scaleX: 1 }}
            animate={{ x: Math.round(Math.cos(a) * 22), y: Math.round(Math.sin(a) * 22), opacity: 0, scaleX: 0.3 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
          />
        );
      })}
    </span>
  );
}

/** Clock text whose digits roll when the time changes. */
function Clock({ min, className = "" }: { min: number; className?: string }) {
  const c = clock(min);
  return (
    <span className={cx("relative inline-flex overflow-hidden tabular-nums", className)}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={c.t + c.ap}
          initial={{ y: "-100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: "100%", opacity: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 26 }}
          className="inline-block"
        >
          {c.t}
          <span className="ml-0.5 text-[0.72em] font-medium opacity-70">{c.ap}</span>
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** A strike-through that draws itself across the text. */
function Strike({ on, children, color = "currentColor" }: { on: boolean; children: React.ReactNode; color?: string }) {
  return (
    <span className="relative">
      <span className={cx("transition-opacity duration-300", on && "opacity-50")}>{children}</span>
      <motion.span
        aria-hidden
        className="absolute left-0 right-0 top-[55%] h-[2px] origin-left rounded-full"
        style={{ background: color }}
        initial={false}
        animate={{ scaleX: on ? 1 : 0 }}
        transition={{ duration: 0.35, ease: [0.6, 0, 0.2, 1] }}
      />
    </span>
  );
}

/* ---------- root ---------- */

type DayProps = { headline?: string; summary?: string; musts?: unknown; timeline?: unknown; delegate?: unknown; parked?: unknown; changes?: unknown };

export function DayBlock({ props, renderNode }: P<DayProps>) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <header className="flex flex-col items-center pb-3 text-center lg:col-span-12">
        {props.headline ? (
          <motion.h1 key={props.headline} initial={{ opacity: 0, y: 12, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.6 }} className="serif max-w-4xl text-[44px] leading-[1.0] sm:text-[64px]">
            {props.headline}
          </motion.h1>
        ) : (
          <div className="shimmer h-16 w-2/3 rounded-2xl" />
        )}
        {props.summary ? (
          <motion.p key={props.summary} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mt-4 max-w-2xl text-[16px] leading-relaxed text-soft">
            {props.summary}
          </motion.p>
        ) : null}
      </header>
      {props.changes ? <div className="lg:col-span-12">{renderNode(props.changes)}</div> : null}
      <div className="flex flex-col gap-5 lg:col-span-5">
        {props.musts ? renderNode(props.musts) : <Skeleton h={260} />}
        {props.delegate ? renderNode(props.delegate) : null}
        {props.parked ? renderNode(props.parked) : null}
      </div>
      <div className="lg:col-span-7">{props.timeline ? renderNode(props.timeline) : <Skeleton h={520} />}</div>
    </div>
  );
}

function Skeleton({ h }: { h: number }) {
  return <div className="card shimmer" style={{ height: h }} />;
}

/* ---------- the three that matter ---------- */

type Must = { title?: string; why?: string; icon?: string };

export function MustsBlock({ props }: P<{ items?: Must[] }>) {
  const s = useStore();
  const items = (props.items ?? []).filter((m) => m?.title).slice(0, 3);
  const sig = items.map((m) => m.title!.trim()).join("|");
  useEffect(() => {
    s.setMusts(sig ? sig.split("|") : []);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
  const all = items.length === 3 && items.every((m) => s.done[m.title!.trim()]);
  return (
    <section className="card rise p-6">
      <div className="flex items-center justify-between">
        <span className="kicker">The three that matter</span>
        <span className="text-xs font-semibold text-muted">{items.filter((m) => s.done[m.title!.trim()]).length} of 3</span>
      </div>
      <ol className="mt-4 flex flex-col gap-2">
        {items.map((m, i) => {
          const t = m.title!.trim();
          const on = !!s.done[t];
          return (
            <motion.li
              key={t}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08, type: "spring", stiffness: 260, damping: 24 }}
              className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-[var(--tile)] p-3"
            >
              <motion.span animate={{ opacity: on ? 0.35 : 1 }} className="serif w-6 text-center text-[34px] leading-none text-accent">
                {i + 1}
              </motion.span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold leading-snug">
                  <Strike on={on}>{t}</Strike>
                </p>
                {m.why ? <p className="mt-0.5 text-[13px] leading-snug text-muted">{m.why}</p> : null}
              </div>
              <Check on={on} onClick={() => s.toggleDone(t)} color="#f2582a" label={`Mark ${t} done`} />
            </motion.li>
          );
        })}
      </ol>
      <AnimatePresence>
        {all ? (
          <motion.p
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 12 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            className="overflow-hidden rounded-2xl bg-accent px-4 py-3 font-semibold text-white"
          >
            Today is already a win. Anything else is a bonus.
          </motion.p>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

/* ---------- the timeline ---------- */

type Block = { title?: string; start?: string; minutes?: number; kind?: string; fixed?: boolean; note?: string; icon?: string };
type Item = Required<Pick<Block, "title">> & Block & { key: string };
type Row = Placed & { gap: number; note?: string; icon?: string };

function place(items: Item[], order: string[], packed: boolean, dayEnd: number, now: number, done: Record<string, boolean>): Row[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  const starts = items.map((i) => toMin(i.start)).filter((n) => !Number.isNaN(n));
  let cursor = starts.length ? Math.min(...starts) : 9 * 60;
  const rows: Row[] = [];
  for (const key of order) {
    const it = byKey.get(key);
    if (!it) continue;
    const mins = Math.min(600, Math.max(5, Number(it.minutes) || 30));
    const own = toMin(it.start);
    const fixed = !!it.fixed && !Number.isNaN(own);
    const prev = rows[rows.length - 1];
    let start: number;
    if (fixed) {
      start = own;
      if (prev && !prev.fixed && prev.end > start) prev.clash = it.title;
    } else {
      start = packed || Number.isNaN(own) ? cursor : Math.max(cursor, own);
      // after a drag, don't schedule unfinished work in the past
      if (packed && !done[it.title] && now > cursor && now < dayEnd) start = Math.ceil(now / 5) * 5;
    }
    const end = start + mins;
    rows.push({ key, title: it.title, kind: it.kind ?? "admin", note: it.note, icon: it.icon, fixed, start, end, gap: prev ? start - prev.end : 0, late: end > dayEnd });
    cursor = Math.max(cursor, end);
  }
  return rows;
}

export function TimelineBlock({ props }: P<{ blocks?: Block[] }>) {
  const s = useStore();
  const items: Item[] = useMemo(() => {
    const seen = new Map<string, number>();
    return (props.blocks ?? [])
      .filter((b): b is Block & { title: string } => typeof b?.title === "string" && !!b.title.trim())
      .map((b) => {
        const t = b.title.trim();
        const n = seen.get(t) ?? 0;
        seen.set(t, n + 1);
        return { ...b, title: t, key: n ? `${t} (${n + 1})` : t };
      });
  }, [props.blocks]);
  const keys = items.map((i) => i.key);
  const custom = !!s.order && s.order.length === keys.length && s.order.every((k) => keys.includes(k));
  const order = custom ? s.order! : keys;
  const rows = place(items, order, custom, s.end, s.now, s.done);

  const sig = JSON.stringify(rows.map((r) => [r.key, r.start, r.end, r.clash, r.late]));
  useEffect(() => {
    s.report(rows.map(({ key, title, kind, fixed, start, end, clash, late }) => ({ key, title, kind, fixed, start, end, clash, late })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);

  const done = rows.filter((r) => s.done[r.title]).length;
  const busy = rows.reduce((a, r) => a + (r.end - r.start), 0);
  const span = rows.length ? rows[rows.length - 1].end - rows[0].start : 0;
  const free = Math.max(0, span - busy);

  return (
    <section className="card rise p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="kicker">Hour by hour</span>
          {rows.length ? (
            <p className="mt-1 flex items-baseline gap-1.5 text-[22px] font-semibold tracking-tight">
              <Clock min={rows[0].start} /> <span className="text-muted">–</span> <Clock min={rows[rows.length - 1].end} />
            </p>
          ) : null}
        </div>
        <div className="flex gap-2 text-[12px] font-semibold">
          <span className="chip">{rows.length} blocks</span>
          {free >= 15 ? <span className="chip">{duration(free)} free</span> : null}
          <span className="chip !border-transparent !bg-ink !text-[var(--ink-inverse)]">
            {done}/{rows.length} done
          </span>
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
        <motion.div className="h-full rounded-full bg-ink" transition={{ type: "spring", stiffness: 120, damping: 20 }} animate={{ width: `${rows.length ? (done / rows.length) * 100 : 0}%` }} />
      </div>

      <Reorder.Group axis="y" values={order} onReorder={s.setOrder} as="ol" className="mt-5 flex select-none flex-col">
        <AnimatePresence initial={false}>
          {rows.map((r, i) => (
            <TimelineRow key={r.key} row={r} index={i} />
          ))}
        </AnimatePresence>
      </Reorder.Group>
      {rows.length > 1 ? (
        <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted">
          <Icon name="drag_indicator" className="!text-[16px]" /> Drag a block to move it. Pinned blocks keep their time.
        </p>
      ) : null}
    </section>
  );
}

/* Where each block sat last time. A re-plan rebuilds the whole tree, so rows
   use this to slide from their old spot to the new one, and roll their time. */
const LAST = new Map<string, { top: number; start: number }>();

function TimelineRow({ row: r, index }: { row: Row; index: number }) {
  const s = useStore();
  const box = useRef<HTMLDivElement>(null);
  const [prev] = useState(() => LAST.get(r.key));
  const first = useRef(true);
  const slide = useMotionValue(0);
  const [shown, setShown] = useState(prev?.start ?? r.start);
  useLayoutEffect(() => {
    const li = box.current?.parentElement;
    if (!li) return;
    const top = li.offsetTop;
    if (first.current) {
      first.current = false;
      if (prev && Math.abs(prev.top - top) > 2) {
        slide.set(prev.top - top);
        animate(slide, 0, { type: "spring", stiffness: 110, damping: 19, delay: 0.1 + Math.min(index, 10) * 0.025 });
      }
    }
    LAST.set(r.key, { top, start: r.start });
  });
  useEffect(() => {
    if (shown === r.start) return;
    const t = setTimeout(() => setShown(r.start), prev && shown === prev.start ? 350 : 0);
    return () => clearTimeout(t);
  }, [r.start, shown, prev]);
  const controls = useDragControls();
  const k = kindOf(r.kind);
  const on = !!s.done[r.title];
  const mins = r.end - r.start;
  const h = Math.max(62, Math.min(230, mins * 1.15));
  const live = s.now >= r.start && s.now < r.end;
  const nowAt = live ? ((s.now - r.start) / mins) * 100 : null;
  return (
    <Reorder.Item
      value={r.key}
      dragListener={false}
      dragControls={controls}
      as="li"
      className="relative list-none"
      layout="position"
      initial={prev ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -40, transition: { duration: 0.25 } }}
      transition={{ type: "spring", stiffness: 300, damping: 30, delay: Math.min(index, 8) * 0.03 }}
      whileDrag={{ scale: 1.02, zIndex: 20 }}
    >
      <motion.div ref={box} style={{ y: slide }}>
      {r.gap >= 10 ? (
        <div className="flex items-center gap-3 py-1.5 pl-[68px] text-[12px] font-medium text-muted">
          <span className="h-px flex-1 border-t border-dashed border-[var(--line-strong)]" />
          {duration(r.gap)} free
          <span className="h-px flex-1 border-t border-dashed border-[var(--line-strong)]" />
        </div>
      ) : null}
      <div className="flex gap-3 py-1">
        <div className="w-14 shrink-0 pt-2 text-right text-[13px] font-semibold text-muted">
          <Clock min={shown} />
        </div>
        <motion.div
          className="group relative flex min-w-0 flex-1 gap-3 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--tile)] p-3 pl-4"
          initial={false}
          animate={{ minHeight: h, opacity: on ? 0.6 : 1 }}
          transition={{ type: "spring", stiffness: 220, damping: 28 }}
        >
          <motion.span className="absolute inset-y-0 left-0 w-1 origin-top" style={{ background: k.color }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.15, duration: 0.4 }} />
          <span className="grid size-9 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${k.color} 16%, transparent)`, color: k.color }}>
            <Icon name={safeIcon(r.icon, k.icon)} className="!text-[20px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-snug">
              <Strike on={on}>{r.title}</Strike>
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] font-medium" style={{ color: k.color }}>
              <span>{k.label}</span>
              <span className="opacity-50">·</span>
              <span>{duration(mins)}</span>
              {r.fixed ? (
                <span className="flex items-center gap-0.5">
                  <Icon name="push_pin" className="fill-icon !text-[13px]" /> Pinned
                </span>
              ) : null}
            </p>
            {r.note && mins >= 25 ? <p className="mt-1.5 text-[13px] leading-snug text-soft">{r.note}</p> : null}
            {r.clash ? (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#ffe2dc] px-2 py-0.5 text-[11px] font-semibold text-[#c2341b]">
                <Icon name="warning" className="fill-icon !text-[13px]" /> Runs into {r.clash}
              </p>
            ) : r.late ? (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#ffe2dc] px-2 py-0.5 text-[11px] font-semibold text-[#c2341b]">
                <Icon name="event_busy" className="fill-icon !text-[13px]" /> Past the end of your day
              </p>
            ) : null}
          </div>
          <div className="flex flex-col items-center justify-between gap-2">
            <Check on={on} onClick={() => s.toggleDone(r.title)} color={k.color} label={`Mark ${r.title} done`} />
            {!r.fixed ? (
              <button
                onPointerDown={(e) => controls.start(e)}
                className="grip grid size-7 cursor-grab touch-none place-items-center rounded-lg text-muted opacity-70 transition hover:bg-[var(--tile)] hover:opacity-100 active:cursor-grabbing"
                aria-label={`Drag ${r.title}`}
              >
                <Icon name="drag_indicator" className="!text-[20px]" />
              </button>
            ) : null}
          </div>
          {nowAt !== null ? (
            <motion.div className="pointer-events-none absolute inset-x-0 z-10 flex items-center" initial={false} animate={{ top: `${nowAt}%` }} transition={{ type: "spring", stiffness: 80, damping: 20 }}>
              <span className="relative size-2.5 -translate-x-1 rounded-full bg-[#ff3b30]">
                <span className="absolute inset-0 animate-ping rounded-full bg-[#ff3b30]" />
              </span>
              <span className="h-[2px] flex-1 bg-[#ff3b30]" />
              <span className="mr-2 rounded-full bg-[#ff3b30] px-1.5 text-[10px] font-bold uppercase text-white">Now</span>
            </motion.div>
          ) : null}
        </motion.div>
      </div>
      </motion.div>
    </Reorder.Item>
  );
}

/* ---------- hand these off ---------- */

type Hand = { task?: string; to?: string; via?: string; message?: string };

export function DelegateBlock({ props }: P<{ items?: Hand[] }>) {
  const items = (props.items ?? []).filter((d) => d?.task && d?.message);
  if (!items.length) return null;
  return (
    <section className="card rise p-6">
      <span className="kicker">Hand these off</span>
      <div className="mt-4 flex flex-col gap-3">
        {items.map((d) => (
          <HandOff key={d.task} d={d} />
        ))}
      </div>
    </section>
  );
}

function HandOff({ d }: { d: Hand }) {
  const s = useStore();
  const [copied, setCopied] = useState(false);
  const task = d.task!.trim();
  const sent = !!s.sent[task];
  const email = d.via === "email";
  const href = email ? `mailto:?subject=${encodeURIComponent(task)}&body=${encodeURIComponent(d.message!)}` : `sms:?&body=${encodeURIComponent(d.message!)}`;
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={cx("rounded-2xl border p-4 transition-colors", sent ? "border-[#1f8a4c]/30 bg-[#1f8a4c]/10" : "border-[var(--line)] bg-[var(--tile)]")}>
      <div className="flex items-center gap-3">
        <span className="serif grid size-9 shrink-0 place-items-center rounded-full bg-ink text-[19px] text-[var(--ink-inverse)]">
          {(d.to ?? "?").trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">{task}</p>
          <p className="text-[12px] text-muted">
            To {d.to ?? "someone"} · by {email ? "email" : "text"}
          </p>
        </div>
        {sent ? (
          <span className="flex items-center gap-1 text-[12px] font-semibold text-[#2fb36a]">
            <Icon name="check_circle" className="fill-icon !text-[16px]" /> Handed off
          </span>
        ) : null}
      </div>
      {!sent ? (
        <>
          <p className="bubble mt-3 text-[14px] leading-relaxed">{d.message}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={href} onClick={() => s.toggleSent(task)} className="pill-btn flex items-center gap-1.5 px-3.5 py-2 text-[13px]">
              <Icon name={email ? "mail" : "sms"} className="!text-[16px]" /> Send {email ? "email" : "text"}
            </a>
            <button
              onClick={() => {
                void navigator.clipboard.writeText(d.message!);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="ghost-btn flex items-center gap-1.5 px-3.5 py-2 text-[13px]"
            >
              <Icon name={copied ? "check" : "content_copy"} className="!text-[16px]" /> {copied ? "Copied" : "Copy"}
            </button>
            <button onClick={() => s.toggleSent(task)} className="ghost-btn px-3.5 py-2 text-[13px]">
              Mark as sent
            </button>
          </div>
        </>
      ) : (
        <button onClick={() => s.toggleSent(task)} className="mt-2 text-[12px] font-semibold text-muted underline">
          Undo
        </button>
      )}
    </motion.div>
  );
}

/* ---------- not today ---------- */

export function ParkedBlock({ props }: P<{ items?: { task?: string; when?: string }[] }>) {
  const items = (props.items ?? []).filter((p) => p?.task);
  if (!items.length) return null;
  return (
    <section className="card rise p-6">
      <span className="kicker">Not today, and that&apos;s fine</span>
      <ul className="mt-4 flex flex-col gap-2">
        {items.map((p, i) => (
          <motion.li key={p.task} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3 rounded-xl border border-[var(--line)] bg-[var(--tile)] px-3 py-2.5">
            <Icon name="event_upcoming" className="!text-[19px] text-muted" />
            <span className="flex-1 text-[14px] font-medium">{p.task}</span>
            {p.when ? <span className="chip">{p.when}</span> : null}
          </motion.li>
        ))}
      </ul>
    </section>
  );
}

/* ---------- what moved ---------- */

const CHANGE: Record<string, { icon: string; color: string }> = {
  moved: { icon: "update", color: "#ffb347" },
  shortened: { icon: "compress", color: "#8ab4ff" },
  dropped: { icon: "event_busy", color: "#ff8a7a" },
  added: { icon: "add_circle", color: "#7be3a5" },
  kept: { icon: "push_pin", color: "#c9c1b5" },
};

export function ChangesBlock({ props }: P<{ items?: { kind?: string; text?: string }[] }>) {
  const items = (props.items ?? []).filter((c) => c?.text);
  if (!items.length) return null;
  return (
    <motion.section initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22 }} className="card-dark p-6">
      <span className="kicker !text-white/70">Here&apos;s what moved</span>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {items.map((c, i) => {
          const k = CHANGE[c.kind ?? ""] ?? CHANGE.moved;
          return (
            <motion.li
              key={c.text}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.08 }}
              className="flex items-start gap-2.5 rounded-xl bg-white/[0.06] px-3 py-2.5 text-[14px] leading-snug"
            >
              <Icon name={k.icon} className="fill-icon mt-px !text-[18px]" style={{ color: k.color }} />
              <span style={{ color: "#f4efe8" }}>{c.text}</span>
            </motion.li>
          );
        })}
      </ul>
    </motion.section>
  );
}
