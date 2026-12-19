// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-86), DR-258: an item's earlier and current
 * text as one marked text. The words of both stand in order, matched by
 * a longest common subsequence of word occurrences that prefers earlier
 * positions in the earlier text, then in the current one. At each gap
 * the words only the earlier text holds stand between `[-` and `-]`
 * before those only the current one holds between `{+` and `+}`; a
 * matched word stands once, on the lines of the current text, and a
 * line only the earlier text held stands where it stood; the same holds
 * before the first match and after the last. A mark is closed at each
 * line's end and opened again at the next line's start. What a text
 * holds that reads as a mark, a backslash, and a line that is `…` alone
 * are printed with a backslash before them. Of the marked text, every
 * line with a mark, and every line of the current text where the white
 * space or line break between two words matched next to each other
 * differs, is kept with the lines next to it, each run of other lines
 * standing as one `…`; such a difference ends the text with a notice.
 * What is kept is wrapped at 100 columns, only at white space, each
 * printed line keeping the text's own spacing.
 */

/** The widest a wrapped line may be. */
export const WIDTH = 100;

/** A word of a text, the line it stands on, from 0, and where it
 * starts and ends in the text. */
type Word = { word: string; line: number; start: number; end: number };

/** Where a word of the marked text comes from: both texts, the earlier
 * alone or the current alone. */
export type Kind = "same" | "gone" | "new";

/** A word as the marked text prints it, with the white space printed
 * before it where a word stands before it on its line. */
export type Segment = { word: string; kind: Kind; sep: string };

/** A line of the marked text before it is wrapped: the white space it
 * starts with, its words, and whether it is kept for its white space or
 * line break. */
export type MarkedLine = { indent: string; segments: Segment[]; spacing?: boolean };

/** The words of a text, each with its line and place: runs of
 * characters without white space. */
export function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  let line = 0;
  let lineStart = 0;
  const pattern = /\S+/g;
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    for (let at = text.indexOf("\n", lineStart); at >= 0 && at < match.index; at = text.indexOf("\n", lineStart)) {
      line += 1;
      lineStart = at + 1;
    }
    words.push({ word: match[0], line, start: match.index, end: match.index + match[0].length });
  }
  return words;
}

/**
 * The pairs of matched positions, in order, of a longest common
 * subsequence of `earlier` and `current` that prefers earlier positions
 * in `earlier`, then earlier positions in `current`.
 */
export function matchWords(earlier: readonly string[], current: readonly string[]): [number, number][] {
  const pairs: [number, number][] = [];
  // A common start is matched at once: no other choice is earlier.
  let skip = 0;
  while (skip < earlier.length && skip < current.length && earlier[skip] === current[skip]) {
    pairs.push([skip, skip]);
    skip += 1;
  }
  const a = earlier.slice(skip);
  const b = current.slice(skip);
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0) return pairs;
  // L[i][j]: the length of a longest common subsequence of a[i:] and b[j:].
  const width = m + 1;
  const L = new Uint32Array((n + 1) * width);
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      L[i * width + j] =
        a[i] === b[j] ? L[(i + 1) * width + j + 1] + 1 : Math.max(L[(i + 1) * width + j], L[i * width + j + 1]);
    }
  }
  // Each word's positions in b, to find the first at or after a place.
  const positions = new Map<string, number[]>();
  b.forEach((word, j) => {
    const list = positions.get(word);
    if (list === undefined) positions.set(word, [j]);
    else list.push(j);
  });
  const nextAt = (word: string, from: number): number => {
    const list = positions.get(word);
    if (list === undefined) return -1;
    let low = 0;
    let high = list.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (list[mid] < from) low = mid + 1;
      else high = mid;
    }
    return low < list.length ? list[low] : -1;
  };
  let i = 0;
  let j = 0;
  let left = L[0];
  while (left > 0) {
    // The earliest position in a that a longest match from here can
    // take, with the earliest position in b it can take it at: the
    // first occurrence leaves the most of b for the rest.
    for (;; i += 1) {
      const at = nextAt(a[i], j);
      if (at >= 0 && L[(i + 1) * width + at + 1] === left - 1) {
        pairs.push([i + skip, at + skip]);
        i += 1;
        j = at + 1;
        left -= 1;
        break;
      }
    }
  }
  return pairs;
}

/** The marks the command puts in, which a text's own are told from. */
const MARKS = ["[-", "-]", "{+", "+}"];

/** A word as the marked text prints it: a backslash before each mark
 * it holds and each backslash, and before the word where its line is
 * `…` alone. */
export function escapeWord(word: string, ellipsisLine: boolean): string {
  if (ellipsisLine && word === "\u2026") return "\\\u2026";
  let said = "";
  for (let at = 0; at < word.length; ) {
    if (word[at] === "\\") {
      said += "\\\\";
      at += 1;
    } else if (MARKS.includes(word.slice(at, at + 2))) {
      said += `\\${word.slice(at, at + 2)}`;
      at += 2;
    } else {
      said += word[at];
      at += 1;
    }
  }
  return said;
}

