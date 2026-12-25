import type { CaseFile } from "../game/types";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function CaseHead({ caseFile }: { caseFile: CaseFile }) {
  return (
    <header>
      <span className="muted">Police case file</span>
      <h2>{caseFile.title}</h2>
      <p>Charge against {caseFile.defendant.name}: <b>{caseFile.charge}</b></p>
    </header>
  );
}

// What's written in the case file, the same before the trial and during it.
export function CasePaper({ caseFile, portraits, people }: {
  caseFile: CaseFile;
  portraits: Record<string, string>;
  people: boolean; // list the witnesses, for when they aren't standing next to the paper
}) {
  const { summary, knownFacts, openQuestions, evidence, witnesses } = caseFile;
  return (
    <>
      <p>{summary}</p>
      {people && witnesses.length > 0 && (
        <>
          <h3>Witnesses available</h3>
          <div className="people">
            {witnesses.map((w) => (
              <figure key={w.id}>
                {portraits[w.id] && <img src={portraits[w.id]} alt="" />}
                <figcaption><b>{w.name}</b><span>{capital(w.role)}</span></figcaption>
              </figure>
            ))}
          </div>
        </>
      )}
      <h3>Established facts</h3>
      <ul className="facts">{knownFacts.map((f, i) => <li key={i}>{f}</li>)}</ul>
      {openQuestions.length > 0 && (
        <>
          <h3>Open questions</h3>
          <ul className="facts">{openQuestions.map((q, i) => <li key={i}>{q}</li>)}</ul>
        </>
      )}
      {evidence?.length > 0 && (
        <>
          <h3>Evidence</h3>
          <dl>
            {evidence.map((e, i) => (
              <div key={i}>
                <dt>{e.name}{!e.inPolicePossession && <span className="missing">not in possession</span>}</dt>
                <dd>{e.description}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </>
  );
}
