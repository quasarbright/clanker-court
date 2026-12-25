import { create } from "zustand";
import type {
  Examination,
  ObjectionDecision,
  Role,
  Side,
  TranscriptEntry,
  TrialState,
} from "../game/types";
import { MAX_QUESTIONS_PER_EXAM, sideForRole, speakerLabel } from "../game/types";
import {
  advanceExam,
  appendStatement,
  beginExam,
  callerForPhase,
  contextOf,
  endStage,
  entry,
  opposite,
  playerInput,
  remainingWitnesses,
  restSide,
} from "../game/engine";
import { generateStory } from "../agents/storyGenerator";
import { buildAllBriefs } from "../agents/poiBuilder";
import { buildCaseFile } from "../agents/police";
import { buildPersonas } from "../agents/court";
import { counselObjection, counselQuestion, counselStatement } from "../agents/counsel";
import { judgeRuling } from "../agents/judge";
import { witnessAnswer } from "../agents/witness";
import { juryVerdict } from "../agents/jury";
import { pickFaces } from "../agents/faces";
import { castFor, readFaces } from "../game/moods";
import type { Faces } from "../game/moods";
import { SETUP_STEPS } from "../game/setup";
import { objectionLabel } from "../game/objections";
import { errorForGuest } from "../llm/openrouter";
import { createRoom, joinRoom } from "../multiplayer/peer";

interface GameStore extends TrialState {
  // Multiplayer extras (not part of TrialState broadcast)
  multiplayerSend: null | ((msg: object) => void);
  roomCode: string | null;
  guestConnected: boolean;
  opponentLeft: boolean; // a two-player game that can't go on
  pendingPrompt: null; // unused, kept for reset symmetry

  setRole: (role: Role) => void;
  generateCase: (prompt?: string) => Promise<void>;
  startTrial: () => Promise<void>;
  submitStatement: (text: string) => Promise<void>;
  pickWitness: (witnessId: string) => Promise<void>;
  restAsCaller: () => Promise<void>;
  askQuestion: (text: string) => Promise<void>;
  noFurtherQuestions: () => Promise<void>;
  submitObjection: (reason: string | null) => Promise<void>;
  reset: () => void;
  dismissError: () => void;
  retry: () => Promise<void>;
  hostGame: (role: Role) => Promise<void>;
  joinGame: (roomCode: string) => Promise<void>;
  setReady: () => void;
}

const initial: TrialState = {
  phase: "setup",
  playerRole: "defense",
  multiplayerRole: null,
  hostReady: false,
  guestReady: false,
  trueStory: null,
  briefs: [],
  caseFile: null,
  personas: null,
  looks: {},
  transcript: [],
  calledWitnessIds: [],
  exam: null,
  verdict: null,
  busy: false,
  busyLabel: "",
  error: null,
};

// Extract only serializable TrialState fields for broadcast. The guest is a player, so the
// truth stays on the host until the verdict is in, and the witnesses' briefs never leave it.
function toTrialState(s: TrialState): TrialState {
  return {
    phase: s.phase,
    playerRole: s.playerRole,
    multiplayerRole: s.multiplayerRole,
    hostReady: s.hostReady,
    guestReady: s.guestReady,
    trueStory: s.verdict ? s.trueStory : null,
    briefs: [],
    caseFile: s.caseFile,
    personas: s.personas,
    looks: s.looks,
    transcript: s.transcript,
    calledWitnessIds: s.calledWitnessIds,
    exam: s.exam,
    verdict: s.verdict,
    busy: s.busy,
    busyLabel: s.busyLabel,
    error: errorForGuest(s.error),
  };
}