/** The white space a line starts with. */
function indentOf(line: string): string {
  return /^[ \t]*/.exec(line)?.[0] ?? "";
}

/** The white space between a word of a text and the word after it. */
function between(text: string, words: readonly Word[], first: number): string {
  return text.slice(words[first].end, words[first + 1].start);
}

/**
 * Whether the white space or line break between two words matched next
 * to each other in both texts differs, and the current text's lines
 * that such white space or line break touches.
 */
export function spacingChanges(earlier: string, current: string): { differs: boolean; lines: Set<number> } {
  const ew = wordsOf(earlier);
  const cw = wordsOf(current);
  return spacingOf(earlier, current, ew, cw, matchWords(ew.map((w) => w.word), cw.map((w) => w.word)));
}

function spacingOf(
  earlier: string,
  current: string,
  ew: readonly Word[],
  cw: readonly Word[],
  pairs: readonly [number, number][],
): { differs: boolean; lines: Set<number> } {
  const lines = new Set<number>();
  for (let at = 0; at + 1 < pairs.length; at += 1) {
    const [ei, cj] = pairs[at];
    const [nextE, nextC] = pairs[at + 1];
    if (nextE !== ei + 1 || nextC !== cj + 1) continue;
    if (between(earlier, ew, ei) === between(current, cw, cj)) continue;
    for (let line = cw[cj].line; line <= cw[nextC].line; line += 1) lines.add(line);
  }
  return { differs: lines.size > 0, lines };
}

/**
 * The marked text of `earlier` and `current`, line by line, before
 * lines are left out or wrapped. Each word is escaped already.
 */
export function markLines(earlier: string, current: string): MarkedLine[] {
  const eLines = earlier.split("\n");
  const cLines = current.split("\n");
  const ew = wordsOf(earlier);
  const cw = wordsOf(current);
  const pairs = matchWords(
    ew.map((word) => word.word),
    cw.map((word) => word.word),
  );
  const spacing = spacingOf(earlier, current, ew, cw, pairs).lines;
  const matchedLines = new Set(pairs.map(([i]) => ew[i].line));
  const ellipsis = (line: string): boolean => line.trim() === "\u2026";

  // Words in the order they stand: at each gap, and before the first
  // match and after the last, those only the earlier text holds, then
  // those only the current one holds, then the match.
  type Token = { kind: Kind; e: number | null; c: number | null };
  const tokens: Token[] = [];
  let lastE = -1;
  let lastC = -1;
  for (const [ei, cj] of [...pairs, [ew.length, cw.length] as [number, number]]) {
    for (let i = lastE + 1; i < ei; i += 1) tokens.push({ kind: "gone", e: i, c: null });
    for (let j = lastC + 1; j < cj; j += 1) tokens.push({ kind: "new", e: null, c: j });
    if (ei < ew.length) tokens.push({ kind: "same", e: ei, c: cj });
    lastE = ei;
    lastC = cj;
  }

  // The lines: those of the current text, each line only the earlier
  // text held standing on its own where it stood.
  type Line = MarkedLine & { c: number | null; eOnly: number | null; last: Token | null };
  const lines: Line[] = [];
  let line: Line | null = null;
  let shownC = -1;
  const open = (indent: string, c: number | null, eOnly: number | null): Line => {
    line = { indent, segments: [], c, eOnly, last: null };
    lines.push(line);
    return line;
  };
  const toC = (c: number): Line => {
    // The current text's lines with no word before it stand empty.
    for (let blank = shownC + 1; blank < c; blank += 1) open("", blank, null);
    shownC = Math.max(shownC, c);
    return open(indentOf(cLines[c]), c, null);
  };
  // The white space a word's own text holds before it, where the word
  // before it in that text stands right before it on the printed line
  // and on the same line of that text; one space otherwise.
  const sepOf = (token: Token, last: Token | null): string => {
    if (last === null) return "";
    const j = token.c;
    if (token.kind !== "gone" && last.kind !== "gone" && j !== null && last.c === j - 1 && cw[j - 1].line === cw[j].line) {
      return between(current, cw, j - 1);
    }
    const i = token.e;
    if (token.kind !== "new" && last.kind !== "new" && i !== null && last.e === i - 1 && ew[i - 1].line === ew[i].line) {
      return between(earlier, ew, i - 1);
    }
    return " ";
  };
  for (const token of tokens) {
    let into: Line;
    const now = line as Line | null;
    if (token.c !== null) {
      const at = cw[token.c].line;
      into = now !== null && now.eOnly === null && now.c === at ? now : toC(at);
    } else {
      // A word gone.
      const at = ew[token.e as number].line;
      if (!matchedLines.has(at)) into = now !== null && now.eOnly === at ? now : open(indentOf(eLines[at]), null, at);
      // A word gone from a line that keeps a matched word stands on the
      // line where the gap is.
      else if (now === null) into = toC(0);
      else if (now.eOnly !== null) into = shownC < 0 ? toC(0) : open(indentOf(cLines[shownC]), shownC, null);
      else into = now;
    }
    const word =
      token.c !== null
        ? escapeWord(cw[token.c].word, ellipsis(cLines[cw[token.c].line]))
        : escapeWord(ew[token.e as number].word, ellipsis(eLines[ew[token.e as number].line]));
    into.segments.push({ word, kind: token.kind, sep: sepOf(token, into.last) });
    into.last = token;
  }
  for (let blank = shownC + 1; blank < cLines.length; blank += 1) open("", blank, null);
  return lines.map(({ indent, segments, c, eOnly }) => ({
    indent: segments.length === 0 ? "" : indent,
    segments,
    spacing: eOnly === null && c !== null && spacing.has(c),
  }));
}

