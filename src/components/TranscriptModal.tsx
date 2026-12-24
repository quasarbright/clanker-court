import { useEffect, useRef } from "react";
import type { TranscriptEntry } from "../game/types";
import { CloseIcon } from "./Icons";
import { useEscape } from "./useEscape";

// Everything said so far, up to the line on screen.
export function TranscriptModal({ entries, onClose }: { entries: TranscriptEntry[]; onClose: () => void }) {
  const list = useRef<HTMLDivElement>(null);
  useEscape(onClose);
  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
  }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="panel sheet" role="dialog" aria-label="Transcript" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>Transcript</h2>
          <button className="icon" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="sheet-body" ref={list}>
          {entries.length === 0 && <p className="muted">Nobody has spoken yet.</p>}
          {entries.map((e) =>
            e.kind === "system" ? (
              <p key={e.id} className="line line-court">{e.text}</p>
            ) : (
              <div key={e.id} className="line">
                <strong>{e.speaker}</strong>
                <p>{e.text}</p>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
