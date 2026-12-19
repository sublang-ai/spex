// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-258: the marked text of an item's earlier and
 * current wording that `spex approve` prints (guards-86): the words
 * matched with their tie-breaks, the marks at each gap and line end,
 * what is escaped, the lines left out and the wrapping.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { SPACING_NOTICE, elide, escapeWord, markLines, markedText, matchWords, sameWords, spacingChanges, wordsOf, wrapMarked, wrapText } from "./marked.js";

describe("the marked text of an item's two wordings", () => {
  it("splits words at white space, each with its line", () => {
    assert.deepEqual(wordsOf("a  b\n\n\tc"), [
      { word: "a", line: 0, start: 0, end: 1 },
      { word: "b", line: 0, start: 3, end: 4 },
      { word: "c", line: 2, start: 7, end: 8 },
    ]);
    assert.equal(sameWords("a b\nc", "a  b c"), true);
    assert.equal(sameWords("a b", "a c"), false);
  });

  it("matches a longest common subsequence, earlier positions in the earlier text first, then in the current text", () => {
    assert.deepEqual(matchWords(["a", "b", "a"], ["a"]), [[0, 0]]);
    assert.deepEqual(matchWords(["a"], ["a", "b", "a"]), [[0, 0]]);
    assert.deepEqual(matchWords(["a", "b"], ["b", "a"]), [[0, 1]]);
    assert.deepEqual(matchWords(["x", "a", "b"], ["a", "b", "a"]), [
      [1, 0],
      [2, 1],
    ]);
    // The longest wins over an earlier one.
    assert.deepEqual(matchWords(["b", "c", "a", "b", "c"], ["a", "b", "c"]), [
      [2, 0],
      [3, 1],
      [4, 2],
    ]);
    assert.deepEqual(matchWords([], ["a"]), []);
  });

  it("puts the words gone before the words added at each gap", () => {
    assert.deepEqual(markedText("a b c", "a X Y c"), ["  a [-b-] {+X Y+} c"]);
    assert.deepEqual(markedText("a b c", "a c"), ["  a [-b-] c"]);
    assert.deepEqual(markedText("a c", "a b c"), ["  a {+b+} c"]);
  });

  it("puts the words gone before the words added before the first match and after the last", () => {
    assert.deepEqual(markedText("x alpha beta", "x beta alpha"), ["  x {+beta+} alpha [-beta-]"]);
    assert.deepEqual(markedText("b c", "a c"), ["  [-b-] {+a+} c"]);
    assert.deepEqual(markedText("a b", "a c"), ["  a [-b-] {+c+}"]);
    // With no word matched, the earlier line stands on its own.
    assert.deepEqual(markedText("a", "b"), ["  [-a-]", "  {+b+}"]);
  });

  it("keeps each line where white space or a line break between words matched next to each other differs, with the lines next to it, and ends with the notice", () => {
    const earlier = ["l0", "l1 word", "l2", "l3", "l4", "l5 one", "two l6", "l7", "l8", "l9"].join("\n");
    // l1's word replaced; four lines on, the break between `one` and
    // `two` moved after `two`.
    const current = earlier.replace("l1 word", "l1 WORD").replace("one\ntwo l6", "one two\nl6");
    assert.deepEqual(markedText(earlier, current), [
      "  l0",
      "  l1 [-word-] {+WORD+}",
      "  l2",
      "  \u2026",
      "  l4",
      "  l5 one two",
      "  l6",
      "  l7",
      "  \u2026",
      `  ${SPACING_NOTICE}`,
    ]);
    assert.deepEqual([...spacingChanges(earlier, current).lines], [5, 6]);
  });

  it("keeps a line's own spacing, and gives the notice where spacing differs on a marked line too", () => {
    assert.deepEqual(markedText("A B C", "A  B D"), ["  A  B [-C-] {+D+}", `  ${SPACING_NOTICE}`]);
    assert.deepEqual(markedText("A  B C", "A  B D"), ["  A  B [-C-] {+D+}"]);
    // Spacing beside an unmatched word is no matched pair's spacing.
    assert.deepEqual(markedText("A X B", "A  B"), ["  A [-X-] B"]);
    // Next to a word gone and a word kept, one space stands.
    assert.deepEqual(markedText("A  X", "A Y"), ["  A [-X-] {+Y+}"]);
    // The earlier text's own spacing within a run of words gone.
    assert.deepEqual(markedText("a b  c d", "a d"), ["  a [-b  c-] d"]);
    assert.equal(spacingChanges("a b", "a b").differs, false);
    assert.equal(spacingChanges("a b", "a\tb").differs, true);
  });

  it("wraps only at white space, keeping the spacing within each printed line and the text's own line breaks", () => {
    const words = Array.from({ length: 30 }, (_, at) => `w${at}`);
    const earlier = `${words.join("  ")}\nnext`;
    const current = earlier.replace("w29", "W29");
    const lines = markedText(earlier, current);
    assert.ok(lines.length > 2, lines.join("\n"));
    assert.ok(lines.every((line) => line.length <= 100), lines.join("\n"));
    assert.ok(lines.slice(0, -2).every((line) => /^ {2}\S/.test(line) && !/\S \S/.test(line.trim())), lines.join("\n"));
    assert.equal(lines.at(-1), "  next");
    assert.ok(lines.at(-2)?.endsWith("w28 [-w29-] {+W29+}"), lines.join("\n"));
    const plain = wrapText(`- ${words.join("  ")}`, "  ");
    assert.ok(plain.length > 1);
    assert.ok(plain[0].startsWith("  - w0  w1  w2"), plain.join("\n"));
    assert.ok(plain.every((line) => line.length <= 100 && !/\S \S/.test(line.trim().slice(2))), plain.join("\n"));
    // A word wider than the line stands alone, unbroken.
    assert.deepEqual(wrapText(`a ${"x".repeat(120)} b`, "  "), ["  a", `  ${"x".repeat(120)}`, "  b"]);
  });

  it("keeps the current text's lines, a line only the earlier text held standing where it stood, and closes a mark at each line's end", () => {
    // A word gone stands on the current line of the next word of its
    // line that stays, or of the last where none follows.
    assert.deepEqual(markedText("l1 X1\nX2\nX3 l3", "l1 Y1\nY2\nY3 l3"), [
      "  l1 [-X1-]",
      "  [-X2-]",
      "  {+Y1+}",
      "  {+Y2+}",
      "  [-X3-] {+Y3+} l3",
    ]);
    assert.deepEqual(markedText("### lock-3\n\nNo transfer.", "### lock-3\n\ntransfer."), ["  \u2026", "", "  [-No-] transfer."]);
    assert.deepEqual(markedText("a X\nb c", "a\nY b c"), ["  a [-X-]", "  {+Y+} b c"]);
    assert.deepEqual(markedText("a\nb\nc", "a\nc"), ["  a", "  [-b-]", "  c"]);
    assert.deepEqual(markedText("a b\nc d", "a d"), ["  a [-b c-] d"]);
    // White space of any kind at a line's start stays.
    assert.deepEqual(markedText("\u3000a b", "\u3000a c"), ["  \u3000a [-b-] {+c+}"]);
    // A line's own white space at its start stays, a blank line stays
    // blank, and a line two from a mark is left out.
    assert.deepEqual(markedText("- a\n  b c\n\nd", "- a\n  b X\n\nd"), ["  - a", "    b [-c-] {+X+}", "", "  \u2026"]);
  });

  it("keeps the white space a line of the current text ends with, and a line of white space alone", () => {
    // A hard break made by trailing spaces is seen.
    assert.deepEqual(markedText("A C\nB", "A D  \nB"), ["  A [-C-] {+D+}  ", "  B"]);
    assert.notDeepEqual(markedText("A C\nB", "A D  \nB"), markedText("A C\nB", "A D\nB"));
    // Trailing white space beside no matched pair gives no notice; the
    // same white space between words matched next to each other does.
    assert.ok(!markedText("A C\nB", "A D  \nB").includes(`  ${SPACING_NOTICE}`));
    assert.deepEqual(markedText("A\nB X", "A  \nB Y"), ["  A  ", "  B [-X-] {+Y+}", `  ${SPACING_NOTICE}`]);
    // A line of white space alone stays, after the indent; an empty one
    // stays empty.
    assert.deepEqual(markedText("a\n\nb c", "a\n \t\nb C"), ["  a", "   \t", "  b [-c-] {+C+}", `  ${SPACING_NOTICE}`]);
    assert.deepEqual(markedText("a\n\nb c", "a\n\nb C"), ["  \u2026", "", "  b [-c-] {+C+}"]);
    // Only the last printed part of a wrapped line ends with it.
    const words = Array.from({ length: 30 }, (_, at) => `w${at}`).join(" ");
    const lines = markedText(`${words} x`, `${words} y  `);
    assert.ok(lines.length > 1, lines.join("\n"));
    assert.ok(lines.slice(0, -1).every((line) => !line.endsWith(" ")), lines.join("\n"));
    assert.ok(lines.at(-1)?.endsWith("[-x-] {+y+}  "), lines.join("\n"));
  });

  it("puts words gone before words added on one printed line, and words gone on the line of the next word of their own line that stays", () => {
    assert.deepEqual(markedText("a X b", "a Y\nb"), ["  a {+Y+}", "  [-X-] b"]);
    assert.deepEqual(markedText("a X b", "a Y b"), ["  a [-X-] {+Y+} b"]);
  });

  it("escapes a text's own marks, its backslashes and a line of … alone, and counts only the command's marks", () => {
    assert.equal(escapeWord("[-x-]", false), "\\[-x\\-]");
    assert.equal(escapeWord("{+y+}", false), "\\{+y\\+}");
    assert.equal(escapeWord("a\\b", false), "a\\\\b");
    assert.equal(escapeWord("\u2026", true), "\\\u2026");
    assert.equal(escapeWord("\u2026", false), "\u2026");
    const lines = markLines("[-a-] b\n\u2026\nc", "[-a-] b\n\u2026\nC");
    assert.deepEqual(lines.map((line) => line.segments.map((segment) => segment.word)), [["\\[-a\\-]", "b"], ["\\\u2026"], ["c"], ["C"]]);
    // A line holding only a text's own marks is no marked line.
    const far = "[-x-] {+y+}\n1\n2\n3\nend";
    assert.deepEqual(markedText(far, far.replace("end", "END")), ["  \u2026", "  3", "  [-end-]", "  {+END+}"]);
    // A line that wrapping leaves with `…` alone, but for white space.
    const context = `${"x".repeat(98)} \u2026`;
    assert.deepEqual(markedText(`${context}\na`, `${context}\nb`), [`  ${"x".repeat(98)}`, "  \\\u2026", "  [-a-]", "  {+b+}"]);
  });

  it("leaves out each run of lines far from a mark, one … in its place", () => {
    const earlier = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => `line ${n}`).join("\n");
    const current = earlier.replace("line 5", "line five");
    assert.deepEqual(markedText(earlier, current), ["  \u2026", "  line 4", "  line [-5-] {+five+}", "  line 6", "  \u2026"]);
    const first = earlier.replace("line 0", "line zero");
    assert.deepEqual(markedText(earlier, first), ["  line [-0-] {+zero+}", "  line 1", "  \u2026"]);
    assert.deepEqual(elide(markLines("a\nb", "a\nb")), [null]);
  });

  it("wraps at 100 columns after lines are left out, the marks closed and opened again at each wrap", () => {
    const words = Array.from({ length: 30 }, (_, at) => `word${at}`);
    const earlier = words.join(" ");
    const current = words.map((word, at) => (at >= 10 ? word.toUpperCase() : word)).join(" ");
    const lines = markedText(earlier, current);
    assert.ok(lines.every((line) => line.length <= 100), lines.join("\n"));
    assert.ok(lines.length > 1);
    for (const line of lines) {
      const opened = (line.match(/\[-|\{\+/g) ?? []).length;
      const closed = (line.match(/-\]|\+\}/g) ?? []).length;
      assert.equal(opened, closed, line);
    }
    assert.ok(lines[0].startsWith("  word0 word1"));
    assert.deepEqual(wrapMarked({ indent: "", segments: [] }, "  "), [""]);
  });

  it("fits a line's last word with the white space the line ends with, a hard break kept within 100 columns", () => {
    const segments = (last: string) => [
      { word: "x".repeat(92), kind: "same" as const, sep: "" },
      { word: last, kind: "new" as const, sep: " " },
    ];
    // 2 + 92 + 1 + `{+y+}` is 100 columns: it fits with no white space
    // after it and wraps where two spaces follow.
    assert.deepEqual(wrapMarked({ indent: "", segments: segments("y") }, "  "), [`  ${"x".repeat(92)} {+y+}`]);
    assert.deepEqual(wrapMarked({ indent: "", segments: segments("y"), trail: "  " }, "  "), [`  ${"x".repeat(92)}`, "  {+y+}  "]);
    // Two columns shorter, it fits with the two spaces, at 100 columns.
    const fits = wrapMarked({ indent: "", segments: [{ ...segments("y")[0], word: "x".repeat(90) }, segments("y")[1]], trail: "  " }, "  ");
    assert.deepEqual(fits, [`  ${"x".repeat(90)} {+y+}  `]);
    assert.equal(fits[0].length, 100);
  });

  it("fits a plain line's last word with the white space the line ends with, a hard break kept within 100 columns", () => {
    // 2 + 96 + 1 + 1 is 100 columns: it fits with no white space after it
    // and wraps where two spaces follow.
    assert.deepEqual(wrapText(`${"x".repeat(96)} y`, "  "), [`  ${"x".repeat(96)} y`]);
    assert.deepEqual(wrapText(`${"x".repeat(96)} y  `, "  "), [`  ${"x".repeat(96)}`, "  y  "]);
    const fits = wrapText(`${"x".repeat(94)} y  `, "  ");
    assert.deepEqual(fits, [`  ${"x".repeat(94)} y  `]);
    assert.equal(fits[0].length, 100);
    // Where the line also wraps before its last word.
    const words = `${"w ".repeat(48)}${"x".repeat(96)} y  `;
    assert.ok(wrapText(words, "  ").every((line) => line.length <= 100), wrapText(words, "  ").join("\n"));
    assert.deepEqual(wrapText(words, "  ").slice(-2), [`  ${"x".repeat(96)}`, "  y  "]);
  });

  it("wraps a plain text line by line, each after its own white space", () => {
    assert.deepEqual(wrapText("a  b\n\n  c", "  "), ["  a  b", "", "    c"]);
    // White space at a line's end, a line of white space alone and
    // white space of any kind at a line's start stay; at a break wrapping
    // makes, it goes.
    assert.deepEqual(wrapText("a  \n \t\n\u3000b", "  "), ["  a  ", "   \t", "  \u3000b"]);
    assert.deepEqual(wrapText(`${"x".repeat(97)}  y  `, "  "), [`  ${"x".repeat(97)}`, "  y  "]);
    const long = `- ${"word ".repeat(30).trim()}`;
    const wrapped = wrapText(long, "  ");
    assert.ok(wrapped.length > 1);
    assert.ok(wrapped.every((line) => line.length <= 100 && line.startsWith("  ")));
  });
});
