import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useGame } from "../store/gameStore";
import { useDrafts } from "../store/drafts";
import { playerInput, remainingWitnesses } from "../game/engine";
import type { PlayerPrompt } from "../game/engine";
import { objectionsForStage } from "../game/objections";
import type { ExamStage, TranscriptEntry } from "../game/types";
import { MAX_QUESTIONS_PER_EXAM, sideForRole, speakerLabel } from "../game/types";
import { humanLawyers, shotForEntry, shotForPrompt, shotForReaction, shotForWaiting, waitingFor } from "../courtroom/direct";
import { Courtroom } from "./Courtroom";
import { TranscriptModal } from "./TranscriptModal";
import { usePlayback } from "./usePlayback";
import { useReaction } from "./useReaction";
import { SoundButton } from "./SoundButton";
import { useTrialSound } from "../sound/useTrialSound";
import { useFreeFrame, useScreen } from "./useLayout";
import type { Layout } from "./useLayout";

// How many letters fit on one page of the text box. A question the player may object to gets more
// room, so they can see all of it while they decide.
const CAPACITY: Record<Layout, { line: number; question: number }> = {
  wide: { line: 320, question: 420 },
  narrow: { line: 190, question: 300 },
  side: { line: 260, question: 340 },
};

const BIG_WORD = { sustained: "Sustained", overruled: "Overruled", guilty: "Guilty", notGuilty: "Not Guilty" };

function subtitle(e: TranscriptEntry, narrow: boolean): string {
  if (e.kind === "opening") return "Opening statement";
  if (e.kind === "closing") return "Closing statement";
  if (e.kind === "verdict") return "The verdict";
  const at = e.at;
  if (!at || at.moment) return "";
  const stage = at.stage === "direct" ? "Direct examination" : "Cross-examination";
  const who = narrow || e.speaker === at.witnessName ? "" : ` of ${at.witnessName}`;
  return `${stage}${who}, question ${at.question} of ${MAX_QUESTIONS_PER_EXAM}`;
}

// ---- Controls ----

