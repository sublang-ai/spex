// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { LineCounter, parseDocument, visit } from "yaml";

/** Read a package input once, keeping the document for request edits.
 * Report one place to fix, without the parser's cascading errors (cli-13). */
export function readPackageYaml(text: string) {
  const lines = new LineCounter();
  const doc = parseDocument(text, { prettyErrors: false, uniqueKeys: true, lineCounter: lines });
  const [error, next] = doc.errors;
  if (error) {
    // An indented mapping after a scalar can make the parser treat the
    // preceding value as the start of a key. Point at the misplaced colon.
    let offset = error.code === "BLOCK_AS_IMPLICIT_KEY" && next?.code === "MULTILINE_IMPLICIT_KEY"
      ? next.pos[1] : error.pos[0];
    if (offset >= text.length) offset = text.trimEnd().length;
    const { line, col } = lines.linePos(offset);
    let cause = "invalid YAML";
    if (error.code === "DUPLICATE_KEY") {
      cause = "repeated key";
      visit(doc, {
        Scalar(role, node) {
          if (role !== "key" || node.range?.[0] !== offset) return;
          if (typeof node.value === "string" && /^[\w./-]+$/.test(node.value)) cause += ` "${node.value}"`;
          return visit.BREAK;
        },
      });
    }
    return { issue: { rule: "yaml", message: `${cause} at line ${line}, column ${col}` } };
  }
  try {
    return { doc, value: doc.toJS() as unknown };
  } catch {
    // Unresolved or excessive alias expansion is detected during conversion.
    return { issue: { rule: "yaml", message: "cannot resolve YAML aliases" } };
  }
}
