import type { CaseFile } from "../game/types";
import { CaseHead, CasePaper } from "./CasePaper";
import { CloseIcon } from "./Icons";
import { useDialog } from "./useDialog";

export function CaseFileModal({ caseFile, portraits, onClose }: {
  caseFile: CaseFile; portraits: Record<string, string>; onClose: () => void;
}) {
  const dialog = useDialog(onClose);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div ref={dialog} tabIndex={-1} className="sheet paper" role="dialog" aria-modal="true" aria-label="Case file" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <CaseHead caseFile={caseFile} />
          <button className="icon" aria-label="Close" onClick={onClose}><CloseIcon /></button>
        </div>
        <div className="sheet-body">
          <CasePaper caseFile={caseFile} portraits={portraits} people />
        </div>
      </div>
    </div>
  );
}
