/** Text matching helpers shared by search, suggestions and highlighting. */

/** Lower-cased search terms. A product matches when every term appears. */
export function searchTerms(q: string | undefined): string[] {
  return (q ?? "").toLowerCase().split(/\s+/).map((t) => t.trim()).filter(Boolean).slice(0, 8);
}

/** Splits text into matched / unmatched parts for search highlighting. */
export function highlightParts(text: string, q: string | undefined): { text: string; match: boolean }[] {
  const terms = searchTerms(q);
  if (terms.length === 0) return [{ text, match: false }];
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).sort((a, b) => b.length - a.length);
  return text
    .split(new RegExp(`(${escaped.join("|")})`, "gi"))
    .filter(Boolean)
    .map((part) => ({ text: part, match: terms.includes(part.toLowerCase()) }));
}

