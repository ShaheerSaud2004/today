"use client";

import { createContext, useContext } from "react";

export type Placed = {
  key: string;
  title: string;
  kind: string;
  fixed: boolean;
  start: number; // minutes after midnight, as shown
  end: number;
  clash?: string; // title of the fixed block it runs into
  late?: boolean; // runs past the end of the day
};

export type Store = {
  now: number;
  end: number;
  done: Record<string, boolean>;
  toggleDone: (title: string) => void;
  sent: Record<string, boolean>;
  toggleSent: (task: string) => void;
  order: string[] | null;
  setOrder: (keys: string[]) => void;
  report: (placed: Placed[]) => void;
  placed: Placed[];
  musts: string[];
  setMusts: (titles: string[]) => void;
};

export const StoreContext = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(StoreContext);
  if (!s) throw new Error("Store missing");
  return s;
}

/* ---------- time ---------- */

export const toMin = (hhmm: unknown) => {
  const m = typeof hhmm === "string" ? /^(\d{1,2}):(\d{2})/.exec(hhmm.trim()) : null;
  return m ? Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2])) : NaN;
};

export const toHHMM = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/** "9:30" plus "am"/"pm", split so the suffix can be styled smaller. */
export const clock = (min: number) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return { t: `${h % 12 || 12}:${String(m % 60).padStart(2, "0")}`, ap: h < 12 ? "am" : "pm" };
};

export const clockText = (min: number) => {
  const c = clock(min);
  return `${c.t} ${c.ap}`;
};

export const duration = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
};

export const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
