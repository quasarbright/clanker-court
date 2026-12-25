import type { Side, TranscriptEntry, TrialState } from "../game/types";
import { callerForPhase, playerInput } from "../game/engine";
import { listeningFace, talkingFace } from "./characters";
import type { FaceName, Pose } from "./characters";

// The trial's director: turns what's happening into a camera view, faces and poses.
// Everything here is decided from words the player has seen, and the faces an AI picked from those same
// words (src/game/moods.ts). It never gets the hidden story, so a face can't give anything away.

export type Lawyer = "prosecutor" | "defense";
export type Seat = "judge" | "witness" | "defendant" | "jury" | Lawyer;
export type View = "wide" | "judge" | "witness" | "jury" | "statement" | "address" | "exam" | Lawyer;

export interface Shot {
  view: View;
  narrowView?: View; // used when the picture is too narrow for `view`
  witnessId: string | null; // who's on the stand
  examiner: Lawyer | null; // which lawyer is up at the stand, questioning the witness
  addressing: Lawyer | null; // which lawyer is out on the floor, talking to the jury
  faces: Partial<Record<Seat, FaceName>>;
  poses: Partial<Record<Lawyer, Pose>>;
  talking: Seat | null;
  gavel?: boolean;
  foremanStands?: boolean;
  jurorFaces?: Record<number, FaceName>; // by seat, for the ones reacting
  juryTalks?: boolean; // the jurors turn to each other
}

const lawyerFor = (side: Side): Lawyer => (side === "prosecution" ? "prosecutor" : "defense");

const base = (witnessId: string | null, examiner?: Side): Omit<Shot, "view"> => ({
  witnessId, examiner: examiner ? lawyerFor(examiner) : null, addressing: null, faces: {}, poses: {}, talking: null,
});

export function lawyerNamed(speaker: string): Lawyer | null {
  return speaker === "Prosecutor" ? "prosecutor" : speaker === "Defense" ? "defense" : null;
}

// Statements run over several pages. Mostly we see the lawyer and the jury together, with the
// lawyer's face up close every other page.
const statementView = (page: number): View => (page % 2 ? "address" : "statement");

// `heard` is when the words are all out, so nobody reacts to something the player hasn't read yet.
export function shotForEntry(e: TranscriptEntry, page: number, { heard = false, playerAsksNext = false } = {}): Shot {
  const shot = shotForLine(e, page);
  if (heard && e.kind === "question" && e.faces?.witness) shot.faces.witness = listeningFace(e.faces.witness);
  // The witness keeps the look they answered with.
  return playerAsksNext && shot.view === "witness" ? { ...shot, view: "exam" } : shot;
}

function shotForLine(e: TranscriptEntry, page: number): Shot {
  const id = e.at?.witnessId ?? null, examiner = e.at?.examiner;
  const lawyer = lawyerNamed(e.speaker);
  switch (e.kind) {
    case "opening":
    case "closing":
      return {
        ...base(null), view: statementView(page), narrowView: "address", addressing: lawyer,
        faces: { [lawyer!]: "talk" }, talking: lawyer,
      };
    case "question":
      return {
        ...base(id, examiner), view: "exam", faces: { [lawyer!]: "talk" }, talking: lawyer,
      };
    case "objection":
      return {
        ...base(id, examiner), view: lawyer!, faces: { [lawyer!]: "shout" }, poses: { [lawyer!]: "point" },
      };
    case "ruling":
      return { ...base(id, examiner), view: "judge", faces: { judge: "talk" }, talking: "judge", gavel: true };
    case "answer":
      return {
        ...base(id, examiner), view: "witness", talking: "witness",
        faces: { witness: talkingFace(e.faces?.speaker ?? "calm") },
      };
    case "verdict":
      return { ...base(null), view: "jury", faces: { jury: "talk" }, talking: "jury", foremanStands: true };
    default:
      // The other lawyer walks up as the cross-examination begins.
      return id && e.at?.moment !== "excused"
        ? { ...base(id, examiner), view: e.at?.moment === "cross" ? "exam" : "witness" }
        : { ...base(null), view: "wide" };
  }
}

