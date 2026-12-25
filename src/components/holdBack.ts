// Puts one entry in the browser's history, so its back button (or a back swipe) stays in the game and
// the screen can decide what it does.
export function holdBack() {
  if (!(history.state as { game?: boolean } | null)?.game) history.pushState({ game: true }, "");
}
