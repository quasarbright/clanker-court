import { useEffect, useRef, useState } from "react";

const BEFORE_MS = 350, SHOWN_MS = 1900;
export const REACTION_MS = BEFORE_MS + SHOWN_MS;

// Whether to be looking at the reaction to line `id` right now. Each one is shown once, for a moment,
// while the words stay up. A reaction that comes in after the player has moved on is never shown.
export function useReaction(id: string | null): boolean {
  const seen = useRef(new Set<string>());
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (!id || seen.current.has(id)) return;
    const start = setTimeout(() => { seen.current.add(id); setActive(id); }, BEFORE_MS);
    const end = setTimeout(() => setActive(null), BEFORE_MS + SHOWN_MS);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [id]);
  return id !== null && active === id;
}
