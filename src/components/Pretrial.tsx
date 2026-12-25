import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import { loadStage } from "../courtroom/load";
import type { Rect } from "../courtroom/stage";
import type { Scene, Spot } from "../courtroom/steps";
import { SETUP_STEPS } from "../game/setup";
import type { Role } from "../game/types";
import { useGame } from "../store/gameStore";
import { hasApiKey } from "../store/settings";
import { SettingsModal } from "./ApiKeyGate";
import { CaseHead, CasePaper } from "./CasePaper";
import { Courthouse } from "./Courthouse";
import { useDialog } from "./useDialog";
import { useScreen } from "./useLayout";

// Everything before the trial happens on the courthouse steps: the menu, picking a side, hosting
// and joining, waiting for the case, and reading it.

const IDEAS = [
  "Murder", "Manslaughter", "Poisoning", "Arson", "Kidnapping", "Blackmail / Extortion",
  "Fraud / Embezzlement", "Theft / Heist", "Forgery / Counterfeiting", "Sabotage", "Hit and Run", "Assault",
];
const SIDES: [Role, string][] = [["prosecutor", "Prosecutor"], ["defense", "Defense Attorney"]];

const joinUrl = (code: string) => `${window.location.origin}${window.location.pathname}?join=${code}`;

function Waiting({ children }: { children: ReactNode }) {
  return <p className="busy"><i className="spinner" />{children}</p>;
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button onClick={() => navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    })}>
      {copied ? "Link Copied" : "Copy Join Link"}
    </button>
  );
}

function CaseIdea({ value, onChange, short }: { value: string; onChange: (s: string) => void; short: boolean }) {
  const own = !!value && !IDEAS.includes(value); // the player's own words aren't overwritten by a stray tap
  return (
    <>
      <label htmlFor="case-idea">Case idea (optional)</label>
      <input
        id="case-idea"
        type="text"
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={short ? "Leave blank for a surprise" : "Leave blank for a surprise, or describe what you want..."}
      />
      <div className="ideas">
        {IDEAS.map((s) => (
          <button key={s} className={`small${s === value ? " on" : ""}`} aria-pressed={s === value} disabled={own} onClick={() => onChange(s === value ? "" : s)}>{s}</button>
        ))}
      </div>
    </>
  );
}

