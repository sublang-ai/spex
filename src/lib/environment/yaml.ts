// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { LineCounter, parseDocument, visit } from "yaml";

/** Read a package input once, keeping the document for request edits.
 * Report one place to fix, without the parser's cascading errors (cli-13). */
export function readPackageYaml(text: string, coreOnly = false) {
  const lines = new LineCounter();
  const doc = parseDocument(text, {
    prettyErrors: false, uniqueKeys: true, lineCounter: lines, keepSourceTokens: true,
    ...(coreOnly && { schema: "core", resolveKnownTags: false }),
  });
  const [error, next] = doc.errors;
  if (error) {
    // An indented mapping after a scalar can make the parser treat the
    // preceding value as the start of a key. Point at the misplaced colon.
    let offset = error.code === "BLOCK_AS_IMPLICIT_KEY" && next?.code === "MULTILINE_IMPLICIT_KEY"
      ? next.pos[1] : error.pos[0];
    let opening: { offset: number; closer: string; label: string } | undefined;
    if (error.code === "MISSING_CHAR" || error.code === "BAD_INDENT") {
      visit(doc, {
        Node(_, node) {
          const token = node.srcToken;
          if (!token || node.range?.[1] !== error.pos[0]) return;
          let closer: string;
          let label: string;
          if (token.type === "flow-collection") {
            closer = token.start.type === "flow-map-start" ? "}" : "]";
            if (token.end.some((part) => part.source === closer)) return;
            label = token.start.source;
          } else if (token.type === "double-quoted-scalar" && error.message === 'Missing closing "quote') {
            closer = '"';
            label = "quote";
          } else if (token.type === "single-quoted-scalar" && error.message === "Missing closing 'quote") {
            closer = "'";
            label = "quote";
          } else return;
          // Nested unclosed collections can end at the same detection point.
          // The innermost opening is the first missing closer to repair.
          if (!opening || token.offset > opening.offset) opening = { offset: token.offset, closer, label };
        },
      });
    }
    if (opening) offset = opening.offset;
    if (offset >= text.length) offset = text.trimEnd().length;
    const { line, col } = lines.linePos(offset);
    let cause = opening ? `missing closing ${opening.closer} for ${opening.label} opened` : "invalid YAML";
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
    return { code: error.code, issue: { rule: "yaml", message: `${cause} at line ${line}, column ${col}` } };
  }
  // The YAML parser substitutes a fallback value for an unknown tag.
  // Publication must catch it even inside an ignored extension.
  const tag = coreOnly && doc.warnings.find((warning) => warning.code === "TAG_RESOLVE_FAILED");
  if (tag) {
    const { line, col } = lines.linePos(tag.pos[0]);
    return { issue: { rule: "yaml", message: `${tag.message} at line ${line}, column ${col} — use a YAML 1.2 core tag` } };
  }
  try {
    return { doc, value: doc.toJS() as unknown };
  } catch {
    // Unresolved or excessive alias expansion is detected during conversion.
    return { issue: { rule: "yaml", message: "cannot resolve YAML aliases" } };
  }
}
