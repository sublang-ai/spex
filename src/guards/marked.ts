// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package (guards-86), DR-258: an item's earlier and current
 * text as one marked text. The words of both stand in order, matched by
 * a longest common subsequence of word occurrences that prefers earlier
 * positions in the earlier text, then in the current one. At each gap,
 * and before the first match and after the last, the words only the
 * earlier text holds stand between `[-` and `-]` and those only the
 * current one holds between `{+` and `+}`, words gone before words added
 * where both stand on one printed line. A matched word
 * stands once, on the lines of the current text; words gone from a line
 * of the earlier text stand on the current line of the next word of
 * that line that stays, or of the last where none follows, and a line
 * of the earlier text none of whose words stays stands as a line of its
 * own where it stood. A mark is closed at
 * each line's end, and at each break wrapping makes, and opened again
 * at the next line's start. What a text holds that reads as a mark, a
 * backslash, and a printed line that is `…` alone, as the text holds it
 * or as wrapping leaves it, are printed with a backslash before them.
 * Of the marked text, every line with a mark, and every line of the
 * current text from the first to the second of two words matched next
 * to each other whose white space or line break differs, is kept with
 * the lines next to it, each run of other lines standing as one `…`;
 * such a difference ends the text with a notice. What is kept is
 * wrapped at 100 columns, only at white space; within a printed line,
 * a line's own leading white space stays, and between two words stands
 * the current text's white space where they stand next to each other
 * in it, the earlier text's where both are gone and stand next to each
 * other in it, and one space elsewhere; the white space a line of the
 * current text ends with, or is, ends the last printed part of it.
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
 * starts with, its words, the white space the line of the current text
 * ends with, or is, where this is the last printed line of it, and
 * whether it is kept for its white space or line break. */
export type MarkedLine = { indent: string; segments: Segment[]; trail?: string; spacing?: boolean };

/** The words of a text, each with its line and place: runs of
 * characters without white space. */
