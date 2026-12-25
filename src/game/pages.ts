// How fast words appear in the text box, and so how fast people talk.
export const LETTERS_PER_SECOND = 70;

// "Mr. Grant" and "J. Doe" aren't the end of a sentence.
const NOT_AN_ENDING = /\b(Mr|Mrs|Ms|Dr|St|Jr|Sr|vs|Lt|Sgt|Prof|[A-HJ-Z])\.$/;

// Splits a long line into pages that fit the text box, breaking between sentences where it can.
// Returns where each page starts, so the reader keeps their place when the window changes size.
export function pageStarts(text: string, capacity: number): number[] {
  const starts: number[] = [];
  let at = 0;
  while (at < text.length) {
    starts.push(at);
    const rest = text.slice(at);
    // A new paragraph starts a new page only once there's enough on this one.
    if (rest.length <= capacity) break;
    const room = rest.slice(0, capacity + 1);
    const ends = [...room.matchAll(/[.!?…]["'”’)]*\s+|\n+/g)]
      .filter((m) => !NOT_AN_ENDING.test(rest.slice(0, m.index + 1)))
      .map((m) => m.index + m[0].length);
    const sentence = ends.filter((e) => e >= capacity * 0.4).pop();
    let word = room.lastIndexOf(" ") + 1;
    while (word > 1 && NOT_AN_ENDING.test(room.slice(0, word - 1))) word = room.lastIndexOf(" ", word - 2) + 1;
    at += sentence ?? (word > capacity * 0.4 ? word : capacity);
  }
  return starts.length ? starts : [0];
}

export function pageText(text: string, starts: number[], page: number): string {
  return text.slice(starts[page], starts[page + 1]).trim().replace(/\n{2,}/g, "\n");
}
