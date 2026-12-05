import { useEffect, useRef } from "react";
import { toast } from "sonner";

/** Shows one toast per tool when the catalog reports a newer version. */
export function ToolUpdateNotifier() {
  const seen = useRef<Set<string>>(new Set());

  useEffect(
    () =>
      window.lair.updates.onState((state) => {
        if (!state.ok || state.updates.length === 0) return;
        const updates = state.updates.filter((item) => item.kind === "update");
        const available = state.updates.filter((item) => item.kind === "available");
        for (const item of updates) {
          const key = `update:${item.package}:${item.latest}`;
          if (seen.current.has(key)) continue;
          seen.current.add(key);
          toast.info(`${item.package} ${item.current} → ${item.latest} available.`);
        }
        if (available.length > 0 && !seen.current.has("available")) {
          seen.current.add("available");
          toast.info(
            `${available.length} recommended tools available: ${available
              .map((item) => item.package)
              .join(", ")}.`,
          );
        }
      }),
    [],
  );

  return null;
}
