import type { Tone } from "@/data/lair";

export const toneBadge: Record<Tone, string> = {
  ok: "border-ok/25 bg-ok/10 text-ok",
  warn: "border-warn/25 bg-warn/10 text-warn",
  bad: "border-bad/25 bg-bad/10 text-bad",
  info: "border-info/25 bg-info/10 text-info",
  pro: "border-pro/25 bg-pro/10 text-pro",
  coral: "border-coral-500/30 bg-coral-500/10 text-primary",
  mute: "border-line bg-surface3 text-mute",
};

export const toneText: Record<Tone, string> = {
  ok: "text-ok",
  warn: "text-warn",
  bad: "text-bad",
  info: "text-info",
  pro: "text-pro",
  coral: "text-primary",
  mute: "text-mute",
};

export const toneDot: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  bad: "bg-bad",
  info: "bg-info",
  pro: "bg-pro",
  coral: "bg-primary",
  mute: "bg-mute",
};

export const toneTile: Record<Tone, string> = {
  ok: "bg-ok/10 text-ok",
  warn: "bg-warn/10 text-warn",
  bad: "bg-bad/10 text-bad",
  info: "bg-info/10 text-info",
  pro: "bg-pro/10 text-pro",
  coral: "bg-coral-500/10 text-primary",
  mute: "bg-surface3 text-mute",
};
