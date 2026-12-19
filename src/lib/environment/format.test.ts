// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// A format 2 catalog determines public entries during migration
// (environments-79). Support stays private and peers remain public.

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { makeRelease } from "../../testing/index.js";
import { packRelease, unpackRelease } from "./archive.js";
import { migrateRelease } from "./migrate.js";
import { readRelease, readPublishableRelease } from "./index.js";
import { parseManifest, providedArtifacts, type Manifest } from "./format.js";

const scratches: string[] = [];
after(() => {
  for (const dir of scratches) rmSync(dir, { recursive: true, force: true });
});

function manifestOf(artifacts: Record<string, unknown>, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { format: 2, org: "acme", name: "widgets", version: "1.0.0", ...extra, artifacts };
}

/** A parsed manifest, failing the test with its issues if refused. */
function parsed(raw: Record<string, unknown>): Manifest {
  const { manifest, issues } = parseManifest(raw);
  assert.ok(manifest, JSON.stringify(issues));
  return manifest;
}

const PLAYBOOK_AND_SKILL = { build: { kind: "playbook", language: "en" }, tip: { kind: "skill", language: "en" } };

describe("provides", () => {
  it("is accepted alongside dependencies and artifacts", () => {
    const manifest = parsed(manifestOf(PLAYBOOK_AND_SKILL, { dependencies: { "acme/base": "^1.0.0" }, provides: ["playbook", "skill"] }));
    assert.deepEqual(manifest.provides, ["playbook", "skill"]);
  });

  it("is absent from a manifest without it", () => {
    const manifest = parsed(manifestOf(PLAYBOOK_AND_SKILL));
    assert.equal("provides" in manifest, false);
  });

  it("refuses an empty list, telling the author to list the kinds or leave it out", () => {
    const { manifest, issues } = parseManifest(manifestOf(PLAYBOOK_AND_SKILL, { provides: [] }));
    assert.equal(manifest, null);
    assert.deepEqual(issues, [{ path: "meta.yaml", rule: "provides", message: "provides is an empty list — list the kinds the package provides, or leave it out" }]);
  });

  it("reads a kind listed twice once: still a nonempty list of the five kinds", () => {
    assert.deepEqual(parsed(manifestOf(PLAYBOOK_AND_SKILL, { provides: ["skill", "playbook", "skill"] })).provides, ["skill", "playbook"]);
  });

  it("refuses a non-list and an unknown kind, naming the rule", () => {
    const cases: { label: string; provides: unknown; message: RegExp }[] = [
      { label: "a kind alone", provides: "spec", message: /provides is not a list of artifact kinds/ },
      { label: "a mapping", provides: { spec: true }, message: /provides is not a list of artifact kinds/ },
      { label: "an empty value", provides: null, message: /provides is not a list of artifact kinds/ },
      { label: "an unknown kind", provides: ["spec", "widget"], message: /provides kind "widget" is not one of source, spec, skill, playbook, applet/ },
      { label: "a kind that is no string", provides: [3], message: /provides kind 3 is not one of/ },
    ];
    for (const { label, provides, message } of cases) {
      const { manifest, issues } = parseManifest(manifestOf(PLAYBOOK_AND_SKILL, { provides }));
      assert.equal(manifest, null, label);
      assert.ok(issues.some((issue) => issue.rule === "provides" && issue.path === "meta.yaml" && message.test(issue.message)), `${label}: ${JSON.stringify(issues)}`);
    }
  });

  it("is preserved as explicit public paths when a legacy folder is migrated and archived", async () => {
    const root = mkdtempSync(join(tmpdir(), "spex-provides-"));
    scratches.push(root);
    const dir = await makeRelease(join(root, "widgets"), manifestOf({
      widgets: { kind: "spec", language: "en" },
      tip: { kind: "skill", language: "en" },
    }, { provides: ["skill"] }), {
      "specs/en/widgets.md": "# widgets: Widgets\n\n## Intent\n\nWidgets spin.\n\n## External Behavior\n\n### widgets-1\n\nThe widget shall spin.\n\n## Verification\n\n### widgets-2\n\nWhen spun, the suite shall assert it spins [[widgets-1](#widgets-1)].\n",
      "skills/en/tip/SKILL.md": "---\nname: tip\ndescription: The tip skill\n---\n\nUse tip.\n",
    });
    await assert.rejects(readRelease(dir), /format 2.*migrate/);
    await assert.rejects(readPublishableRelease(dir), /format 2.*migrate/);
    const migrated = join(root, "migrated");
    await migrateRelease(dir, migrated);
    const release = await readRelease(migrated);
    assert.deepEqual(release.manifest.main, ["skills/tip"]);
    const unpacked = unpackRelease(packRelease(migrated, release.manifest, release.files), "widgets");
    assert.deepEqual(unpacked.issues, []);
    assert.deepEqual(unpacked.manifest?.main, ["skills/tip"]);
  });
});

