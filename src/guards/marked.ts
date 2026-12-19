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
 * line only the earlier text held stands where it stood. A mark is
 * closed at each line's end and opened again at the next line's start.
 * What a text holds that reads as a mark, a backslash, and a line that
 * is `…` alone are printed with a backslash before them. Of the marked
 * text, every line with a mark is kept with the lines next to it, each
 * run of other lines standing as one `…`, and what is kept is wrapped
 * at 100 columns.
 */

/** The widest a wrapped line may be. */
export const WIDTH = 100;

/** A word of a text and the line it stands on, from 0. */
type Word = { word: string; line: number };

/** Where a word of the marked text comes from: both texts, the earlier
 * alone or the current alone. */
export type Kind = "same" | "gone" | "new";

/** A word as the marked text prints it. */
export type Segment = { word: string; kind: Kind };

/** A line of the marked text before it is wrapped: the white space it
 * starts with, and its words. */
export type MarkedLine = { indent: string; segments: Segment[] };

/** The words of a text, each with its line: runs of characters
 * without white space. */
export function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  text.split("\n").forEach((line, at) => {
    for (const word of line.split(/\s+/)) if (word !== "") words.push({ word, line: at });
  });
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
  const matchedLines = new Set(pairs.map(([i]) => ew[i].line));
  const ellipsis = (line: string): boolean => line.trim() === "\u2026";
  const fromE = (i: number): Segment => ({ word: escapeWord(ew[i].word, ellipsis(eLines[ew[i].line])), kind: "gone" });
  const fromC = (j: number, kind: Kind): Segment => ({ word: escapeWord(cw[j].word, ellipsis(cLines[cw[j].line])), kind });

  // Words in the order they stand: at each gap, those only the earlier
  // text holds, then those only the current one holds, then the match.
  type Token = { segment: Segment; e: number | null; c: number | null };
  const tokens: Token[] = [];
  let lastE = -1;
  let lastC = -1;
  for (const [ei, cj] of [...pairs, [ew.length, cw.length] as [number, number]]) {
    for (let i = lastE + 1; i < ei; i += 1) tokens.push({ segment: fromE(i), e: ew[i].line, c: null });
    for (let j = lastC + 1; j < cj; j += 1) tokens.push({ segment: fromC(j, "new"), e: null, c: cw[j].line });
    if (ei < ew.length) tokens.push({ segment: fromC(cj, "same"), e: null, c: cw[cj].line });
    lastE = ei;
    lastC = cj;
  }

  // The lines: those of the current text, each line only the earlier
  // text held standing on its own where it stood.
  type Line = MarkedLine & { c: number | null; eOnly: number | null };
  const lines: Line[] = [];
  let line: Line | null = null;
  let shownC = -1;
  const open = (indent: string, c: number | null, eOnly: number | null): Line => {
    line = { indent, segments: [], c, eOnly };
    lines.push(line);
    return line;
  };
  const toC = (c: number): Line => {
    // The current text's lines with no word before it stand empty.
    for (let blank = shownC + 1; blank < c; blank += 1) open("", blank, null);
    shownC = Math.max(shownC, c);
    return open(indentOf(cLines[c]), c, null);
  };
  for (const token of tokens) {
    let into: Line;
    if (token.c !== null) {
      const current = line as Line | null;
      into = current !== null && current.eOnly === null && current.c === token.c ? current : toC(token.c);
    } else if (!matchedLines.has(token.e as number)) {
      const current = line as Line | null;
      into = current !== null && current.eOnly === token.e ? current : open(indentOf(eLines[token.e as number]), null, token.e);
    } else {
      // A word gone from a line that keeps a matched word stands on the
      // line where the gap is.
      const current = line as Line | null;
      if (current === null) into = toC(0);
      else if (current.eOnly !== null) into = shownC < 0 ? toC(0) : open(indentOf(cLines[shownC]), shownC, null);
      else into = current;
    }
    into.segments.push(token.segment);
  }
  for (let blank = shownC + 1; blank < cLines.length; blank += 1) open("", blank, null);
  return lines.map(({ indent, segments }) => ({ indent: segments.length === 0 ? "" : indent, segments }));
}

/** A line's words with the marks put in: each run of words of one kind
 * that is not in both texts between its marks. */
export function renderSegments(segments: readonly Segment[]): string {
  const parts: string[] = [];
  let at = 0;
  while (at < segments.length) {
    const kind = segments[at].kind;
    const run: string[] = [];
    while (at < segments.length && segments[at].kind === kind) run.push(segments[at++].word);
    const words = run.join(" ");
    parts.push(kind === "gone" ? `[-${words}-]` : kind === "new" ? `{+${words}+}` : words);
  }
  return parts.join(" ");
}

/** Whether a line holds a mark the command added. */
function marked(line: MarkedLine): boolean {
  return line.segments.some((segment) => segment.kind !== "same");
}

/** The lines kept: each line with a mark and the lines next to it, each
 * run of the others as one null, which prints as `…`. */
export function elide(lines: readonly MarkedLine[]): (MarkedLine | null)[] {
  const keep = lines.map((_, at) => [at - 1, at, at + 1].some((near) => near >= 0 && near < lines.length && marked(lines[near])));
  const kept: (MarkedLine | null)[] = [];
  lines.forEach((line, at) => {
    if (keep[at]) kept.push(line);
    else if (at === 0 || keep[at - 1]) kept.push(null);
  });
  return kept;
}

/** A marked line wrapped at the width, each part after `indent` and the
 * line's own white space, the marks closed at each part's end and
 * opened again at the next part's start. */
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
 * its own white space; a blank line stays empty. */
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
    for (const word of trimmed.split(/\s+/).filter((one) => one !== "")) {
      if (part !== "" && lead.length + part.length + 1 + word.length > width) {
        lines.push(lead + part);
        part = word;
      } else part = part === "" ? word : `${part} ${word}`;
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

/** The marked text of `earlier` and `current` as printed: escaped,
 * marked, lines left out, then wrapped after `indent`. */
export function markedText(earlier: string, current: string, indent = "  ", width = WIDTH): string[] {
  return elide(markLines(earlier, current)).flatMap((line) => (line === null ? [`${indent}\u2026`] : wrapMarked(line, indent, width)));
}