/** A line's words with the marks put in: each run of words of one kind
 * that is not in both texts between its marks, each word after the white
 * space it keeps, the first after none. */
export function renderSegments(segments: readonly Segment[]): string {
  let said = "";
  let at = 0;
  while (at < segments.length) {
    const kind = segments[at].kind;
    if (at > 0) said += segments[at].sep;
    let words = segments[at++].word;
    while (at < segments.length && segments[at].kind === kind) words += segments[at].sep + segments[at++].word;
    said += kind === "gone" ? `[-${words}-]` : kind === "new" ? `{+${words}+}` : words;
  }
  return said;
}

/** Whether a line holds a mark the command added. */
function marked(line: MarkedLine): boolean {
  return line.segments.some((segment) => segment.kind !== "same");
}

/** The lines kept: each line with a mark or kept for its white space or
 * line break, with the lines next to it, each run of the others as one
 * null, which prints as `…`. */
export function elide(lines: readonly MarkedLine[]): (MarkedLine | null)[] {
  const shown = (line: MarkedLine): boolean => marked(line) || line.spacing === true;
  const keep = lines.map((_, at) => [at - 1, at, at + 1].some((near) => near >= 0 && near < lines.length && shown(lines[near])));
  const kept: (MarkedLine | null)[] = [];
  lines.forEach((line, at) => {
    if (keep[at]) kept.push(line);
    else if (at === 0 || keep[at - 1]) kept.push(null);
  });
  return kept;
}

/** A marked line wrapped at the width, broken only at white space, each
 * part after `indent` and the line's own white space, the marks closed at
 * each part's end and opened again at the next part's start. */
export function wrapMarked(line: MarkedLine, indent: string, width = WIDTH): string[] {
  if (line.segments.length === 0) return [""];
  const lead = indent + line.indent;
  const parts: string[] = [];
  let part: Segment[] = [];
  for (const segment of line.segments) {
    if (part.length > 0 && lead.length + renderSegments([...part, segment]).length > width) {
      parts.push(lead + renderSegments(part));
      part = [segment];
    } else part.push(segment);
  }
  parts.push(lead + renderSegments(part));
  return parts;
}

/** A plain text's lines, each wrapped at the width after `indent` and
 * its own white space, broken only at white space and keeping the rest
 * of it; a blank line stays empty. */
export function wrapText(text: string, indent: string, width = WIDTH): string[] {
  const lines: string[] = [];
  for (const source of text.split("\n")) {
    const trimmed = source.trimEnd();
    if (trimmed.trim() === "") {
      lines.push("");
      continue;
    }
    if (indent.length + trimmed.length <= width) {
      lines.push(indent + trimmed);
      continue;
    }
    const lead = indent + indentOf(trimmed);
    let part = "";
    for (const [, sep, word] of trimmed.slice(indentOf(trimmed).length).matchAll(/(\s*)(\S+)/g)) {
      if (part !== "" && lead.length + part.length + sep.length + word.length > width) {
        lines.push(lead + part);
        part = word;
      } else part = part === "" ? word : part + sep + word;
    }
    if (part !== "") lines.push(lead + part);
  }
  return lines;
}

/** Whether two texts hold the same words in the same order. */
export function sameWords(earlier: string, current: string): boolean {
  const a = wordsOf(earlier);
  const b = wordsOf(current);
  return a.length === b.length && a.every((word, at) => word.word === b[at].word);
}

/** The line that ends a marked text's entry where the white space or a
 * line break between two words matched next to each other differs. */
export const SPACING_NOTICE = "white space or line breaks also differ";

/** The marked text of `earlier` and `current` as printed: escaped,
 * marked, lines left out, then wrapped after `indent`, ending with the
 * notice where white space or a line break also differs. */
export function markedText(earlier: string, current: string, indent = "  ", width = WIDTH): string[] {
  const lines = markLines(earlier, current);
  const printed = elide(lines).flatMap((line) => (line === null ? [`${indent}\u2026`] : wrapMarked(line, indent, width)));
  if (lines.some((line) => line.spacing === true)) printed.push(`${indent}${SPACING_NOTICE}`);
  return printed;
}