// The judge often opens with the ruling again ("Overruled. The witness may answer.").
function withoutRuling(explanation: string): string {
  const rest = (explanation ?? "").replace(/^\s*(objection\s+)?(is\s+)?(sustained|overruled)\s*[.,;:!—-]+\s*/i, "");
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

// Counts the games started in this tab. An AI reply that comes back after the player has left its
// game must not land in the next one.
let game = 0;
class LeftGame extends Error {}
async function live<T>(work: Promise<T>): Promise<T> {
  const mine = game;
  try {
    const out = await work;
    if (mine === game) return out;
  } catch (e) {
    if (mine === game) throw e;
  }
  throw new LeftGame();
}

// An answer waits this long for its face, then goes out with the everyday one.
const FACE_WAIT_MS = 2500;
// Faces are a nicety, so after a failed call they stay out of the way of the calls the trial needs.
const FACE_PAUSE_MS = 60_000;
let facesPausedUntil = 0;

// Subscription cleanup for host broadcast.
let broadcastUnsub: (() => void) | null = null;
// Peer destroy handle for cleanup on reset.
let peerDestroy: (() => void) | null = null;

export const useGame = create<GameStore>((set, get) => {
  // Helpers ----------------------------------------------------------------

  const me = (): Side => sideForRole(get().playerRole);
  const npcSide = (): Side => opposite(me());

  const npcCtx = () => ({
    caseFile: get().caseFile!,
    persona: get().personas!.opposingCounsel,
    side: npcSide(),
  });

  const recentEntries = (n = 6) => get().transcript.slice(-n);

  // The expressions for a line. Never throws: without an answer everyone keeps their everyday face.
  async function facesFor(line: TranscriptEntry): Promise<Faces | null> {
    const s = get(), cast = castFor(line, s);
    if (!cast || Date.now() < facesPausedUntil) return null;
    try {
      const before = s.transcript.filter((e) => e.id !== line.id && e.kind !== "system").slice(-3);
      return readFaces(await live(pickFaces(line, before, cast)), cast, s);
    } catch (e) {
      if (!(e instanceof LeftGame)) facesPausedUntil = Date.now() + FACE_PAUSE_MS;
      return null;
    }
  }

  function addFaces(id: string, faces: Faces | null) {
    if (faces) set({ transcript: get().transcript.map((e) => (e.id === id ? { ...e, faces } : e)) });
  }

  // Let the room react to the line just said. The trial goes on meanwhile.
  function react() {
    const line = get().transcript[get().transcript.length - 1];
    void facesFor(line).then((f) => addFaces(line.id, f));
  }

  function withError<T>(fn: () => Promise<T>): Promise<T | void> {
    return fn().catch((e) => {
      if (e instanceof LeftGame) return;
      const msg = (e as Error).message || "Something went wrong. Please try again.";
      set({ error: msg, busy: false, busyLabel: "" });
    });
  }

  // The other player is gone, so whatever was running stops here. After the verdict it no longer matters.
  function opponentGone() {
    if (get().verdict) return;
    game++;
    peerDestroy?.();
    peerDestroy = null;
    set({ opponentLeft: true, busy: false, busyLabel: "" });
  }

  // Send action to host (guest only).
  function sendToHost(name: string, payload: object = {}) {
    get().multiplayerSend!({ type: "action", name, payload });
  }

  // Take the next step on a question whose objection decision is in: the judge's ruling if
  // there's one to make, then the witness's answer (or the question being struck). State only
  // changes after a call succeeds, so a failed step can simply be run again.
  async function resolveQuestion(exam: Examination, decision: ObjectionDecision) {
    const s = get();

    if (decision.reason && decision.sustained == null) {
      set({ busy: true, busyLabel: "The judge is ruling..." });
      const ruling = await live(judgeRuling(
        s.caseFile!,
        s.personas!.judge,
        exam.stage,
        exam.pendingQuestion!,
        decision.reason,
        exam.directSummary,
      ));
      set({
        exam: { ...exam, decision: { ...decision, sustained: !!ruling.sustained } },
        transcript: [
          ...get().transcript,
          entry(
            "ruling",
            "Judge",
            `${ruling.sustained ? "Sustained" : "Overruled"}. ${withoutRuling(ruling.explanation)}`.trim(),
            { at: contextOf(exam), outcome: ruling.sustained ? "sustained" : "overruled" },
          ),
        ],
      });
      return;
    }

    let outcome: TranscriptEntry;
    if (decision.sustained) {
      outcome = entry(
        "system",
        "Court",
        `The question is struck, and it still counts as one of the ${exam.examiner}'s ${MAX_QUESTIONS_PER_EXAM}.`,
        { at: contextOf(exam) },
      );
    } else {
      set({ busy: true, busyLabel: `${exam.witnessName} is answering...` });
      const brief = s.briefs.find((b) => b.poiId === exam.witnessId)!;
      const answer = await live(witnessAnswer(brief, exam.pendingQuestion!, recentEntries()));
      const line = outcome = entry("answer", exam.witnessName, answer, { at: contextOf(exam) });
      const picking = facesFor(line);
      const faces = await live(Promise.race([picking, new Promise<"late">((r) => setTimeout(r, FACE_WAIT_MS, "late"))]));
      if (faces === "late") {
        // Their own face stays as it was, but the room can still react.
        void picking.then((f) => addFaces(line.id, f && { ...f, speaker: undefined }));
      } else if (faces) outcome = { ...line, faces };
    }

    const transcript = [...get().transcript, outcome];
    const updatedExam = {
      ...exam,
      questionCount: exam.questionCount + 1,
      directSummary:
        exam.stage === "direct"
          ? [...exam.directSummary, exam.pendingQuestion!]
          : exam.directSummary,
    };
    const adv = advanceExam({ ...get(), transcript, exam: updatedExam }, updatedExam);
    set({ transcript, busy: false, busyLabel: "", ...adv });
  }

  // Record the opposing lawyer's decision on the pending question. run() takes it from there.
  function decideObjection(reason: string | null) {
    const exam = get().exam!;
    set({
      exam: { ...exam, decision: { reason, sustained: null } },
      transcript: reason
        ? [
            ...get().transcript,
            entry(
              "objection",
              speakerLabel(opposite(exam.examiner)),
              `Objection. ${objectionLabel(reason)}.`,
              { at: contextOf(exam) },
            ),
          ]
        : get().transcript,
    });
  }

  // Perform one automatic (NPC / auto) step based on current state.
  async function autoStep(): Promise<boolean> {
    const s = get();

    if (s.phase === "verdict") {
      if (s.verdict) return true;
      set({ busy: true, busyLabel: "The jury is deliberating..." });
      const v = await live(juryVerdict(s.personas!.jury, s.transcript));
      set({
        verdict: v,
        transcript: [
          ...get().transcript,
          entry(
            "verdict",
            "Jury",
            `We find the defendant ${v.guilty ? "guilty" : "not guilty"}. ${v.rationale}`,
            { outcome: v.guilty ? "guilty" : "notGuilty" },
          ),
        ],
        busy: false,
        busyLabel: "",
      });
      return true;
    }

    if (s.phase === "prosecutionOpening" || s.phase === "defenseOpening") {
      const side: Side = s.phase === "prosecutionOpening" ? "prosecution" : "defense";
      set({ busy: true, busyLabel: `${speakerLabel(side)} is giving an opening...` });
      const text = await live(counselStatement(npcCtx(), "opening", s.transcript));
      set({ busy: false, busyLabel: "", ...appendStatement(get(), side, "opening", text) });
      react();
      return false;
    }
    if (s.phase === "prosecutionClosing" || s.phase === "defenseClosing") {
      const side: Side = s.phase === "prosecutionClosing" ? "prosecution" : "defense";
      set({ busy: true, busyLabel: `${speakerLabel(side)} is giving a closing...` });
      const text = await live(counselStatement(npcCtx(), "closing", s.transcript));
      set({ busy: false, busyLabel: "", ...appendStatement(get(), side, "closing", text) });
      react();
      return false;
    }

    const caller = callerForPhase(s.phase);
    if (caller) {
      const exam = s.exam;
      if (!exam) {
        const rem = remainingWitnesses(s);
        if (rem.length === 0) {
          set(restSide(s));
        } else {
          set(beginExam(s, rem[0].id));
        }
        return false;
      }
      if (exam.pendingQuestion == null) {
        set({ busy: true, busyLabel: `${speakerLabel(exam.examiner)} is questioning...` });
        const res = await live(counselQuestion(
          npcCtx(),
          exam.stage,
          exam.witnessName,
          s.transcript,
          exam.questionCount,
        ));
        if (res.question == null) {
          set({ busy: false, busyLabel: "", ...endStage(get(), exam) });
        } else {
          set({
            busy: false,
            busyLabel: "",
            exam: { ...exam, pendingQuestion: res.question },
            transcript: [
              ...get().transcript,
              entry("question", speakerLabel(exam.examiner), res.question, { at: contextOf(exam) }),
            ],
          });
          react();
        }
        return false;
      }
      if (exam.decision) {
        await resolveQuestion(exam, exam.decision);
        return false;
      }
      set({ busy: true, busyLabel: `${speakerLabel(opposite(exam.examiner))} is considering an objection...` });
      const dec = await live(counselObjection(npcCtx(), exam.stage, exam.pendingQuestion, s.transcript));
      decideObjection(dec.object ? dec.reason : null);
      return false;
    }

    return true;
  }

  // Returns true if either human player needs to act right now.
  function anyHumanInputNeeded(s: TrialState): boolean {
    if (playerInput(s)) return true;
    // In multiplayer the guest is also a human — check their perspective too.
    if (s.multiplayerRole === "host") {
      const guestRole: Role = s.playerRole === "prosecutor" ? "defense" : "prosecutor";
      if (playerInput({ ...s, playerRole: guestRole })) return true;
    }
    return false;
  }

  async function run() {
    // Guests never drive the engine — the host does.
    if (get().multiplayerRole === "guest") return;
    for (let i = 0; i < 500; i++) {
      const s = get();
      if (s.error) return;
      if (anyHumanInputNeeded(s)) return;
      const done = await autoStep();
      if (get().error) return;
      if (done) return;
    }
  }

  // Dispatch a guest action message on the host side.
  function handleGuestAction(msg: { name: string; payload: Record<string, unknown> }) {
    const store = get();
    switch (msg.name) {
      case "setReady": {
        set({ guestReady: true });
        if (get().hostReady) get().startTrial();
        break;
      }
      case "submitStatement": store.submitStatement(msg.payload.text as string); break;
      case "pickWitness": store.pickWitness(msg.payload.witnessId as string); break;
      case "restAsCaller": store.restAsCaller(); break;
      case "askQuestion": store.askQuestion(msg.payload.text as string); break;
      case "noFurtherQuestions": store.noFurtherQuestions(); break;
      case "retry": store.retry(); break;
      case "submitObjection": store.submitObjection(msg.payload.reason as string | null); break;
    }
  }

  // Public actions ---------------------------------------------------------

  return {
    ...initial,
    multiplayerSend: null,
    roomCode: null,
    guestConnected: false,
    opponentLeft: false,
    pendingPrompt: null,

    setRole: (role) => set({ playerRole: role }),

    hostGame: (role: Role) =>
      withError(async () => {
        const mine = game;
        set({ playerRole: role, multiplayerRole: "host", busy: true, busyLabel: "Creating room...", error: null });
        const room = createRoom(
          (send) => {
            // Guest connected
            const guestRole: Role = role === "prosecutor" ? "defense" : "prosecutor";
            send({ type: "init", guestRole });
            send({ type: "stateUpdate", state: toTrialState(get()) });
            set({ multiplayerSend: send, guestConnected: true, busy: false, busyLabel: "" });
          },
          (msg) => {
            const m = msg as { type: string; name: string; payload: Record<string, unknown> };
            if (m.type === "action" && mine === game) handleGuestAction(m);
          },
          () => { if (mine === game) opponentGone(); },
        );
        room.then((r) => { if (mine !== game) r.destroy(); }).catch(() => {});
        const handle = await live(room.catch(() => {
          if (mine === game) set({ multiplayerRole: null });
          throw new Error("Couldn't create a room. Check your connection and try again.");
        }));
        peerDestroy = handle.destroy;

        // Auto-broadcast every state change to guest.
        broadcastUnsub = useGame.subscribe((state) => {
          if (state.multiplayerRole === "host" && state.multiplayerSend) {
            state.multiplayerSend({ type: "stateUpdate", state: toTrialState(state) });
          }
        });

        set({ roomCode: handle.roomCode, busy: false, busyLabel: "" });
      }) as Promise<void>,

    joinGame: (roomCode: string) =>
      withError(async () => {
        set({ multiplayerRole: "guest", busy: true, busyLabel: "Connecting to host...", error: null });
        const mine = game;
        const room = joinRoom(roomCode, (msg) => {
          if (mine !== game) return;
          const m = msg as { type: string; guestRole?: Role; state?: TrialState };
          if (m.type === "init" && m.guestRole) {
            set({ playerRole: m.guestRole, busyLabel: "Waiting for host to start..." });
          } else if (m.type === "stateUpdate" && m.state) {
            const myRole = get().playerRole;
            set({
              ...m.state,
              playerRole: myRole,
              multiplayerRole: "guest",
              multiplayerSend: get().multiplayerSend,
            });
          }
        }, () => { if (mine === game) opponentGone(); });
        room.then((r) => { if (mine !== game) r.destroy(); }).catch(() => {});
        const handle = await live(room);
        peerDestroy = handle.destroy;
        set({ multiplayerSend: handle.send });
      }) as Promise<void>,

    generateCase: (prompt?: string) =>
      withError(async () => {
        set({ busy: true, busyLabel: SETUP_STEPS[0], error: null });
        const story = await live(generateStory(prompt));
        set({ trueStory: story, busyLabel: SETUP_STEPS[1] });
        const briefs = await live(buildAllBriefs(story));
        set({ briefs, busyLabel: SETUP_STEPS[2] });
        const caseFile = await live(buildCaseFile(story));
        set({ caseFile, busyLabel: SETUP_STEPS[3] });
        const { personas, looks } = await live(buildPersonas(caseFile, get().playerRole));
        set({ personas, looks, phase: "caseFile", busy: false, busyLabel: "" });
      }) as Promise<void>,

    startTrial: () =>
      withError(async () => {
        set({ phase: "prosecutionOpening" });
        await run();
      }) as Promise<void>,

    submitStatement: (text) =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("submitStatement", { text });
          return;
        }
        const s = get();
        // The speaker comes from the phase: on the host this also runs for the guest's statements.
        const side: Side = s.phase.startsWith("prosecution") ? "prosecution" : "defense";
        const kind = s.phase.includes("Closing") ? "closing" : "opening";
        set(appendStatement(s, side, kind, text.trim()));
        react();
        await run();
      }) as Promise<void>,

    pickWitness: (witnessId) =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("pickWitness", { witnessId });
          return;
        }
        set(beginExam(get(), witnessId));
        await run();
      }) as Promise<void>,

    restAsCaller: () =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("restAsCaller");
          return;
        }
        set(restSide(get()));
        await run();
      }) as Promise<void>,

    askQuestion: (text) =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("askQuestion", { text });
          return;
        }
        const s = get();
        const exam = s.exam!;
        set({
          exam: { ...exam, pendingQuestion: text.trim() },
          transcript: [
            ...s.transcript,
            entry("question", speakerLabel(exam.examiner), text.trim(), { at: contextOf(exam) }),
          ],
        });
        react();
        await run();
      }) as Promise<void>,

    noFurtherQuestions: () =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("noFurtherQuestions");
          return;
        }
        const s = get();
        set(endStage(s, s.exam!));
        await run();
      }) as Promise<void>,

    submitObjection: (reason) =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("submitObjection", { reason });
          return;
        }
        decideObjection(reason);
        await run();
      }) as Promise<void>,

    setReady: () => {
      if (get().multiplayerRole === "guest") {
        sendToHost("setReady");
        set({ guestReady: true });
        return;
      }
      // Host
      set({ hostReady: true });
      if (get().guestReady) get().startTrial();
    },

    reset: () => {
      game++;
      broadcastUnsub?.();
      broadcastUnsub = null;
      peerDestroy?.();
      peerDestroy = null;
      set({ ...initial, multiplayerSend: null, roomCode: null, guestConnected: false, opponentLeft: false, pendingPrompt: null });
    },

    dismissError: () => set({ error: null }),

    // Resume the trial at the step whose AI call failed.
    retry: () =>
      withError(async () => {
        if (get().multiplayerRole === "guest") {
          sendToHost("retry");
          return;
        }
        // Both players can press it, so ignore a second press.
        if (!get().error || get().busy) return;
        set({ error: null });
        await run();
      }) as Promise<void>,
  };
});
