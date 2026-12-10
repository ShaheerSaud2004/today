// Component contracts, shared by the server (to build the prompt) and the client (to render).
// No React in here so the route handler can import it.
import { defineComponent } from "@openuidev/lang-core";
import { z } from "zod/v4";
import { ICON_HINT } from "./icons";

const icon = () => z.string().optional().describe(ICON_HINT);
const KINDS = ["focus", "meeting", "errand", "personal", "exercise", "meal", "break", "admin", "travel"] as const;

const Musts = defineComponent({
  name: "Musts",
  description: "The three things that make today a win if nothing else happens. Exactly 3, most important first.",
  props: z.object({
    items: z.array(
      z.object({
        title: z.string().describe("Exactly the title of the matching Timeline block, so ticking one ticks the other."),
        why: z.string().describe("Up to 12 words: why it can't wait."),
        icon: icon(),
      }),
    ),
  }),
  component: null,
});

const Timeline = defineComponent({
  name: "Timeline",
  description:
    "The day, in order, from the start time to the end time. Every task that is happening today gets a block. Leave real breathing room: a meal, a short break between long focus blocks.",
  props: z.object({
    blocks: z.array(
      z.object({
        title: z.string().describe("2 to 6 words, starting with a verb where it makes sense: 'Finish Q3 deck', 'Pick up Maya'"),
        start: z.string().describe("24-hour HH:MM"),
        minutes: z.number().describe("Duration in minutes, a multiple of 5"),
        kind: z.enum(KINDS),
        fixed: z.boolean().describe("true only for things with a set time other people depend on: meetings, appointments, pickups, trains."),
        note: z.string().optional().describe("Up to 14 words, only if it helps: what to bring, the first step, who it's with."),
        icon: icon(),
      }),
    ),
  }),
  component: null,
});

const Delegate = defineComponent({
  name: "Delegate",
  description: "Things someone else can do, each with the message already written so the user can send it in one tap. 0 to 3 items.",
  props: z.object({
    items: z.array(
      z.object({
        task: z.string().describe("2 to 6 words"),
        to: z.string().describe("Who: a name from the dump, or a role like 'your partner'"),
        via: z.enum(["text", "email"]),
        message: z.string().describe("The message itself, friendly and specific, under 45 words, first person, ready to send."),
      }),
    ),
  }),
  component: null,
});

const Parked = defineComponent({
  name: "Parked",
  description: "Things from the dump that don't fit or don't belong today, each with a better day. 0 to 5 items.",
  props: z.object({
    items: z.array(z.object({ task: z.string().describe("2 to 6 words"), when: z.string().describe("'Tomorrow', 'Saturday', 'Next week'") })),
  }),
  component: null,
});

const Changes = defineComponent({
  name: "Changes",
  description: "Only when re-planning: what moved and why, in plain words. 1 to 5 items.",
  props: z.object({
    items: z.array(
      z.object({
        kind: z.enum(["moved", "shortened", "dropped", "added", "kept"]),
        text: z.string().describe("Up to 14 words: 'Gym moved to tomorrow so the deck still gets 90 minutes'"),
      }),
    ),
  }),
  component: null,
});

const Day = defineComponent({
  name: "Day",
  description: "The root: the user's whole day built from their brain dump.",
  props: z.object({
    headline: z.string().describe("3 to 7 words naming the shape of the day: 'Deck first, then the dentist'. Never longer."),
    summary: z.string().describe("At most 2 short sentences (under 40 words), warm and direct: the plan and the one thing to protect."),
    musts: Musts.ref,
    timeline: Timeline.ref,
    delegate: Delegate.ref,
    parked: Parked.ref,
    changes: z.optional(Changes.ref),
  }),
  component: null,
});

export const defs = [Day, Musts, Timeline, Delegate, Parked, Changes];
export const ROOT = "Day";
export type Kind = (typeof KINDS)[number];
