import { useEffect, useRef, useState } from "react";

const BEFORE_MS = 350, SHOWN_MS = 1900;
const LATE_MS = 1000;
export const REACTION_MS = BEFORE_MS + SHOWN_MS;

// Whether to be looking at the reaction to line `said` right now. Each one is shown once, for a moment,
// while the words stay up. It never pulls the camera away from somebody writing, or
// long after they've been asked for something.
export function useReaction(said: string | null, reacts: boolean, asked: boolean, writing: boolean): boolean {
  const seen = useRef(new Set<string>());
  const now = useRef({ asked, writing, since: 0 });
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => { now.current.since = performance.now(); }, [said]);
  useEffect(() => { Object.assign(now.current, { asked, writing }); }, [asked, writing]);
  useEffect(() => {
    if (!said || !reacts || seen.current.has(said)) return;
    if (now.current.asked && performance.now() - now.current.since > LATE_MS) {
      seen.current.add(said);
      return;
    }
    const start = setTimeout(() => {
      seen.current.add(said);
      if (!now.current.writing) setActive(said);
    }, BEFORE_MS);
    const end = setTimeout(() => setActive(null), REACTION_MS);
    return () => { clearTimeout(start); clearTimeout(end); };
  }, [said, reacts]);
  return said !== null && active === said && !writing;
}