export function wordsOf(text: string): Word[] {
  const words: Word[] = [];
  let line = 0;
  // The next line break, found once and passed only by the words after
  // it, so that a long line is not scanned again for each word.
  let next = text.indexOf("\n");
  const pattern = /\S+/g;
  for (let match = pattern.exec(text); match !== null; match = pattern.exec(text)) {
    while (next >= 0 && next < match.index) {
      line += 1;
      next = text.indexOf("\n", next + 1);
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
  // L[i][j]: the length of a longest common subsequence of a[i:] and
  // b[j:], never more than the shorter list's length.
  const width = m + 1;
  const L = Math.min(n, m) < 0xffff ? new Uint16Array((n + 1) * width) : new Uint32Array((n + 1) * width);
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

/** The white space a line starts with, of whatever kind. */
function indentOf(line: string): string {
  return /^\s*/.exec(line)?.[0] ?? "";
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
  // The current text's white space between two of its words that
  // stand next to each other in it and on the printed line, the earlier
  // text's between two words gone that do so in it, one space elsewhere.
  const sepOf = (token: Token, last: Token | null): string => {
    if (last === null) return "";
    const j = token.c;
    if (token.kind !== "gone" && last.kind !== "gone" && j !== null && last.c === j - 1 && cw[j - 1].line === cw[j].line) {
      return between(current, cw, j - 1);
    }
    const i = token.e;
    if (token.kind === "gone" && last.kind === "gone" && i !== null && last.e === i - 1 && ew[i - 1].line === ew[i].line) {
      return between(earlier, ew, i - 1);
    }
    return " ";
  };
  // Each token's next matched word and the one before it, by their
  // place among the tokens, -1 for none.
  const nextSame: number[] = new Array<number>(tokens.length).fill(-1);
  const lastSame: number[] = new Array<number>(tokens.length).fill(-1);
  for (let at = tokens.length - 2; at >= 0; at -= 1) nextSame[at] = tokens[at + 1].kind === "same" ? at + 1 : nextSame[at + 1];
  for (let at = 1; at < tokens.length; at += 1) lastSame[at] = tokens[at - 1].kind === "same" ? at - 1 : lastSame[at - 1];
  const cLineOf = (at: number): number => cw[tokens[at].c as number].line;
  /** The line of the current text `c` as it stands now, or a new one. */
  const onC = (c: number): Line => {
    const now = line as Line | null;
    return now !== null && now.eOnly === null && now.c === c ? now : toC(c);
  };
  const put = (into: Line, token: Token): void => {
    const word =
      token.c !== null
        ? escapeWord(cw[token.c].word, ellipsis(cLines[cw[token.c].line]))
        : escapeWord(ew[token.e as number].word, ellipsis(eLines[ew[token.e as number].line]));
    into.segments.push({ word, kind: token.kind, sep: sepOf(token, into.last) });
    into.last = token;
  };
  // Words gone from a line that keeps a matched word, waiting for the
  // current line they stand on.
  let waiting: { token: Token; on: number }[] = [];
  const release = (into: Line): void => {
    for (const { token } of waiting) put(into, token);
    waiting = [];
  };
  tokens.forEach((token, at) => {
    if (token.kind === "gone") {
      const from = ew[token.e as number].line;
      if (!matchedLines.has(from)) {
        const now = line as Line | null;
        put(now !== null && now.eOnly === from ? now : open(indentOf(eLines[from]), null, from), token);
      } else if (nextSame[at] >= 0 && ew[tokens[nextSame[at]].e as number].line === from) {
        // A word gone before a word of its line that stays stands on
        // the current line of that word, right before what the gap there
        // adds.
        waiting.push({ token, on: cLineOf(nextSame[at]) });
      } else {
        // After the last word of its line that stays, on that word's
        // current line: only words gone from that line stand between.
        put(onC(cLineOf(lastSame[at])), token);
      }
      return;
    }
    const on = cw[token.c as number].line;
    if (waiting.length > 0 && waiting[0].on === on) release(onC(on));
    put(onC(on), token);
  });
  for (let blank = shownC + 1; blank < cLines.length; blank += 1) open("", blank, null);
  // The white space a line of the current text ends with, or is, stands
  // at the end of the last printed line of it.
  const lastOf = new Map<number, number>();
  lines.forEach(({ c, eOnly }, at) => {
    if (eOnly === null && c !== null) lastOf.set(c, at);
  });
  return lines.map(({ indent, segments, c, eOnly }, at) => ({
    indent: segments.length === 0 ? "" : indent,
    segments,
    trail: eOnly === null && c !== null && lastOf.get(c) === at ? cLines[c].slice(cLines[c].trimEnd().length) : "",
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
 * each part's end and opened again at the next part's start, a part
 * that wrapping leaves with `…` alone printed with a backslash before it,
 * and the white space the line ends with after the last part; a line of
 * white space alone stands after `indent`, an empty one stays empty. */
export function wrapMarked(line: MarkedLine, indent: string, width = WIDTH): string[] {
  const trail = line.trail ?? "";
  if (line.segments.length === 0) return [trail === "" ? "" : indent + trail];
  const lead = indent + line.indent;
  const parts: Segment[][] = [];
  let part: Segment[] = [];
  line.segments.forEach((segment, at) => {
    // The last word fits only with the white space the line ends with.
    const after = at === line.segments.length - 1 ? trail.length : 0;
    if (part.length > 0 && lead.length + renderSegments([...part, segment]).length + after > width) {
      parts.push(part);
      part = [segment];
    } else part.push(segment);
  });
  parts.push(part);
  return parts.map(
    (words, at) =>
      lead +
      renderSegments(words.length === 1 && words[0].word === "\u2026" ? [{ ...words[0], word: "\\\u2026" }] : words) +
      (at === parts.length - 1 ? trail : ""),
  );
}

/** A plain text's lines, each wrapped at the width after `indent`,
 * broken only at white space, each printed line keeping the white space
 * the text holds but where wrapping breaks it; an empty line stays
 * empty. */
export function wrapText(text: string, indent: string, width = WIDTH): string[] {
  const lines: string[] = [];
  for (const source of text.split("\n")) {
    if (source === "") {
      lines.push("");
      continue;
    }
    const content = source.trimEnd();
    if (indent.length + source.length <= width) {
      lines.push(indent + source);
      continue;
    }
    const lead = indent + indentOf(content);
    const tail = source.length - content.length;
    const words = [...content.slice(indentOf(content).length).matchAll(/(\s*)(\S+)/g)];
    let part = "";
    for (const [at, [, sep, word]] of words.entries()) {
      // The last word fits only with the white space the line ends with.
      const after = at === words.length - 1 ? tail : 0;
      if (part !== "" && lead.length + part.length + sep.length + word.length + after > width) {
        lines.push(lead + part);
        part = word;
      } else part = part === "" ? word : part + sep + word;
    }
    lines.push(lead + part + source.slice(content.length));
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
