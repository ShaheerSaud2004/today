"use client";

import "@/lib/no-devtools";
import { Renderer } from "@openuidev/react-lang";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon, kindOf } from "@/components/blocks";
import { library } from "@/lib/library";
import { ArcCenter, Scene, usePagePaint } from "@/components/sky";
import { clockText, nowMinutes, StoreContext, toHHMM, todayKey, toMin, type Placed, type Store } from "@/lib/store";

const SAVE = "today-v1";

const EXAMPLE = `ok brain dump. NEED to finish the investor update today, Dana wants it by tomorrow morning. standup 10am (30 min). dentist at 3:30, do NOT skip it again. reply to Jordan about the contract. call mom, it's her birthday!! groceries: eggs, coffee, spinach. gym if there's time. book flights for the Austin trip. someone has to pick up the dry cleaning before 6, maybe Alex can? review Priya's PR. pay the electricity bill. I keep meaning to clean my desk`;

const CHANGES = [
  { label: "Running 40 min late", icon: "schedule" },
  { label: "My next meeting got cancelled", icon: "event_busy" },
  { label: "I'm wiped out, lighten the afternoon", icon: "bedtime" },
  { label: "Something urgent came up, need 1 hour", icon: "bolt" },
];

type Saved = {
  date: string;
  dump: string;
  program: string;
  start: string;
  end: string;
  done: Record<string, boolean>;
  sent: Record<string, boolean>;
  order: string[] | null;
  unfinished: string[];
};

const clean = (t: string) => t.replace(/^\s*```[\w-]*\s*\n?/, "").replace(/\n?```\s*$/, "").replace(/\n@@error[\s\S]*$/, "");

function defaultStart() {
  const n = nowMinutes();
  const rounded = Math.ceil((n + 5) / 15) * 15;
  return n >= 5 * 60 && n < 20 * 60 ? toHHMM(rounded) : "09:00";
}

const prettyDate = () => new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

