import type { CaseFile } from "../game/types";
import { CloseIcon } from "./Icons";
import { useDialog } from "./useDialog";

export function CaseFileModal({ caseFile, onClose }: { caseFile: CaseFile; onClose: () => void }) {
  const dialog = useDialog(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={dialog} tabIndex={-1} className="panel sheet" role="dialog" aria-modal="true" aria-label="Case file" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{caseFile.title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="sheet-body stack">
        <p style={{ margin: 0 }}>
          Charge against {caseFile.defendant.name}: <strong>{caseFile.charge}</strong>
        </p>

        <div className="card"><p style={{ margin: 0 }}>{caseFile.summary}</p></div>

        <div>
          <h3>Established facts</h3>
          <ul className="facts">
            {caseFile.knownFacts.map((f, i) => <li key={i}>{f}</li>)}
          </ul>
        </div>

        {caseFile.evidence?.length > 0 && (
          <div>
            <h3>Evidence</h3>
            <div className="stack">
              {caseFile.evidence.map((e, i) => (
                <div key={i} className="card">
                  <strong>{e.name}</strong>
                  {!e.inPolicePossession && (
                    <span className="tag" style={{ marginLeft: 8 }}>not in possession</span>
                  )}
                  <p className="muted" style={{ marginTop: 4, marginBottom: 0 }}>{e.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <h3>Open questions</h3>
          <ul className="facts">
            {caseFile.openQuestions.map((q, i) => <li key={i}>{q}</li>)}
          </ul>
        </div>

        <div>
          <h3>Witnesses</h3>
          <div className="stack">
            {caseFile.witnesses.map((w) => (
              <div key={w.id} className="card">
                <strong>{w.name}</strong>, <span className="muted">{w.role}</span>
              </div>
            ))}
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
