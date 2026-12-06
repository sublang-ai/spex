// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

/*
 * Guards package, DR-244 and DR-252: the reader of the XML TLC's
 * parser writes, on text of its shape.
 * guards-46
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { child, parseXml, textAt } from "./xml.js";
import { GuardError } from "./types.js";

function refused(text: string): string {
  try {
    parseXml(text);
  } catch (error) {
    assert.ok(error instanceof GuardError);
    return error.message;
  }
  return "";
}

describe("xml: the reader of TLC's parser's XML", () => {
  it("reads elements, their text with its entities, and empty elements", () => {
    const root = parseXml(
      '<?xml version="1.0" encoding="UTF-8" standalone="no"?><modules><RootModule>a_proofs</RootModule>' +
        "<context><entry><UID>1</UID><OpApplNode><text>a &lt; b &amp;&amp; c &#62; &#x41;</text><params/></OpApplNode></entry></context></modules>",
    );
    assert.equal(root.tag, "modules");
    assert.equal(textAt(root, "RootModule"), "a_proofs");
    const node = child(child(root, "context"), "entry")?.children[1];
    assert.equal(node?.tag, "OpApplNode");
    assert.equal(textAt(node, "text"), "a < b && c > A");
    assert.deepEqual(child(node, "params"), { tag: "params", children: [], text: "" });
    assert.equal(textAt(root, "nothing", "here"), undefined);
  });

  it("refuses what it does not read, so that nothing it skips can hide a unit", () => {
    assert.match(refused('<a x="1"></a>'), /a tag this reader does not take/);
    assert.match(refused("<a><b></a>"), /closes a where it is not open/);
    assert.match(refused("<a>"), /leaves a open/);
    assert.match(refused("<a/><b/>"), /a second root/);
    assert.match(refused("text<a/>"), /text outside its root/);
    assert.match(refused("<a>&nbsp;</a>"), /an unknown entity &nbsp;/);
    assert.match(refused("<a>&</a>"), /a lone &/);
    assert.equal(refused(""), "the XML holds no element");
  });
});
