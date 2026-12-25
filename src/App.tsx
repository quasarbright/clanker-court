import { useCallback, useState, useEffect } from "react";
import { useGame } from "./store/gameStore";
import { ApiKeyGate, SettingsModal } from "./components/ApiKeyGate";
import { SoundButton } from "./components/SoundButton";
import { holdBack } from "./components/holdBack";
import { LeaveDialog, OpponentLeft, Pretrial } from "./components/Pretrial";
import { CaseFileModal } from "./components/CaseFileModal";
import { TranscriptModal } from "./components/TranscriptModal";
import { TrialView } from "./components/TrialView";
import { VerdictScreen } from "./components/VerdictScreen";
import { setApiKey, validateApiKey } from "./store/settings";

export default function App() {
  const error = useGame((s) => s.error);
  const dismissError = useGame((s) => s.dismissError);
  const phase = useGame((s) => s.phase);
  const caseFile = useGame((s) => s.caseFile);
  const joinGame = useGame((s) => s.joinGame);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [askToQuit, setAskToQuit] = useState(false);
  const [caseFileOpen, setCaseFileOpen] = useState(false);
  // The case whose verdict the player has watched the jury read out.
  const [heardVerdictOf, setHeardVerdictOf] = useState<unknown>(null);
  const opponentLeft = useGame((s) => s.opponentLeft);
  const verdict = useGame((s) => s.verdict);
  const reset = useGame((s) => s.reset);
  const [portraits, setPortraits] = useState<Record<string, string>>({}); // of the witnesses, for the case file
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const apiKey = params.get("api-key");
    const code = params.get("join");
    if (apiKey || code) {
      history.replaceState(null, "", window.location.pathname);
      if (apiKey) {
        validateApiKey(apiKey).then((valid) => { if (valid) setApiKey(apiKey); });
      }
      if (code) joinGame(code);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const inTrial = phase !== "setup" && phase !== "caseFile";
  const verdictHeard = inTrial && !!verdict && heardVerdictOf === caseFile;
  const inCourt = inTrial && !verdictHeard;
  useEffect(() => { window.scrollTo(0, 0); }, [phase]);
  // The trial only lives in this tab, so ask before a refresh throws it away.
  const atStake = !!caseFile && !verdict;
  useEffect(() => {
    if (!atStake) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [atStake]);
  const finishTrial = useCallback(() => {
    setHeardVerdictOf(useGame.getState().caseFile);
    window.scrollTo(0, 0);
  }, []);
  const openCaseFile = useCallback(() => setCaseFileOpen(true), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeCaseFile = useCallback(() => setCaseFileOpen(false), []);
  const closeTranscript = useCallback(() => setTranscriptOpen(false), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  // In a trial, the browser's back button asks before anything is lost.
  useEffect(() => {
    if (!inCourt) return;
    holdBack();
    const onBack = () => {
      holdBack();
      setCaseFileOpen(false);
      setSettingsOpen(false);
      setAskToQuit(true);
    };
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [inCourt]);

  const modals = (
    <>
      {settingsOpen && <SettingsModal dismissable onClose={closeSettings} onQuit={inCourt ? reset : undefined} />}
      {transcriptOpen && <TranscriptModal entries={useGame.getState().transcript} onClose={closeTranscript} />}
      {caseFileOpen && caseFile && <CaseFileModal caseFile={caseFile} portraits={portraits} onClose={closeCaseFile} />}
    </>
  );

  if (!inTrial) {
    return (
      <ApiKeyGate>
        <Pretrial portraits={portraits} onPortraits={setPortraits} onOpenSettings={openSettings} />
        {modals}
      </ApiKeyGate>
    );
  }

  if (inCourt) {
    return (
      <ApiKeyGate>
        <TrialView
          paused={settingsOpen || caseFileOpen || askToQuit || opponentLeft}
          onOpenCaseFile={openCaseFile}
          onOpenSettings={openSettings}
          onFinish={finishTrial}
        />
        {askToQuit && !opponentLeft && (
          <LeaveDialog title="Quit This Trial?" text="This ends the trial, and the case can't be played again." stay="Keep Playing" go="Quit Trial"
            onStay={() => setAskToQuit(false)} onLeave={() => { setAskToQuit(false); reset(); }} />
        )}
        {opponentLeft && <OpponentLeft onLeave={reset} />}
        {modals}
      </ApiKeyGate>
    );
  }

  return (
    <ApiKeyGate>
      <header className="site-header">
        <span className="site-title">Clanker Court</span>
        <button data-sound="paper" onClick={() => setTranscriptOpen(true)}>Transcript</button>
        {caseFile && <button data-sound="paper" onClick={openCaseFile}>Case File</button>}
        <button onClick={openSettings}>Settings</button>
        <SoundButton />
      </header>

      {error && (
        <div className="banner error">
          <span>{error}</span>
          <button onClick={dismissError}>Dismiss</button>
        </div>
      )}

      <VerdictScreen />

      <footer style={{ textAlign: "center", padding: "40px 0 16px", fontSize: "0.85rem", color: "var(--muted)" }}>
        Made by <a href="https://quasarbright.github.io" target="_blank" rel="noreferrer">Mike Delmonaco</a>
      </footer>

      {modals}
    </ApiKeyGate>
  );
}