function LeaveDialog({ title, text, stay, onStay, onLeave }: { title: string; text: string; stay: string; onStay: () => void; onLeave: () => void }) {
  const dialog = useDialog(onStay);
  return (
    <div className="modal-backdrop" onClick={onStay}>
      <div ref={dialog} tabIndex={-1} className="panel sheet settings" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>{title}</h2></div>
        <div className="sheet-body stack">
          <p style={{ margin: 0 }}>{text}</p>
          <div className="ctl ctl-pair">
            <button onClick={onStay}>{stay}</button>
            <button className="danger" onClick={onLeave}>Leave</button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Pretrial({ portraits, onPortraits, onOpenSettings }: {
  portraits: Record<string, string>;
  onPortraits: (p: Record<string, string>) => void;
  onOpenSettings: () => void;
}) {
  const game = useGame();
  const { phase, playerRole, multiplayerRole, busy, busyLabel, error, roomCode, guestConnected, caseFile, looks } = game;
  const [menu, setMenu] = useState<"home" | "solo" | "host">("home");
  const [idea, setIdea] = useState("");
  const [afterKey, setAfterKey] = useState<(() => void) | null>(null); // what to go on with once there's a key
  const [leaving, setLeaving] = useState(false);
  const [no3d, setNo3d] = useState(false);
  const fail = useCallback(() => setNo3d(true), []);

  // Fetch the courtroom while the player reads.
  const reading = phase === "caseFile" && !!caseFile;
  useEffect(() => { if (reading) loadStage().catch(() => {}); }, [reading]);

  const step = busy ? SETUP_STEPS.indexOf(busyLabel) : -1;
  const at = reading ? "file"
    : step >= 0 ? "making"
    : multiplayerRole === "guest" ? "guest"
    : multiplayerRole === "host" && guestConnected ? "ready"
    : multiplayerRole === "host" && roomCode ? "room"
    : menu;

  // ---- Layout ----

  const { w, h, top } = useScreen();
  const full = Math.max(h, document.documentElement.clientHeight);
  const narrow = w < 760, side = !narrow && full < 640, short = full < 600;
  // In a tall window the case file scrolls up over the steps instead of sitting beside them.
  const column = narrow || (w < 1100 && full > w), paperTop = narrow ? 262 : 460;
  const typing = h < full - 120;
  const [outside, setOutside] = useState<HTMLElement | null>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    if (!outside || !panel) return;
    const update = () => {
      const a = outside.getBoundingClientRect(), b = panel.getBoundingClientRect();
      const next = { x: b.left - a.left, y: b.top - a.top, w: b.width, h: b.height };
      setBox((old) => (JSON.stringify(old) === JSON.stringify(next) ? old : next));
    };
    update();
    const o = new ResizeObserver(update);
    o.observe(panel);
    o.observe(outside);
    return () => o.disconnect();
  }, [outside, panel, w, h, narrow, side]);

  const kind: Scene["kind"] = at === "file" ? "file" : at === "home" ? "home" : at === "solo" || at === "host" ? "pick" : at === "ready" ? "pair" : "wait";
  const scene: Scene = { kind, role: playerRole, compact: narrow || side, column, witnesses: caseFile?.witnesses.map((x) => x.id) ?? [] };
  const frame = useMemo(() => {
    if (!box) return null;
    const f: Rect = side && kind !== "file" ? { x: 0, y: 0, w: box.x, h } : { x: 0, y: 0, w, h: box.y };
    if (kind === "file") {
      if (column) return { x: 0, y: 62, w, h: paperTop - 62 };
      return { x: box.x + box.w, y: 0, w: w - box.x - box.w, h: h - (side ? 60 : 76) };
    }
    if (typing) return { ...f, h: Math.max(60, f.h) };
    if (kind === "pick") {
      f.y = narrow ? 50 : 40;
      f.h -= f.y + (narrow || side ? 66 : 92);
    } else if (kind !== "home" && !side) {
      f.y = 60;
      f.h -= 76;
    }
    return { ...f, h: Math.max(60, f.h) };
  }, [box, kind, w, h, narrow, side, column, paperTop, typing]);
  const [spots, setSpots] = useState<Spot[]>([]);
  // Names stand by the witnesses if each has room for one, and otherwise go in the paper.
  const labels = reading && !no3d && w >= 1100 && spots.length > 0 && spots.every((s) => s.room >= 170);

  // ---- What the buttons do ----

  const withKey = (go: () => void) => { if (hasApiKey()) go(); else setAfterKey(() => go); };
  const generate = () => withKey(() => game.generateCase(idea.trim() || undefined));
  const createRoom = () => withKey(() => game.hostGame(playerRole));
  const leave = () => {
    setLeaving(false);
    setMenu("home");
    game.reset();
  };
  const back = () => { game.dismissError(); setMenu("home"); };
  // Only ask first when there's something to lose.
  const mainMenu = () => (at === "file" || at === "making" || at === "ready" ? setLeaving(true) : leave());

  // ---- The panel for each screen ----

  const problem = error && <p className="error" role="alert">{error}</p>;
  const you = playerRole === "prosecutor" ? "prosecutor" : "defense attorney";
  const box_ = (className: string, children: ReactNode) => <section key={at} ref={setPanel} className={`box ${className}`}>{children}</section>;

  let content: ReactNode;
  if (at === "home") {
    content = box_("menu", <>
      {problem}
      <p>You're the attorney. The witnesses, judge, and jury are all AI. Generate a case and take it to trial.</p>
      <div className="ctl ctl-pair">
        <button className="primary" onClick={() => { game.dismissError(); setMenu("solo"); }}>Solo, Against AI</button>
        <button onClick={() => { game.dismissError(); setMenu("host"); }}>Host a Multiplayer Game</button>
      </div>
    </>);
  } else if (at === "solo" || at === "host") {
    const opening = playerRole === "prosecutor" ? "You open first, call your witnesses first, and bear the burden of proof." : "You open second and present your case after the prosecution rests.";
    content = <>
      <div role="group" aria-label="Play as">
        {box && SIDES.map(([role, name]) => {
          const left = role === "prosecutor", half = left ? 0.263 : 0.737, spot = spots.find((s) => s.id === role);
          const off = Math.max(125, spot ? Math.abs(spot.x - w / 2) : 170); // under the lawyer, but never into each other
          const x = narrow ? w * half : side ? box.x * half : w / 2 + (left ? -off : off);
          return (
            <button key={role} className={`plate${playerRole === role ? " on" : ""}`} aria-pressed={playerRole === role} disabled={busy}
              style={{ left: x, top: side ? h - 58 : box.y - (narrow ? 52 : 64) }} onClick={() => game.setRole(role)}>
              <i />{name}
            </button>
          );
        })}
      </div>
      {box_("form", <>
        {problem}
        <p className="hint">{opening}{at === "host" && " Your opponent joins with a link and plays the other side."}</p>
        {at === "solo" && <CaseIdea value={idea} onChange={setIdea} short={narrow || side} />}
        <div className="ctl">
          <button onClick={back} disabled={busy}>Back</button>
          <button className="primary" onClick={at === "solo" ? generate : createRoom} disabled={busy}>
            {at === "solo" ? "Generate Case" : busy ? "Creating Room..." : "Create Room"}
          </button>
        </div>
      </>)}
    </>;
  } else if (at === "room") {
    content = box_("form room", <>
      <h2>Invite Your Opponent</h2>
      {problem}
      <p className="hint">Have them scan this code, or send them the link.</p>
      <div className="qr"><QRCodeSVG value={joinUrl(roomCode!)} size={180} /></div>
      <CopyLink url={joinUrl(roomCode!)} />
      <Waiting>Waiting for your opponent to join...</Waiting>
    </>);
  } else if (at === "ready") {
    content = box_("form", <>
      <h2>Your Opponent Is Here</h2>
      {problem}
      <p className="hint">You're the <b>{you}</b>.</p>
      <CaseIdea value={idea} onChange={setIdea} short={narrow || side} />
      <div className="ctl ctl-end"><button className="primary" onClick={generate}>Generate Case</button></div>
    </>);
  } else if (at === "guest") {
    const connected = !!game.multiplayerSend;
    content = box_("form wait", <>
      <h2>{connected ? "You're In" : busy ? "Joining the Game" : "Couldn't Join the Game"}</h2>
      {connected && problem}
      {connected ? <><p className="hint">You're the <b>{you}</b>.</p><Waiting>Waiting for the host to generate a case...</Waiting></>
        : busy ? <Waiting>Connecting to the host...</Waiting>
        : <p className="hint">Ask the host for a new link, and check that their game is still open.</p>}
    </>);
  } else if (at === "making") {
    content = box_("form wait", <>
      <h2>Preparing Your Case</h2>
      <ol>
        {SETUP_STEPS.map((s, i) => (
          <li key={s} className={i < step ? "done" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}>
            {i === step && <i className="spinner" />}{s}
          </li>
        ))}
      </ol>
    </>);
  }

  const hud = (
    <nav className="hud">
      {!["home", "solo", "host"].includes(at) && <button onClick={mainMenu}>Main Menu</button>}
      <button className="settings-button" onClick={onOpenSettings}>Settings</button>
    </nav>
  );

  if (at === "file") {
    const mine = multiplayerRole === "guest" ? game.guestReady : game.hostReady;
    const theirs = multiplayerRole === "guest" ? game.hostReady : game.guestReady;
    const paper = (
      <section key="file" ref={setPanel} className="paper beside" style={column ? { marginTop: paperTop, minHeight: `calc(100% - ${paperTop}px)` } : undefined} tabIndex={0} aria-label="Case file">
        <CaseHead caseFile={caseFile!} />
        <CasePaper caseFile={caseFile!} portraits={portraits} people={!labels} />
      </section>
    );
    content = <>
      {column ? <div className="roll">{hud}{paper}</div> : paper}
      {labels && spots.map((s) => {
        const who = caseFile!.witnesses.find((x) => x.id === s.id);
        const edge = 2 * Math.min(s.x - (box ? box.x + box.w : 0), w - s.x) - 12;
        return who && (
          <div key={s.id} className={`tagname${s.above ? " above" : ""}`} style={{ left: s.x, top: s.y, maxWidth: Math.min(s.room - 8, edge) }}>
            <b>{who.name}</b><span>{who.role.charAt(0).toUpperCase() + who.role.slice(1)}</span>
          </div>
        );
      })}
      <div className="begin">
        {multiplayerRole && mine
          ? <Waiting>{theirs ? "Starting..." : "Waiting for your opponent to be ready..."}</Waiting>
          : <>
            <p>You are the <b>{playerRole}</b>.{multiplayerRole && theirs && <em> Your opponent is ready!</em>}</p>
            <button className="primary" disabled={busy} onClick={() => (multiplayerRole ? game.setReady() : game.startTrial())}>Begin Trial</button>
          </>}
      </div>
    </>;
  }

  return (
    <main
      ref={setOutside}
      className={`outside ${narrow ? "narrow" : "wide"}${side ? " side" : ""}${short ? " short" : ""}${typing ? " typing" : ""} at-${at}`}
      style={{ top, height: h }}
    >
      <Courthouse scene={scene} frame={frame} looks={reading ? looks : NOBODY} onSpots={setSpots} onPortraits={onPortraits}
        onPick={(role) => { if (!busy) game.setRole(role); }} onFail={fail} />
      <h1 className={no3d && at === "home" ? "title" : "sr-only"}>Clanker Court</h1>
      {!(at === "file" && column) && hud}
      {content}
      {(at === "home") && <footer className="by">Made by <a href="https://quasarbright.github.io" target="_blank" rel="noreferrer">Mike Delmonaco</a></footer>}
      {afterKey && (
        <SettingsModal dismissable onClose={() => {
          setAfterKey(null);
          if (hasApiKey()) afterKey();
        }} />
      )}
      {leaving && (
        <LeaveDialog
          title={at === "file" ? "Leave This Case?" : "Leave This Game?"}
          text={multiplayerRole ? "This ends the game for your opponent too." : at === "file" ? "It can't be opened again." : "The case being prepared will be thrown away."}
          stay={at === "file" ? "Keep Reading" : "Stay"}
          onStay={() => setLeaving(false)}
          onLeave={leave}
        />
      )}
    </main>
  );
}
const NOBODY = {};
