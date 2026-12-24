import { chatJSON, SETUP_TIMEOUT_MS } from "../llm/openrouter";
import { buildLooks, EXTRAS, HATS, PROPS } from "../game/looks";
import type { Looks } from "../game/looks";
import type { CaseFile, Personas, Role } from "../game/types";

// Creates the judge, jury, and opposing-counsel personas, and dresses the witnesses. It's seeded
// only with the case file, so a witness's outfit can't give away anything the player can't read.
export async function buildPersonas(
  caseFile: CaseFile,
  playerRole: Role,
): Promise<{ personas: Personas; looks: Looks }> {
  const opposingSide = playerRole === "prosecutor" ? "defense attorney" : "prosecutor";

  const { looks, ...personas } = await chatJSON<Personas & { looks?: unknown }>([
    {
      role: "system",
      content:
        "You are the Court Character Creator. Using only the case file, write short, vivid " +
        "persona descriptions for the judge, the jury (as a collective body), and the opposing " +
        "counsel. These personas guide how each will behave during the trial. You also dress each " +
        "witness, from a fixed set of parts.",
    },
    {
      role: "user",
      content:
        "Case file:\n" +
        JSON.stringify(caseFile, null, 2) +
        `\n\nThe human player is the ${playerRole}. The opposing counsel is the ${opposingSide}.\n` +
        'Return JSON: { "judge": string, "jury": string, "opposingCounsel": string, ' +
        '"looks": { [witness id]: { "hat": string, "prop": string, "extra": string } } }\n\n' +
        "In looks, include every witness in the case file. Pick what fits their job or their tie to " +
        "the case, so someone could guess who they are from across the room. Give each witness a " +
        "different hat and prop where you can. Use only these values:\n" +
        `hat: ${HATS.join(", ")}\nprop: ${PROPS.join(", ")}\nextra: ${EXTRAS.join(", ")}`,
    },
  ], { timeoutMs: SETUP_TIMEOUT_MS });

  return { personas, looks: buildLooks(caseFile.witnesses, looks) };
}
