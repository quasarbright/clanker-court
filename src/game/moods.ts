import type { Side, TranscriptEntry, TrialState } from "./types";
import { opposite } from "./engine";
import { sideForRole, speakerLabel } from "./types";

// Which expressions each seat may have, and how often. An AI picks from these after every spoken
// line (src/agents/faces.ts), from the words alone, and everything it picks goes through here.

export type Mood = "calm" | "firm" | "annoyed" | "sad" | "scared" | "surprised" | "pleased" | "confused" | "thinking";

export interface Faces {
  speaker?: Mood; // the witness giving this answer
  witness?: Mood; // the witness hearing this question
  // At most one of these per line: the camera cuts to them for a moment.
  judge?: Mood;
  lawyer?: { side: Side; mood: Mood };
  jury?: Mood;
}

export interface Cast {
  speaker?: Mood[];
  witness?: Mood[];
  judge?: Mood[];
  lawyer?: Mood[];
  jury?: Mood[];
}

// Nobody on the stand can look nervous, shifty, smug or ashamed: players read faces for clues, and
// those would say more than the words do. The defendant's list leaves out more, for the same reason.
const TESTIFYING: Mood[] = ["calm", "firm", "annoyed", "sad", "scared", "surprised", "pleased", "confused"];
const DEFENDANT_TESTIFYING: Mood[] = ["calm", "firm", "sad", "surprised", "confused"];
const LISTENING: Mood[] = ["calm", "annoyed", "surprised", "confused"];
const DEFENDANT_LISTENING: Mood[] = ["calm", "surprised", "confused"];
const JURY: Mood[] = ["surprised", "confused", "sad", "pleased", "thinking"];
// The judge and the lawyer the AI plays are professionals.
const PROFESSIONAL: Mood[] = ["surprised", "confused", "annoyed"];

// How many spoken lines have to pass before the same seat reacts again.
export const REST = { judge: 12, lawyer: 8, jury: 3 };

const isSpoken = (e: TranscriptEntry) => ["opening", "closing", "question", "answer"].includes(e.kind);

type Room = Pick<TrialState, "playerRole" | "multiplayerRole" | "caseFile" | "transcript">;

// The side of the lawyer the AI plays. A person's face is never chosen for them.
const aiSide = (s: Room): Side | null => (s.multiplayerRole ? null : opposite(sideForRole(s.playerRole)));

// Who may react to this line. Null means nobody does, so there's nothing to ask the AI.
export function castFor(e: TranscriptEntry, s: Room): Cast | null {
  if (!isSpoken(e)) return null;
  const ai = aiSide(s), aiSpeaks = ai !== null && e.speaker === speakerLabel(ai);
  const onTrial = e.at?.witnessId === s.caseFile?.defendant.id;
  const cast: Cast = {};
  if (e.kind === "answer") cast.speaker = onTrial ? DEFENDANT_TESTIFYING : TESTIFYING;
  if (e.kind === "question") cast.witness = onTrial ? DEFENDANT_LISTENING : LISTENING;
  if (aiSpeaks && e.kind === "question") return cast;
  if (rested(s.transcript, e, "jury")) cast.jury = JURY;
  if (aiSpeaks) return cast;
  if (rested(s.transcript, e, "judge")) cast.judge = PROFESSIONAL;
  if (ai && rested(s.transcript, e, "lawyer")) cast.lawyer = PROFESSIONAL;
  return cast;
}

function rested(transcript: TranscriptEntry[], e: TranscriptEntry, seat: keyof typeof REST): boolean {
  const at = transcript.findIndex((x) => x.id === e.id);
  const before = (at < 0 ? transcript : transcript.slice(0, at)).filter(isSpoken);
  return before.slice(-REST[seat]).every((x) => !x.faces?.[seat]);
}

// Turns the AI's reply into faces, dropping anything that isn't on that seat's list.
export function readFaces(raw: unknown, cast: Cast, s: Room): Faces {
  const said = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = (seat: keyof Cast) => cast[seat]?.find((m) => m === said[seat]);
  const faces: Faces = {};
  const speaker = pick("speaker"), witness = pick("witness");
  if (speaker) faces.speaker = speaker;
  if (witness) faces.witness = witness;
  const shocking = said.outrageous === true, side = aiSide(s);
  const judge = shocking && pick("judge"), lawyer = shocking && pick("lawyer"), jury = pick("jury");
  if (judge) faces.judge = judge;
  else if (lawyer && side) faces.lawyer = { side, mood: lawyer };
  else if (jury) faces.jury = jury;
  return faces;
}
