# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev       # dev server at http://localhost:5173
npm run build     # tsc + vite production build → dist/
npm run lint      # eslint
npm test          # vitest: robot looks, hats fitting heads, dialogue pages, camera and mood choices, voices
npm run preview   # serve the production build locally
npm run deploy    # build + push dist/ to gh-pages branch
```

Look at the robots and camera shots without playing: `npm run dev`, then `/clanker-court/gallery.html?parts`, `?parts=mop,beanie`, `?faces`, `?faces=confused` or `?shot=objection&humans=defense` (names in `src/courtroom/gallery.ts`).

## Architecture

Fully static React/TypeScript/Vite SPA. All LLM calls go from the browser directly to [OpenRouter](https://openrouter.ai) — no backend. The user's API key is stored in `localStorage` (see `src/store/settings.ts`).

### Data flow: setup phase

`generateCase` in `gameStore.ts` runs four sequential LLM calls:

1. **`storyGenerator`** → `TrueStory` — the canonical ground truth (crime, POIs, evidence, `groundTruthGuilty`). This is the only place the full truth exists. Both lawyers read `role`, `publicRecord` and evidence `description`, so `src/game/spoilers.ts` checks those; the truth goes in `crime`, `timeline`, `secret` and `truth`, which must never reach the `police` agent.
2. **`poiBuilder`** → `POIBrief[]` — one first-person memory narrative per POI, constructed from only what they could witness. Witness agents receive *only their own brief* — the `TrueStory` never reaches them.
3. **`police`** → `CaseFile` — the redacted dossier both lawyers receive: known facts, open questions, evidence list. No access to `groundTruthGuilty`.
4. **`court`** → `Personas` — judge, jury, and opposing counsel personas seeded from the `CaseFile`.

### Trial loop

`gameStore.ts` drives the trial via `run()`, which loops calling `autoStep()` until `playerInput()` returns true (meaning the human needs to act). The trial progresses through `Phase` values in `types.ts`. Key phases:

- Openings → prosecution witnesses → defense witnesses → closings → verdict
- During witness phases, `Examination` tracks who's examining, which stage (`direct`/`cross`), and the `pendingQuestion` awaiting objection resolution.

**Objection resolution** (`decideObjection`, `resolveQuestion`): after the examiner asks, the opposing side (NPC or player) may object → `judgeRuling` rules → if sustained, question is struck; else `witnessAnswer` is called.

**Faces** (`src/agents/faces.ts`, `src/game/moods.ts`): after every spoken line a separate small AI call picks who looks how. It gets only words said aloud, never a brief or the story, so a face can't leak a secret. `moods.ts` holds each seat's allowed faces and how rarely it reacts: the judge and the AI's lawyer are professionals and only react to something outrageous. The result lands on the line (`TranscriptEntry.faces`), late or not at all if the call is slow or fails, and nothing waits for it except an answer, for 2.5 seconds.

**Failed AI calls**: a trial step only changes state after its call succeeds, so `retry` just clears `error` and calls `run()` again. Keep new steps that way. Wrap every AI call in `live()`, so a reply that arrives after the player has left can't land in their next game. The objection decision lives in `exam.decision` for the same reason.

### Agent files (`src/agents/`)

Each agent is a thin function that builds a prompt and calls `src/llm/openrouter.ts`. Agents return typed objects parsed from LLM JSON output. The `counsel` agent handles opposing counsel's questions, objections, and statements; `witness` handles witness answers; `judge` handles rulings; `jury` handles the final verdict; `faces` picks the expressions.

### State

All game state lives in a single Zustand store (`src/store/gameStore.ts`). `TrialState` in `types.ts` is the authoritative shape. `src/game/engine.ts` contains pure state-transition helpers (no side effects, no LLM calls) used by the store.

### UI

`App.tsx` gates on phase to show `Pretrial` → `TrialView` → `VerdictScreen`. `ApiKeyGate` wraps the whole app and blocks if no OpenRouter key is stored. Popups share `useDialog` (focus trap, Escape, focus return).

`Pretrial` is every screen before the trial (menu, picking a side, hosting, joining, waiting, case file) in front of one 3D scene, the courthouse steps. It works out which screen it is from the store plus the menu choice, measures its panel, and gives the scene the part of the window that's left. `CasePaper` is the text of the case file, used there and by the popup during the trial.

`TrialView` is the 3D courtroom with the dialogue box over it. `usePlayback` reads the transcript out one page at a time, so the screen can be behind the store: controls, errors and the verdict page wait until the reader has caught up. `src/game/pages.ts` splits long lines into pages, and `useLayout` picks the box position for wide, narrow, side and keyboard-up screens.

### Sound (`src/sound/`)

All made in code, no audio files. Hear everything at `/clanker-court/sounds.html` (the sound board, also in the deployed build, linked from nowhere).

- `voices.ts` gives everyone a voice and turns the text on screen into syllables, in time with the letters. Pure and tested. **A voice must never hint at the truth**, same as a face: it depends on the seat, the words and the face already on show.
- `synth.ts` holds every sound (`SOUNDS`) and `speak`. The room is wood, so sounds are short knocks and wooden bars. What's heard most is quietest. `player.ts` plays them in the game and holds the on/off switch, `useTrialSound.ts` decides what plays during a trial, and the stage says when the gavel lands.
- Any button taps by itself. Give it `data-sound="paper"` to change that. A new sound goes in `SOUNDS`, which puts it on the board.

### 3D courtroom (`src/courtroom/`)

Plain three.js, loaded as its own chunk while the player reads the case file (`load.ts`). It draws only when something changes.

- `direct.ts` turns the line on screen into a `Shot` (view, faces, poses). It is pure and tested. **A defendant's face must never hint at the truth**, so nothing here may read `TrueStory`, and they have fewer faces than other witnesses (`moods.ts`). `shotForReaction` is the short cut to somebody reacting once a line has been read (`useReaction`).
- `stage.ts` owns the renderer and cameras (`VIEWS`), and plays a `Shot`. The camera travels to and from the wide view and cuts between close-ups. `hideStragglers` leaves out anyone who would only be a slice at the edge. During an examination the lawyer asking (`Shot.examiner`, from the line's `at.examiner`) stands by the witness stand in every shot.
- `room.ts` is the furniture, `robot.ts` the body and face, `human.ts` the same for people, `wear.ts` the hats, glasses and worn props, `hold.ts` everything held in a hand, together with the fingers that hold it, `characters.ts` the fixed cast, `bake.ts` merges static meshes to keep draw calls low.
- **A lawyer somebody is playing is a person, and everyone the AI plays is a robot** (`humanLawyers` in `direct.ts`, `lawyerCharacter` in `characters.ts`). Both are built by the `Robot` class, so a new pose or face needs a version in `human.ts` too.
- `steps.ts` is the other scene, its own chunk: the courthouse steps before the trial (`courthouse.ts` is the building). Lawyers can be clicked to pick a side, and the witnesses line up for the case file. Same rule about faces: every witness gets the same plain one, and no hat shades a face.
- `src/game/looks.ts` picks each generated witness's head, color, hat and prop from the kit, by their role. To add a part, build it in `wear.ts` (or `hold.ts`, with a grip, if it's held), list it in `looks.ts`, and check it on every head shape in the gallery from the front, side and back (`?parts=beanie&turn=0.9&above=0.35`), or in `gallery.html?holding=0,-0.6&only=mop`. `tests/hats.test.ts` checks that no head or face plate comes through a hat.
