import type { TrueStory } from "./types";

// Words that only make sense from someone who knows how the case ends.
const SPOILER =
  /\b(perpetrator|culprit|mastermind|framed|framing|scapegoat|wrongly accused|falsely accused|(real|true|actual) (killer|murderer|thief|criminal|arsonist|poisoner|attacker|forger|saboteur)|secretly|who (did it|actually did)|is (guilty|innocent))\b/i;

// Keeps only the job or relationship a role starts with, since the truth creeps in after it:
// "Heir to Varga Holdings and the driver of the black Audi" becomes "Heir to Varga Holdings".
function cleanRole(role: string): string {
  const first = role.split(/\s*[,;(.]\s+|\s+[-–—]\s+|\s+(?:and (?:the|a|an|was|is)|who|whose|that|but)\s+/)[0].trim();
  return first && !SPOILER.test(first) ? first : "Connected to the case";
}

function cleanSentences(text: string): string {
  if (!SPOILER.test(text)) return text;
  return text.split(/(?<=[.!?])\s+/).filter((s) => !SPOILER.test(s)).join(" ") || "No further details.";
}

// The story's author knows the truth, and these fields are read by both lawyers, so they are
// checked here before anything else in the game sees them.
export function cleanPublicFields(story: TrueStory): TrueStory {
  return {
    ...story,
    publicRecord: (story.publicRecord ?? []).filter((fact) => !SPOILER.test(fact)),
    evidence: (story.evidence ?? []).map((e) => ({ ...e, description: cleanSentences(e.description ?? "") })),
    pois: story.pois.map((p) => ({ ...p, role: cleanRole(p.role ?? "") })),
  };
}
