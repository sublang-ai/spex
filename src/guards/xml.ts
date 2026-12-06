// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the smallest reader of the XML
 * that TLC's parser writes of a module (`tla2sany.xml.XMLExporter`),
 * enough to tell what a proof file holds. That XML has elements, text
 * and the five predefined entities, and no attribute but in its
 * declaration; this reads exactly that and refuses what it cannot
 * read, so nothing it skips can hide a unit. It adds no dependency.
 */

import { GuardError } from "./types.js";

/** One element: its name, its child elements in order and the text
 * directly inside it, its entities read. */
export type XmlElement = { tag: string; children: XmlElement[]; text: string };

const ENTITIES: Readonly<Record<string, string>> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

/** Text with its entities read: the five named ones and numeric ones. */
function decoded(text: string, at: number): string {
  return text.replace(/&(#x[0-9A-Fa-f]+|#[0-9]+|[A-Za-z]+);|&/g, (whole, name: string | undefined) => {
    if (name === undefined) throw new GuardError(`the XML holds a lone & near character ${at}`);
    if (name.startsWith("#x")) return String.fromCodePoint(Number.parseInt(name.slice(2), 16));
    if (name.startsWith("#")) return String.fromCodePoint(Number.parseInt(name.slice(1), 10));
    const named = ENTITIES[name];
    if (named === undefined) throw new GuardError(`the XML holds an unknown entity ${whole} near character ${at}`);
    return named;
  });
}

/**
 * Read an XML document into its root element. Throws a GuardError
 * where the text is not XML of this shape: an attribute on an
 * element, a tag that does not close, or text outside the root.
 */
export function parseXml(text: string): XmlElement {
  const markup = /<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([A-Za-z_][\w.:-]*)(\s*)(\/?)>|</g;
  const open: XmlElement[] = [];
  let root: XmlElement | null = null;
  let last = 0;
  const textUntil = (end: number): void => {
    const between = text.slice(last, end);
    if (between === "") return;
    const top = open[open.length - 1];
    if (top === undefined) {
      if (between.trim() !== "") throw new GuardError(`the XML holds text outside its root near character ${last}`);
      return;
    }
    top.text += decoded(between, last);
  };
  for (const found of text.matchAll(markup)) {
    const at = found.index;
    textUntil(at);
    last = at + found[0].length;
    const [whole, cdata, closing, tag, , empty] = found as unknown as (string | undefined)[] & [string];
    if (whole.startsWith("<?") || whole.startsWith("<!--")) continue;
    if (cdata !== undefined) {
      const top = open[open.length - 1];
      if (top === undefined) throw new GuardError(`the XML holds text outside its root near character ${at}`);
      top.text += cdata;
      continue;
    }
    if (tag === undefined) throw new GuardError(`the XML holds a tag this reader does not take near character ${at}`);
    if (closing === "/") {
      const top = open.pop();
      if (top === undefined || top.tag !== tag) throw new GuardError(`the XML closes ${tag} where it is not open, near character ${at}`);
      if (open.length === 0) root = top;
      continue;
    }
    if (open.length === 0 && root !== null) {
      throw new GuardError(`the XML holds a second root near character ${at}`);
    }
    const element: XmlElement = { tag, children: [], text: "" };
    open[open.length - 1]?.children.push(element);
    if (empty === "/") {
      if (open.length === 0) root = element;
    } else open.push(element);
  }
  textUntil(text.length);
  if (open.length > 0) throw new GuardError(`the XML leaves ${open[open.length - 1].tag} open`);
  if (root === null) throw new GuardError("the XML holds no element");
  return root;
}

/** The first child element named `tag`, or undefined. */
export function child(element: XmlElement | undefined, tag: string): XmlElement | undefined {
  return element?.children.find((one) => one.tag === tag);
}

/** The text of the element at `path` under `element`, trimmed, or
 * undefined where there is none. */
export function textAt(element: XmlElement | undefined, ...path: string[]): string | undefined {
  let at = element;
  for (const tag of path) at = child(at, tag);
  return at?.text.trim();
}
