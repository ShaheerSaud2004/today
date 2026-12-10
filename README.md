# Today

**Empty your head. Get your day back.**

Type everything on your mind in one messy message. Today turns it into your actual day: a timeline you can follow, the three things that matter, messages that hand work to other people, and a list of what can wait. When life happens ("running 40 minutes late"), say so and it reshuffles the rest of the day.

Built for [Burn the Chat](https://www.burnthechat.com), Application track. Every screen after the brain dump is written live by the model in [OpenUI](https://openui.com) Lang. It's an interface, not a chat reply.

**Try it:** https://web-production-78223dfe.up.railway.app

![The brain dump](docs/home.jpg)

## What it does

![A planned day](docs/day.jpg)

The top of the page is a hand-drawn landscape that follows the clock: dawn, midday, golden hour, dusk and night are blended minute by minute. Your day is drawn as the sun's path across it. Each block is a coloured stretch of the arc, and the sun sits at the current time. While a plan is being built the sun sweeps across the sky. When the day reshuffles, the blocks slide to their new places, both on the arc and in the timeline.

- **The 3 that matter.** The three things that make today a win, each one also a block on the timeline. Ticking one ticks the other.
- **Your day.** A timeline from your start time to your end time:
  - Each block is sized by how long it takes and colored by kind (focus, meeting, errand…).
  - Times you gave are **pinned**.
  - Travel and lunch are added where they belong.
  - A red **now** line shows where you are.
  - **Drag** any block to reorder, and the times recalculate around the pinned ones.
- **Hand these off.** Things someone else can do, with the text or email already written in your voice. Tap **Send text** to open it in Messages or Mail.
- **Not today.** What doesn't fit, with a better day for each.
- **Something changed?** Tap "Running 40 min late", "My next meeting got cancelled", "I'm wiped out", or type anything. Today re-plans from now on:
  - Finished blocks stay put.
  - Pinned times hold.
  - A **Here's what moved** card says exactly what changed.

![After "Running 40 min late"](docs/reshuffled.jpg)

![The same day at night](docs/night.jpg)

- **Comes back tomorrow.** Your day is saved in your browser. The next morning, anything you didn't finish shows up as one-tap chips to add to the new dump.

## How it works

```
brain dump ──▶ /api/plan ──▶ model writes OpenUI Lang ──▶ <Renderer> streams it into components
                                   ▲                              │
   "running 40 min late" ──────────┴── current timeline + done ◀──┘
```

1. `src/lib/defs.ts` defines six components the model can use: `Day`, `Musts`, `Timeline`, `Delegate`, `Parked` and `Changes`. Each has a Zod schema.
2. `src/lib/prompt.ts` turns those definitions into the system prompt with `createLibrary().prompt()`, plus rules for honest time estimates, pinned times and re-planning.
3. `src/app/api/plan/route.ts` streams the model's program back. It works with the OpenUI Gateway, Anthropic, OpenAI or Gemini, whichever key you set.
4. `src/components/blocks.tsx` renders each component. The timeline doesn't trust the model's arithmetic: it places blocks itself from pinned times and durations, flags clashes and overruns, and handles dragging.
5. When something changes, the page sends the current timeline (with what's done, sent and reordered) back to the model, which returns a new `Day` including a `Changes` list.

An example of what the model writes:

```
root = Day("Deck first, then the dentist", "Protect the morning for the Q3 deck.", musts, timeline, delegate, parked)
musts = Musts([{title: "Finish Q3 deck", why: "Due to Priya before tomorrow's board prep", icon: "slideshow"}, ...])
timeline = Timeline([{title: "Finish Q3 deck", start: "09:00", minutes: 120, kind: "focus", fixed: false, icon: "slideshow"}, {title: "Dentist", start: "15:00", minutes: 60, kind: "personal", fixed: true, icon: "dentistry"}, ...])
delegate = Delegate([{task: "Order the team lunch", to: "Sam", via: "text", message: "Hey Sam, could you order Thursday's team lunch? ..."}])
parked = Parked([{task: "Clean out the garage", when: "Saturday"}])
```

## Run it

```bash
npm install
cp .env.example .env.local   # then add one key
npm run dev
```

| Key | Provider | Default model |
|---|---|---|
| `THESYS_API_KEY` | OpenUI Gateway (`npx @openuidev/cli@latest generate-api-key`) | `google/gemini-3.6-flash-free` |
| `ANTHROPIC_API_KEY` | Anthropic | `claude-sonnet-5-5` |
| `OPENAI_API_KEY` | OpenAI | `gpt-5` |
| `GEMINI_API_KEY` | Google | `gemini-2.5-flash` |

Set `TODAY_MODEL` to override the model. `TODAY_PER_USER_LIMIT` (default 10 per 10 minutes) and `TODAY_DAILY_LIMIT` (default 120) cap use on a public deploy.

**Demo tip:** click the clock in the top bar to plan "as if it's" another time, so you can show a mid-morning reshuffle at any hour.

## Stack

Next.js 16, React 19, Tailwind 4, framer-motion, `@openuidev/react-lang`, Material Symbols, Instrument Serif and Inter.