// Keeps a press meant for the last thing on screen from landing on whatever replaced it.
function Controls({ kind, children }: { kind: string; children: ReactNode }) {
  const shown = useRef(0);
  useEffect(() => { shown.current = performance.now(); }, []);
  return (
    <div
      className={`ctl ctl-${kind}`}
      onClickCapture={(e) => {
        if (performance.now() - shown.current < 300) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      {children}
    </div>
  );
}

function Busy({ label }: { label: string }) {
  return <span className="busy"><i className="spinner" />{label}</span>;
}

function DraftBox({ draftKey, label, placeholder, rows, onSend }: {
  draftKey: string; label: string; placeholder: string; rows: number; onSend?: () => void;
}) {
  const text = useDrafts((s) => s.text[draftKey] ?? "");
  const write = useDrafts((s) => s.write);
  const ref = useRef<HTMLTextAreaElement>(null);
  // On a phone this would throw up the keyboard over the line they're reading.
  useEffect(() => {
    if (matchMedia("(pointer: fine)").matches) ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <textarea
      ref={ref}
      rows={rows}
      value={text}
      aria-label={label}
      placeholder={placeholder}
      enterKeyHint={onSend ? "send" : undefined}
      onChange={(e) => write(draftKey, e.target.value)}
      onKeyDown={(e) => {
        if (onSend && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault();
          if (text.trim()) onSend();
        }
      }}
    />
  );
}

function QuestionControls({ stage, onSent }: { stage: ExamStage; onSent: () => void }) {
  const { exam, askQuestion, noFurtherQuestions } = useGame();
  const text = useDrafts((s) => s.text.question ?? "");
  const write = useDrafts((s) => s.write);
  if (!exam) return null;
  const ask = () => {
    onSent();
    askQuestion(text);
    write("question", "");
  };
  return (
    <Controls kind="ask">
      <p className="hint">
        Question {exam.questionCount + 1} of {MAX_QUESTIONS_PER_EXAM}.{" "}
        {stage === "cross" ? "You can lead the witness, but stay within what direct covered." : "Avoid leading questions on direct."}
      </p>
      <DraftBox draftKey="question" label="Your question" placeholder={`Ask ${exam.witnessName} a question`} rows={1} onSend={ask} />
      <button onClick={() => { onSent(); noFurtherQuestions(); }}>No Further Questions</button>
      <button className="primary" disabled={!text.trim()} onClick={ask}>Ask</button>
    </Controls>
  );
}

function ObjectionControls({ stage, roomy, onSent }: { stage: ExamStage; roomy: boolean; onSent: () => void }) {
  const send = useGame((s) => s.submitObjection);
  const submit = (reason: string | null) => { onSent(); send(reason); };
  const [choosing, setChoosing] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const reasons = objectionsForStage(stage);

  if (roomy) {
    return (
      <Controls kind="object">
        <p className="hint">{hint ?? "Object, or let the witness answer:"}</p>
        {reasons.map((r) => (
          <button
            key={r.id}
            className="objection"
            onClick={() => submit(r.id)}
            onMouseEnter={() => setHint(`${r.label}: ${r.hint}`)}
            onMouseLeave={() => setHint(null)}
            onFocus={() => setHint(`${r.label}: ${r.hint}`)}
            onBlur={() => setHint(null)}
          >
            {r.label}
          </button>
        ))}
        <button className="primary" onClick={() => submit(null)}>No Objection</button>
      </Controls>
    );
  }
  if (!choosing) {
    return (
      <Controls kind="pair" key="pair">
        <button className="objection strong" onClick={() => setChoosing(true)}>Object</button>
        <button className="primary" onClick={() => submit(null)}>No Objection</button>
      </Controls>
    );
  }
  return (
    <Controls kind="reasons" key="reasons">
      {reasons.map((r) => (
        <button key={r.id} className="objection" onClick={() => submit(r.id)}>
          <strong>{r.label}</strong>
          <span>{r.hint}</span>
        </button>
      ))}
      <button onClick={() => setChoosing(false)}>Back</button>
    </Controls>
  );
}

function StatementControls({ kind, layout, onSent }: { kind: "opening" | "closing"; layout: Layout; onSent: () => void }) {
  const submit = useGame((s) => s.submitStatement);
  const text = useDrafts((s) => s.text[kind] ?? "");
  const write = useDrafts((s) => s.write);
  return (
    <Controls kind="statement">
      <DraftBox
        draftKey={kind}
        label={`Your ${kind} statement`}
        placeholder={kind === "opening" ? "Tell the jury what they're about to hear" : "Tell the jury why they should side with you"}
        rows={layout === "side" ? 8 : 4}
      />
      <button
        className="primary"
        disabled={!text.trim()}
        onClick={() => {
          onSent();
          submit(text);
          write(kind, "");
        }}
      >
        Deliver {kind === "opening" ? "Opening" : "Closing"}
      </button>
    </Controls>
  );
}

function WitnessControls({ portraits, onSent, resting, setResting }: {
  portraits: Record<string, string>; onSent: () => void; resting: boolean; setResting: (on: boolean) => void;
}) {
  const state = useGame();
  const left = remainingWitnesses(state);
  const rest = () => { setResting(false); onSent(); state.restAsCaller(); };
  if (resting) {
    return (
      <Controls kind="rest" key="rest">
        <button onClick={() => setResting(false)}>Keep Calling</button>
        <button className="primary" onClick={rest}>Rest Your Case</button>
      </Controls>
    );
  }
  return (
    <Controls kind="call">
      <div className="witnesses">
        {left.map((w) => (
          <button key={w.id} onClick={() => { onSent(); state.pickWitness(w.id); }}>
            {portraits[w.id] ? <img src={portraits[w.id]} alt="" /> : <span className="no-portrait" />}
            <span className="who"><strong>{w.name}</strong><span>{w.role === "defendant" ? "The defendant. The prosecutor can cross-examine them." : w.role}</span></span>
          </button>
        ))}
      </div>
      <button className={left.length ? "" : "primary"} onClick={() => (left.length ? setResting(true) : rest())}>Rest Your Case</button>
    </Controls>
  );
}

// ---- The trial ----

const isInline = (p: PlayerPrompt | null) => p?.kind === "question" || p?.kind === "objection";

export function TrialView({ paused, onOpenCaseFile, onOpenSettings, onFinish }: {
  paused: boolean; // something is open on top
  onOpenCaseFile: () => void;
  onOpenSettings: () => void;
  onFinish: () => void;
}) {
  const state = useGame();
  const { transcript, error, busy, busyLabel, verdict } = state;
  const defendantId = state.caseFile?.defendant.id ?? "";
  const [resting, setResting] = useState(false); // the player is asked to confirm resting their case
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const hud = useRef<HTMLElement>(null);
  const box = useRef<HTMLElement>(null);
  const screen = useScreen();
  const { layout } = screen;
  const frame = useFreeFrame(screen, hud, box);

  // What the player has already answered. In a two-player game the host takes a moment to hear it.
  const [answered, setAnswered] = useState("");
  const asked = error || busy ? null : playerInput(state);
  const askedKey = asked ? `${asked.kind}/${transcript.length}` : "";
  const prompt = askedKey === answered ? null : asked;
  const inline = isInline(prompt);
  // However fast the verdict comes back, the jury is seen thinking it over first.
  const last = transcript[transcript.length - 1];
  const [deliberated, setDeliberated] = useState(false);
  const holding = last?.kind === "verdict" && !deliberated;
  const heard = useMemo(() => (holding ? transcript.slice(0, -1) : transcript), [holding, transcript]);
  const lastKind = last?.kind;
  const capacity = CAPACITY[layout][prompt?.kind === "objection" && lastKind === "question" ? "question" : "line"];
  const mySpeaker = speakerLabel(sideForRole(state.playerRole));
  const play = usePlayback(heard, capacity, mySpeaker, inline);
  const { entry, advance, leave, waiting, caughtUp } = play;
  const onSent = () => {
    setAnswered(askedKey);
    if (entry) leave();
  };

  // The verdict screen comes after the jury has been heard.
  useEffect(() => {
    if (!holding || !waiting) return;
    const timer = setTimeout(() => setDeliberated(true), 2000);
    return () => clearTimeout(timer);
  }, [holding, waiting]);
  const finished = waiting && !!verdict && deliberated;
  useEffect(() => { if (finished) onFinish(); }, [finished, onFinish]);

  // Once an answer has been read out and it's the player's question next, their lawyer comes into view.
  const myTurnToAsk = prompt?.kind === "question" && caughtUp && play.done;
  // Once a line has been read out, the camera may look at somebody reacting to it.
  // Not once they've moved on to writing or choosing something.
  const said = entry ? (play.heard ? entry : null) : prompt ? null : (heard[heard.length - 1] ?? null);
  const writing = useDrafts((d) => !!d.text.question) && prompt?.kind === "question";
  const reacting = useReaction(said && said.id, !!said && !!shotForReaction(said), !!prompt, writing);
  const shot = useMemo(() => {
    if (reacting && said) return shotForReaction(said)!;
    if (entry) return shotForEntry(entry, play.page, { heard: play.heard, playerAsksNext: myTurnToAsk });
    if (prompt) return shotForPrompt(state);
    return shotForWaiting(state, transcript.length === 0);
  }, [reacting, said, entry, play.page, play.heard, myTurnToAsk, prompt, state, transcript.length]);

  const covered = paused || transcriptOpen;
  const humans = humanLawyers(state);
  useTrialSound({
    entry, text: play.text, page: play.page, count: play.count, done: play.done, covered,
    reactingTo: reacting ? said : null, shot, humans, looks: state.looks, defendantId,
    iWon: (guilty) => guilty === (state.playerRole === "prosecutor"),
  });
  useEffect(() => {
    if (covered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " && e.key !== "Enter") return;
      if (e.repeat || (e.target as HTMLElement).closest("button, textarea, input, a")) return;
      e.preventDefault();
      advance();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, covered]);

  const waitingLabel = holding ? "The jury is deliberating..." : busyLabel || (state.multiplayerRole ? "Waiting for the other player..." : "Waiting on the court...");
  const big = entry?.kind === "objection" ? "Objection!" : entry?.outcome && play.page === 0 ? BIG_WORD[entry.outcome] : null;

  let who = "", sub = "", controls: ReactNode = null, blank: ReactNode = null;
  if (entry) {
    who = entry.speaker === mySpeaker ? `${entry.speaker} (You)` : entry.speaker;
    sub = subtitle(entry, layout !== "wide");
  }
  if (error && caughtUp && (!entry || play.done)) {
    if (!entry) {
      who = "The Trial Is Paused";
      blank = <p className="text">{error}</p>;
    }
    controls = (
      <Controls kind="end" key="error">
        {entry && <span className="error" role="alert">{error}</span>}
        <button className="primary" onClick={() => state.retry()}>Try Again</button>
      </Controls>
    );
  } else if (prompt && caughtUp && (inline || !entry)) {
    if (!entry) {
      who = prompt.kind === "opening" ? "Your Opening Statement"
        : prompt.kind === "closing" ? "Your Closing Statement"
        : prompt.kind === "pickWitness" ? (resting ? "Rest Your Case?" : remainingWitnesses(state).length ? "Call a Witness" : "No Witnesses Left to Call")
        : prompt.kind === "question" ? `Your Question for ${state.exam?.witnessName}`
        : speakerLabel(state.exam!.examiner);
      if (prompt.kind === "pickWitness" && resting) blank = <p className="text">You won't be able to call anyone else after this.</p>;
      if (prompt.kind === "objection") blank = <p className="text">{prompt.question}</p>;
    }
    if (prompt.kind === "question") sub = ""; // the controls say which question this is
    controls =
      prompt.kind === "opening" ? <StatementControls key="opening" kind="opening" layout={layout} onSent={onSent} />
      : prompt.kind === "closing" ? <StatementControls key="closing" kind="closing" layout={layout} onSent={onSent} />
      : prompt.kind === "pickWitness" ? <WitnessControls key="call" portraits={portraits} onSent={onSent} resting={resting} setResting={setResting} />
      : prompt.kind === "question" ? <QuestionControls key="ask" stage={prompt.stage} onSent={onSent} />
      : prompt.kind === "objection" && <ObjectionControls key={`object-${entry?.id}`} stage={prompt.stage} roomy={layout === "wide" && screen.w >= 1000} onSent={onSent} />;
  } else if (!entry) {
    const seat = waitingFor(state);
    who = seat === "judge" ? "Judge" : seat === "jury" ? "Jury" : seat === "witness" ? state.exam!.witnessName
      : seat === "prosecutor" ? "Prosecutor" : seat === "defense" ? "Defense" : "Court";
    blank = <p className="text" role="status"><Busy label={waitingLabel} /></p>;
  } else {
    controls = (
      <Controls kind="end" key="continue">
        {caughtUp && busy && play.done && <Busy label={busyLabel} />}
        <button className="primary" onClick={advance}>Continue</button>
      </Controls>
    );
  }

  const onPortraits = useCallback((p: Record<string, string>) => setPortraits(p), []);

  return (
    <div
      className={`court ${layout}${screen.typing ? " typing" : ""}`}
      style={{ top: screen.top, height: screen.h }}
      onClick={(e) => {
        if (!(e.target as HTMLElement).closest("button, textarea, .ctl, .modal-backdrop")) advance();
      }}
    >
      <Courtroom
        shot={shot}
        frame={frame}
        talking={!!entry && play.count > 0 && !play.done && !covered}
        humans={humans}
        looks={state.looks}
        defendantId={defendantId}
        onPortraits={onPortraits}
      />

      <nav className="hud" ref={hud}>
        <span className="chip"><b>{state.caseFile?.title}</b><span>You: {state.playerRole === "prosecutor" ? "Prosecutor" : "Defense"}</span></span>
        <button data-sound="paper" onClick={() => setTranscriptOpen(true)}>Transcript</button>
        <button data-sound="paper" onClick={onOpenCaseFile}>Case File</button>
        <button onClick={onOpenSettings}>Settings</button>
        <SoundButton />
      </nav>

      {big && frame && (
        <div
          key={entry!.id}
          className={`big${entry!.kind === "verdict" ? " stays" : ""}${entry!.kind === "ruling" ? " after-gavel" : ""}`}
          style={{ left: frame.x, width: frame.w, top: frame.y + frame.h }}
          aria-hidden="true"
        >
          <span>{big}</span>
        </div>
      )}

      <section className="box" ref={box}>
        <header><h2>{who}</h2>{sub && <span>{sub}</span>}</header>
        {entry ? (
          <p className="text" aria-hidden="true">
            {play.text.slice(0, play.count)}<span className="unsaid">{play.text.slice(play.count)}</span>
          </p>
        ) : blank}
        {controls}
        <p className="sr-only" aria-live="polite">{entry ? `${entry.speaker}: ${play.text}` : ""}</p>
      </section>

      {transcriptOpen && (
        <TranscriptModal entries={transcript.slice(0, play.lines + 1)} onClose={() => setTranscriptOpen(false)} />
      )}
    </div>
  );
}
