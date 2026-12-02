import { FeatherIcon, FileCodeIcon, GlobeIcon, LayersIcon, type LucideIcon } from "lucide-react";
import type { Tone } from "@/data/lair";

export function frameworkMeta(framework: string): {
  Icon: LucideIcon;
  tone: Tone;
} {
  if (framework.startsWith("Laravel")) return { Icon: LayersIcon, tone: "coral" };
  if (framework.startsWith("WordPress")) return { Icon: GlobeIcon, tone: "info" };
  if (framework.startsWith("Statamic")) return { Icon: FeatherIcon, tone: "pro" };
  return { Icon: FileCodeIcon, tone: "mute" };
}
