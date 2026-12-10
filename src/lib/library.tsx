"use client";

import { createLibrary, defineComponent, type ComponentRenderer } from "@openuidev/react-lang";
import { ChangesBlock, DayBlock, DelegateBlock, MustsBlock, ParkedBlock, TimelineBlock } from "@/components/blocks";
import { defs, ROOT } from "./defs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const renderers: Record<string, ComponentRenderer<any>> = {
  Day: DayBlock,
  Musts: MustsBlock,
  Timeline: TimelineBlock,
  Delegate: DelegateBlock,
  Parked: ParkedBlock,
  Changes: ChangesBlock,
};

export const library = createLibrary({
  root: ROOT,
  components: defs.map((d) => defineComponent({ name: d.name, description: d.description, props: d.props, component: renderers[d.name] })),
});
