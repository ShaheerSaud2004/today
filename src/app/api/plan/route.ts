import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { planText, replanText, systemPrompt } from "@/lib/prompt";

export const maxDuration = 60;

type Provider = { name: string; model: string; kind: "anthropic" | "openai"; key: string; baseURL?: string };

/** Every configured provider, cheapest first. If one fails before it says anything, the next one takes over. */
function providers(): Provider[] {
  const env = process.env;
  const model = env.TODAY_MODEL;
  const list: Provider[] = [];
  if (env.THESYS_API_KEY)
    list.push({ name: "OpenUI Gateway", kind: "openai", key: env.THESYS_API_KEY, baseURL: "https://api.thesys.dev/v1", model: model ?? "google/gemini-3.6-flash-free" });
  if (env.GEMINI_API_KEY)
    list.push({ name: "Gemini", kind: "openai", key: env.GEMINI_API_KEY, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/", model: env.GEMINI_MODEL ?? "gemini-2.5-flash" });
  if (env.GROQ_API_KEY)
    list.push({ name: "Groq", kind: "openai", key: env.GROQ_API_KEY, baseURL: "https://api.groq.com/openai/v1", model: env.GROQ_MODEL ?? "openai/gpt-oss-120b" });
  if (env.OPENAI_API_KEY) list.push({ name: "OpenAI", kind: "openai", key: env.OPENAI_API_KEY, model: env.OPENAI_MODEL ?? "gpt-5" });
  if (env.ANTHROPIC_API_KEY) list.push({ name: "Anthropic", kind: "anthropic", key: env.ANTHROPIC_API_KEY, model: env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5" });
  return list;
}

async function* fromAny(list: Provider[], text: string) {
  let last: unknown;
  for (const p of list) {
    let spoke = false;
    try {
      for await (const chunk of p.kind === "anthropic" ? fromAnthropic(p, text) : fromOpenAI(p, text)) {
        spoke = true;
        yield chunk;
      }
      return;
    } catch (err) {
      if (spoke) throw err;
      console.error(`[fallback] ${p.name} failed, trying the next provider:`, (err as Error)?.message ?? err);
      last = err;
    }
  }
  throw last;
}

function friendly(err: unknown) {
  const status = (err as { status?: number })?.status;
  if (status === 429) return "The planner is out of breath. Give it a minute.";
  if (status === 401 || status === 403) return "The model key was rejected.";
  return "The planner stopped responding. Try again.";
}

async function* fromAnthropic(p: Provider, text: string) {
  const stream = new Anthropic({ apiKey: p.key }).messages.stream({
    model: p.model,
    max_tokens: 4000,
    system: systemPrompt,
    messages: [{ role: "user", content: text }],
  });
  for await (const e of stream) if (e.type === "content_block_delta" && e.delta.type === "text_delta") yield e.delta.text;
}

async function* fromOpenAI(p: Provider, text: string) {
  const stream = await new OpenAI({ apiKey: p.key, baseURL: p.baseURL }).chat.completions.create({
    model: p.model,
    stream: true,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text },
    ],
  });
  for await (const chunk of stream) {
    const d = chunk.choices[0]?.delta?.content;
    if (d) yield d;
  }
}

/* ---------- limits: best effort, per server instance ---------- */

const WINDOW = 10 * 60_000;
const PER_IP_MAX = Number(process.env.TODAY_PER_USER_LIMIT ?? 10);
const DAILY_MAX = Number(process.env.TODAY_DAILY_LIMIT ?? 120);
const hits = new Map<string, number[]>();
let day = { key: "", count: 0 };

function allow(ip: string): string | null {
  const now = Date.now();
  const key = new Date(now).toISOString().slice(0, 10);
  if (day.key !== key) day = { key, count: 0 };
  if (day.count >= DAILY_MAX) return "Today has planned all the days it can for now. Come back tomorrow, or run it yourself.";
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (recent.length >= PER_IP_MAX) {
    hits.set(ip, recent);
    return "That's a lot of re-planning. Give it a few minutes.";
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < WINDOW)) hits.delete(k);
  day.count++;
  return null;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max).trim() : "");
const hhmm = (v: unknown, fallback: string) => (typeof v === "string" && /^\d{2}:\d{2}$/.test(v) ? v : fallback);

export async function GET() {
  const list = providers();
  return Response.json({ ready: list.length > 0, provider: list[0]?.name ?? null, fallbacks: list.slice(1).map((p) => p.name) });
}

export async function POST(request: Request) {
  const list = providers();
  if (!list.length) return Response.json({ message: "Add THESYS_API_KEY (or another model key) to .env.local and restart." }, { status: 503 });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Send JSON." }, { status: 400 });
  }

  const date = str(body.date, 40) || new Date().toDateString();
  const now = hhmm(body.now, "09:00");
  const end = hhmm(body.end, "18:00");
  let text: string;
  if (body.mode === "replan") {
    const change = str(body.change, 300);
    const current = str(body.current, 4000);
    if (!change || !current) return Response.json({ message: "Say what changed." }, { status: 400 });
    text = replanText({ change, current, now, date, end });
  } else {
    const dump = str(body.dump, 2000);
    if (dump.length < 8) return Response.json({ message: "Tell me a bit more about your day first." }, { status: 400 });
    text = planText({ dump, now, date, start: hhmm(body.start, now), end });
  }

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
  const blocked = allow(ip);
  if (blocked) return Response.json({ message: blocked }, { status: 429 });

  const source = fromAny(list, text);
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          for await (const chunk of source) controller.enqueue(enc.encode(chunk));
        } catch (err) {
          console.error("[plan]", err);
          controller.enqueue(enc.encode(`\n@@error ${friendly(err)}`));
        } finally {
          controller.close();
        }
      },
    }),
    { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } },
  );
}