export default function Home() {
  const [dump, setDump] = useState("");
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("18:00");
  const [program, setProgram] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [replanning, setReplanning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<Record<string, boolean>>({});
  const [order, setOrder] = useState<string[] | null>(null);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [musts, setMusts] = useState<string[]>([]);
  const [live, setLive] = useState(() => nowMinutes());
  const [manualNow, setManualNow] = useState<number | null>(null);
  const [carry, setCarry] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const abort = useRef<AbortController | null>(null);

  /* ---------- load, save, tick ---------- */

  useEffect(() => {
    setStart(defaultStart());
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null") as Saved | null;
      if (s?.date === todayKey() && s.program) {
        setDump(s.dump);
        setStart(s.start);
        setEnd(s.end);
        setProgram(s.program);
        setDone(s.done ?? {});
        setSent(s.sent ?? {});
        setOrder(s.order ?? null);
      } else if (s?.unfinished?.length) setCarry(s.unfinished.slice(0, 8));
    } catch {}
    setLoaded(true);
    const id = setInterval(() => setLive(nowMinutes()), 20_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!loaded || streaming || !program) return;
    const unfinished = placed.filter((p) => !done[p.title] && !/lunch|break|coffee/i.test(p.title)).map((p) => p.title);
    const saved: Saved = { date: todayKey(), dump, program, start, end, done, sent, order, unfinished };
    localStorage.setItem(SAVE, JSON.stringify(saved));
  }, [loaded, streaming, program, dump, start, end, done, sent, order, placed]);

  const now = manualNow ?? live;
  usePagePaint(now);

  const store: Store = useMemo(
    () => ({
      now,
      end: toMin(end),
      done,
      toggleDone: (t) => setDone((d) => ({ ...d, [t]: !d[t] })),
      sent,
      toggleSent: (t) => setSent((d) => ({ ...d, [t]: !d[t] })),
      order,
      setOrder,
      report: setPlaced,
      placed,
      musts,
      setMusts,
    }),
    [now, end, done, sent, order, placed, musts],
  );

  /* ---------- talking to the planner ---------- */

  const run = useCallback(async (body: Record<string, unknown>, swapWhen?: RegExp) => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    window.dispatchEvent(new Event("today:busy"));
    setError(null);
    setStreaming(true);
    let swapped = !swapWhen;
    let text = "";
    try {
      const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.message ?? "Something went wrong. Try again.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        if (!swapped && swapWhen!.test(text)) {
          swapped = true;
          window.scrollTo({ top: 0, behavior: "smooth" });
          setOrder(null);
          setReplanning(null);
        }
        if (swapped) setProgram(clean(text));
      }
      const err = /\n@@error (.*)$/.exec(text)?.[1];
      if (err) throw new Error(err);
      if (!swapped) {
        setOrder(null);
        setProgram(clean(text));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      if (abort.current === ctrl) {
        setStreaming(false);
        setReplanning(null);
      }
    }
  }, []);

  const plan = () => {
    if (dump.trim().length < 8 || streaming) return;
    setProgram("");
    setDone({});
    setSent({});
    setOrder(null);
    setPlaced([]);
    void run({ mode: "plan", dump, date: prettyDate(), now: toHHMM(now), start, end });
  };

  const replan = (change: string) => {
    if (!change.trim() || streaming || !program) return;
    const line = (name: string) => new RegExp(`^${name}\\s*=.*$`, "m").exec(program)?.[0] ?? "";
    const blocks = placed
      .map((p) => `- ${toHHMM(p.start)}–${toHHMM(p.end)} ${p.title} (${p.kind}${p.fixed ? ", fixed" : ""})${done[p.title] ? " [DONE]" : ""}`)
      .join("\n");
    const handed = Object.keys(sent).filter((k) => sent[k]);
    const current = [
      "Timeline:",
      blocks,
      "",
      "Current program lines, for reference:",
      line("root"),
      line("musts"),
      line("delegate"),
      line("parked"),
      handed.length ? `Already handed off: ${handed.join("; ")}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    setReplanning(change);
    void run({ mode: "replan", change, current, date: prettyDate(), now: toHHMM(now), end }, /(^|\n)\s*delegate\s*=/);
  };

  const reset = () => {
    abort.current?.abort();
    const unfinished = placed.filter((p) => !done[p.title]).map((p) => p.title);
    setProgram("");
    setStreaming(false);
    setReplanning(null);
    setError(null);
    setDone({});
    setSent({});
    setOrder(null);
    setPlaced([]);
    setDump("");
    setCarry([]);
    setStart(defaultStart());
    void unfinished;
    localStorage.removeItem(SAVE);
  };

  const hasDay = !!program;
  const building = streaming && !replanning && !/(^|\n)\s*timeline\s*=/.test(program);
  const mustSet = new Set(musts);
  const segs = placed.map((x) => ({ key: x.key, title: x.title, start: x.start, end: x.end, color: kindOf(x.kind).color, done: !!done[x.title], must: mustSet.has(x.title) }));
  const dayStart = hasDay && placed.length ? placed[0].start : toMin(start);
  const dayEnd = hasDay && placed.length ? Math.max(...placed.map((x) => x.end)) : Math.max(toMin(start) + 60, toMin(end));
  const next = placed.find((x) => !done[x.title] && x.end > now);

  // the time comes from the browser, so render only once we're in it
  if (!loaded) return <div className="min-h-screen" />;

  return (
    <StoreContext.Provider value={store}>
      <TopBar hasDay={hasDay} now={now} manual={manualNow !== null} setManualNow={setManualNow} onNew={reset} />
      <Scene now={now} start={dayStart} end={dayEnd} segs={hasDay ? segs : []} busy={streaming && (building || !!replanning || !hasDay)} height={hasDay ? 380 : 320}>
        {hasDay && placed.length && !building ? (
          <ArcCenter start={dayStart} end={dayEnd} now={now} total={placed.length} done={placed.filter((x) => done[x.title]).length} next={next} />
        ) : null}
      </Scene>
      <div className="mx-auto flex w-full max-w-6xl flex-col px-4 pb-40 sm:px-6">
        <AnimatePresence mode="wait">
          {!hasDay ? (
            <motion.main key="home" exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.25 }} className="flex flex-1 flex-col">
              <Dump
                dump={dump}
                setDump={setDump}
                start={start}
                setStart={setStart}
                end={end}
                setEnd={setEnd}
                carry={carry}
                onCarry={(t) => {
                  setDump((d) => (d.trim() ? `${d.trim()}. ${t}` : t));
                  setCarry((c) => c.filter((x) => x !== t));
                }}
                busy={streaming}
                now={now}
                onGo={plan}
                error={error}
              />
            </motion.main>
          ) : (
            <motion.main key="day" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="relative">
              <div className={replanning ? "pointer-events-none transition-opacity duration-500 opacity-70" : "transition-opacity duration-500"}>
                <Renderer response={program} library={library} isStreaming={streaming && !replanning} />
              </div>
              <AnimatePresence>{building ? <Building /> : null}</AnimatePresence>
            </motion.main>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>{hasDay && !streaming ? <Dock onChange={replan} error={error} /> : null}</AnimatePresence>
      <AnimatePresence>{replanning ? <Thinking change={replanning} /> : null}</AnimatePresence>
      <AnimatePresence>
        {hasDay && error && !replanning ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed inset-x-0 bottom-28 z-30 mx-auto w-fit rounded-full bg-[#c2341b] px-4 py-2 text-sm font-semibold text-white shadow-lg">
            {error}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </StoreContext.Provider>
  );
}

/* ---------- top bar ---------- */

function TopBar({ hasDay, now, manual, setManualNow, onNew }: { hasDay: boolean; now: number; manual: boolean; setManualNow: (n: number | null) => void; onNew: () => void }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  useEffect(() => setDate(prettyDate()), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent && e.key !== "Escape" && e.key !== "Enter") return;
      setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("today:busy", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("today:busy", close);
    };
  }, [open]);
  return (
    <header className="absolute inset-x-0 top-0 z-40">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="serif text-[28px] leading-none text-white [text-shadow:0_1px_12px_rgb(0_0_0/0.18)]">Today</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden text-[13px] font-semibold text-white/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.2)] sm:block">{date}</span>
        <div className="relative">
          <button
            onClick={() => setOpen((o) => !o)}
            className="ghost-btn relative z-10 flex items-center gap-1.5 px-3 py-1.5 text-[13px] backdrop-blur-xl"
            title="Change the time Today plans around"
          >
            <span className={`size-2 rounded-full ${manual ? "bg-[#ffb020]" : "bg-[#2fd17a]"}`} />
            {clockText(now)}
          </button>
          {open ? <div className="fixed inset-0 z-0" onClick={() => setOpen(false)} /> : null}
          <AnimatePresence>
            {open ? (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                className="card absolute right-0 top-11 z-10 w-60 p-4"
              >
                <p className="kicker">Plan as if it&apos;s</p>
                <input
                  type="time"
                  defaultValue={toHHMM(now)}
                  onChange={(e) => {
                    const m = toMin(e.target.value);
                    if (!Number.isNaN(m)) setManualNow(m);
                  }}
                  className="mt-2 w-full rounded-xl border border-[var(--line)] bg-[var(--tile)] px-3 py-2 text-lg font-semibold"
                />
                <button
                  onClick={() => {
                    setManualNow(null);
                    setOpen(false);
                  }}
                  className="mt-2 text-[12px] font-semibold text-muted underline"
                >
                  Use the real time
                </button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
        {hasDay ? (
          <button onClick={onNew} className="ghost-btn flex items-center gap-1 px-3 py-1.5 text-[13px] backdrop-blur-xl">
            <Icon name="edit_note" className="!text-[17px]" /> New dump
          </button>
        ) : null}
      </div>
      </div>
    </header>
  );
}

/* ---------- the brain dump ---------- */

function Dump(p: {
  dump: string;
  setDump: (s: string) => void;
  start: string;
  setStart: (s: string) => void;
  end: string;
  setEnd: (s: string) => void;
  carry: string[];
  onCarry: (t: string) => void;
  busy: boolean;
  now: number;
  onGo: () => void;
  error: string | null;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const words = p.dump.trim() ? p.dump.trim().split(/\s+/).length : 0;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col pb-6">
      <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="kicker text-center">
        Good {greeting(p.now)}
      </motion.p>
      <motion.h1 initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="serif mt-2 text-center text-[50px] leading-[0.98] sm:text-[76px]">
        Empty your head.
        <br />
        <span className="italic text-accent">Get your day back.</span>
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }} className="mx-auto mt-5 max-w-xl text-center text-[17px] leading-relaxed text-soft">
        Type everything on your mind, in any order, typos and all. Today turns it into a plan you can actually follow, and reshuffles it when life happens.
      </motion.p>

      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="card mt-8 p-2">
        <textarea
          ref={ref}
          value={p.dump}
          onChange={(e) => p.setDump(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) p.onGo();
          }}
          rows={7}
          maxLength={2000}
          placeholder="finish the deck, dentist at 3, call mom it's her birthday, groceries, someone needs to walk the dog…"
          className="block w-full rounded-[22px] bg-transparent px-5 py-4 text-[18px] leading-relaxed placeholder:text-muted"
        />
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] px-3 pt-3 pb-1">
          <TimeField label="Start" value={p.start} onChange={p.setStart} />
          <TimeField label="Done by" value={p.end} onChange={p.setEnd} />
          {p.dump ? <span className="hidden px-1 text-[12px] font-medium text-muted sm:block">{words} words</span> : null}
          <button onClick={p.onGo} disabled={p.busy || p.dump.trim().length < 8} className="sun-btn ml-auto flex items-center gap-2 px-6 py-3 text-[15px]">
            {p.busy ? (
              <>
                <span className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> Building your day
              </>
            ) : (
              <>
                Build my day <Icon name="arrow_forward" className="nudge !text-[18px]" />
              </>
            )}
          </button>
        </div>
      </motion.div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[12px] font-medium text-muted">
        {!p.dump ? (
          <button onClick={() => p.setDump(EXAMPLE)} className="ghost-btn flex items-center gap-1 px-3 py-1.5 text-[13px] backdrop-blur-xl">
            Try a messy example
          </button>
        ) : null}
        <span>
          <kbd className="font-sans">⌘</kbd> + <kbd className="font-sans">Return</kbd> to build · your plan stays in this browser
        </span>
      </div>

      {p.carry.length ? (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-8">
          <p className="kicker text-center">Still open from last time · tap to add</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {p.carry.map((t) => (
              <button key={t} onClick={() => p.onCarry(t)} className="ghost-btn flex items-center gap-1 px-3 py-1.5 text-[13px] font-medium backdrop-blur-xl">
                <Icon name="add" className="!text-[16px] text-accent" /> {t}
              </button>
            ))}
          </div>
        </motion.div>
      ) : null}
      {p.error ? <p className="mt-6 text-center text-sm font-semibold text-[#c2341b]">{p.error}</p> : null}
    </div>
  );
}

function greeting(now: number) {
  const h = now / 60;
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--tile)] py-1.5 pr-2 pl-3.5 text-[13px] font-semibold text-muted">
      {label}
      <input type="time" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} className="rounded-full bg-[var(--glass-strong)] px-2 py-0.5 text-[13px] font-semibold text-ink" />
    </label>
  );
}

/* ---------- while the first plan streams in ---------- */

const STEPS = ["Reading your brain dump", "Pinning the things with set times", "Picking the three that matter", "Fitting the rest around them"];

function Building() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((n) => Math.min(n + 1, STEPS.length - 1)), 900);
    return () => clearInterval(id);
  }, []);
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="absolute inset-x-0 top-24 z-10 mx-auto max-w-md">
      <div className="card p-6">
        <div className="flex items-center gap-3">
          <p className="serif text-[28px] leading-none">Building your day…</p>
        </div>
        <ul className="mt-5 flex flex-col gap-2.5">
          {STEPS.map((st, k) => (
            <li key={st} className={`flex items-center gap-2.5 text-[14px] transition-opacity ${k <= i ? "opacity-100" : "opacity-30"}`}>
              {k < i ? (
                <Icon name="check_circle" className="fill-icon !text-[18px] text-[#2fb36a]" />
              ) : k === i ? (
                <span className="mx-[3px] size-3 animate-spin rounded-full border-2 border-[var(--line-strong)] border-t-accent" />
              ) : (
                <span className="mx-[3px] size-3 rounded-full border-2 border-[var(--line-strong)]" />
              )}
              {st}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}

/* ---------- re-planning ---------- */

function Thinking({ change }: { change: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 30 }}
      transition={{ type: "spring", stiffness: 300, damping: 28 }}
      className="fixed inset-x-0 bottom-5 z-40 mx-auto w-fit max-w-[calc(100%-24px)]"
    >
      <div className="card-dark flex items-center gap-3 !rounded-full py-2.5 pr-5 pl-3">
        <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-white/20 border-t-[#ffb43d]" />
        <p className="truncate text-[14px]">
          <b className="font-semibold">Reshuffling the rest of your day</b> <span className="text-white/60">· &ldquo;{change}&rdquo;</span>
        </p>
      </div>
    </motion.div>
  );
}

function Dock({ onChange, error }: { onChange: (c: string) => void; error: string | null }) {
  const [text, setText] = useState("");
  void error;
  const send = (c: string) => {
    onChange(c);
    setText("");
  };
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
      className="fixed inset-x-0 bottom-4 z-40 mx-auto w-[min(760px,calc(100%-24px))]"
    >
      <div className="card-dark p-2.5">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-1 pb-2">
          {CHANGES.map((c) => (
            <button
              key={c.label}
              onClick={() => send(c.label)}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.08] px-3 py-1.5 text-[12.5px] font-medium text-white/85 transition hover:bg-white/[0.16]"
            >
              <Icon name={c.icon} className="!text-[15px] text-[#ffb43d]" /> {c.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send(text.trim());
          }}
          className="flex items-center gap-2 rounded-full bg-white/[0.07] py-1.5 pr-1.5 pl-4"
        >
          <Icon name="bolt" className="fill-icon !text-[18px] text-[#ffb43d]" />
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={300}
            placeholder="Something changed? Tell me and I'll reshuffle."
            className="min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder:text-white/40"
          />
          <button disabled={!text.trim()} className="sun-btn grid size-9 place-items-center" aria-label="Reshuffle">
            <Icon name="arrow_upward" className="!text-[20px]" />
          </button>
        </form>
      </div>
    </motion.div>
  );
}

/** The mark: a small sun whose rays turn slowly. */
function Logo() {
  return (
    <svg viewBox="0 0 40 40" className="size-9 drop-shadow-[0_2px_6px_rgb(0_0_0/0.15)]" aria-hidden>
      <g className="rays">
        {Array.from({ length: 8 }, (_, k) => {
          const a = (k / 8) * Math.PI * 2;
          return <line key={k} x1={Math.round(20 + Math.cos(a) * 13)} y1={Math.round(20 + Math.sin(a) * 13)} x2={Math.round(20 + Math.cos(a) * 18)} y2={Math.round(20 + Math.sin(a) * 18)} stroke="#ffcf4d" strokeWidth="3" strokeLinecap="round" />;
        })}
      </g>
      <circle cx="20" cy="20" r="9" fill="#ffcf4d" stroke="#ff9a3d" strokeWidth="2.5" />
    </svg>
  );
}