describe("providedArtifacts", () => {
  const ids = (manifest: Manifest): string[] => [...providedArtifacts(manifest)].sort();

  it("provides a spec-only package's spec", () => {
    assert.deepEqual(ids(parsed(manifestOf({ widgets: { kind: "spec", language: "en" } }))), ["widgets"]);
  });

  it("keeps the spec a playbook is compiled from as its source", () => {
    assert.deepEqual(ids(parsed(manifestOf({
      widgets: { kind: "spec", language: "en" },
      build: { kind: "playbook", language: "en", from: "widgets" },
    }))), ["build"]);
  });

  it("keeps a skill a playbook requires as the playbook's, whatever provides lists", () => {
    const artifacts = { lint: { kind: "skill", language: "en" }, build: { kind: "playbook", language: "en", requires: ["lint"] } };
    assert.deepEqual(ids(parsed(manifestOf(artifacts))), ["build"]);
    assert.deepEqual(ids(parsed(manifestOf(artifacts, { provides: ["playbook", "skill"] }))), ["build"]);
  });

  it("provides a playbook a playbook requires, a peer offered on its own", () => {
    const artifacts = { review: { kind: "playbook", language: "en" }, code: { kind: "playbook", language: "en", requires: ["review"] } };
    assert.deepEqual(ids(parsed(manifestOf(artifacts))), ["code", "review"]);
    assert.deepEqual(ids(parsed(manifestOf(artifacts, { provides: ["playbook"] }))), ["code", "review"]);
  });

  it("provides a skill a skill requires, a peer offered on its own", () => {
    const artifacts = { base: { kind: "skill", language: "en" }, tip: { kind: "skill", language: "en", requires: ["base"] } };
    assert.deepEqual(ids(parsed(manifestOf(artifacts))), ["base", "tip"]);
  });

  it("keeps a spec a skill requires as the skill's", () => {
    assert.deepEqual(ids(parsed(manifestOf({
      widgets: { kind: "spec", language: "en" },
      tip: { kind: "skill", language: "en", requires: ["widgets"] },
    }))), ["tip"]);
  });

  it("provides only the kinds an explicit provides lists", () => {
    assert.deepEqual(ids(parsed(manifestOf({
      widgets: { kind: "spec", language: "en" },
      tip: { kind: "skill", language: "en" },
    }, { provides: ["skill"] }))), ["tip"]);
  });

  it("provides every kind where provides is absent", () => {
    const artifacts = {
      brief: { kind: "source", language: "en" },
      widgets: { kind: "spec", language: "en" },
      tip: { kind: "skill", language: "en" },
      build: { kind: "playbook", language: "en" },
      viewer: { kind: "applet" },
    };
    assert.deepEqual(ids(parsed(manifestOf(artifacts))), ["brief", "build", "tip", "viewer", "widgets"]);
  });
});