const JURORS = 8;
// Two jurors, picked by the line itself, so both players in a two-player game see the same two.
function twoJurors(id: string): [number, number] {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  const a = n % JURORS;
  return [a, (a + 1 + ((n >>> 8) % (JURORS - 1))) % JURORS];
}

// A quick look at somebody reacting to the line that was just said. Null when nobody does.
export function shotForReaction(e: TranscriptEntry): Shot | null {
  const { judge, lawyer, jury } = e.faces ?? {};
  const shot = base(e.at?.witnessId ?? null, e.at?.examiner);
  if (judge) return { ...shot, view: "judge", faces: { judge: listeningFace(judge) } };
  if (lawyer) {
    const who = lawyerFor(lawyer.side);
    // The one asking isn't at their table.
    return { ...shot, view: shot.examiner === who ? "exam" : who, faces: { [who]: listeningFace(lawyer.mood) } };
  }
  if (jury) return { ...shot, view: "jury", jurorFaces: Object.fromEntries(twoJurors(e.id).map((i) => [i, listeningFace(jury)])) };
  return null;
}

// Which lawyers are played by people: yours, and the other one too in a two-player game.
export function humanLawyers(s: Pick<TrialState, "playerRole" | "multiplayerRole">): Record<Lawyer, boolean> {
  const two = s.multiplayerRole != null;
  return { prosecutor: two || s.playerRole === "prosecutor", defense: two || s.playerRole === "defense" };
}

// Who everyone is waiting for.
export type Waiting = Pick<TrialState, "phase" | "exam" | "playerRole" | "transcript">;
export function waitingFor(s: Waiting): Seat | null {
  if (s.phase === "verdict") return "jury";
  if (s.phase.startsWith("prosecution") && !callerForPhase(s.phase)) return "prosecutor";
  if (s.phase.startsWith("defense") && !callerForPhase(s.phase)) return "defense";
  if (!s.exam) return callerForPhase(s.phase) ? lawyerFor(callerForPhase(s.phase)!) : null;
  if (s.exam.pendingQuestion == null) return lawyerFor(s.exam.examiner);
  if (!s.exam.decision) return s.exam.examiner === "prosecution" ? "defense" : "prosecutor";
  return s.exam.decision.reason && s.exam.decision.sustained == null ? "judge" : "witness";
}

export function shotForWaiting(s: Waiting, opening: boolean): Shot {
  const who = waitingFor(s);
  const id = s.exam?.witnessId ?? null, examiner = s.exam?.examiner;
  if (!who || opening) return { ...base(id, examiner), view: "wide" };
  if (who === "jury") return { ...base(null), view: "jury", juryTalks: true };
  const asking = examiner && who === lawyerFor(examiner);
  const shot = base(id, examiner);
  if (who === "witness" || who === "defendant") {
    // Still looking the way the question made them look, or working out what to say.
    const mood = s.transcript.findLast((e) => e.kind === "question")?.faces?.witness ?? "calm";
    return { ...shot, view: "witness", faces: { witness: mood === "calm" ? "think" : listeningFace(mood) } };
  }
  return { ...shot, view: asking ? "exam" : who }; // the judge and the lawyers keep a straight face
}

// The player is choosing or writing, with no line on screen.
export function shotForPrompt(s: TrialState): Shot {
  const p = playerInput(s);
  const me: Lawyer = s.playerRole === "prosecutor" ? "prosecutor" : "defense";
  if (p?.kind === "opening" || p?.kind === "closing") {
    return { ...base(null), view: "statement", narrowView: "address", addressing: me };
  }
  return s.exam ? { ...base(s.exam.witnessId, s.exam.examiner), view: "exam" } : { ...base(null), view: "wide" };
}
