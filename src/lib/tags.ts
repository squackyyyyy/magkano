export const cleanTag = (tag: string) => tag.trim().replace(/\s+/g, " ");

/** "siargao trip" and "Siargao trip" are the same tag. */
export const sameTag = (a: string, b: string) => cleanTag(a).toLowerCase() === cleanTag(b).toLowerCase();

const SUGGESTIONS = 6;

/** Tags to offer under the field: all of them until something new is typed, then the ones containing it. */
export function suggestTags(tags: string[], typed: string): string[] {
  const text = cleanTag(typed).toLowerCase();
  const picked = tags.find((t) => sameTag(t, text));
  if (!picked) return tags.filter((t) => t.toLowerCase().includes(text)).slice(0, SUGGESTIONS);
  // The picked one stays visible even when it isn't among the most recent.
  const top = tags.slice(0, SUGGESTIONS);
  return top.includes(picked) ? top : [...top.slice(0, -1), picked];
}
