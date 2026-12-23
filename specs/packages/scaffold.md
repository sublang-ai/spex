<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# scaffold: Scaffold CLI

## Intent

This spec defines the `scaffold` subcommand: its user-visible behavior, the implementation requirements behind it, and the integration coverage it needs — particularly for `--update` paths whose outcome depends on combinations of working-tree state, manifest history, and bundled content.

## External Behavior

### Target Resolution

#### scaffold-1

Where the `scaffold` subcommand is invoked with a `<path>` argument, the CLI shall create the specs directory structure inside the specified path:

- The path must exist and be a directory; otherwise the CLI exits non-zero.

#### scaffold-2

Where the `scaffold` subcommand is invoked without a path argument inside a git repository, the CLI shall create the specs directory structure at the repository root.

#### scaffold-3

Where the `scaffold` subcommand is invoked without a path argument outside any git repository, the CLI shall create the specs directory structure in the current working directory.

### Idempotency

#### scaffold-4

Where the `scaffold` subcommand is invoked and target directories or template files already exist, the CLI shall skip those entries with an `(already exists)` indicator, leaving existing content unmodified.

### License

#### scaffold-36

When `spex scaffold` runs, the CLI shall leave the project's licensing decisions to the project owner by preserving existing license files and creating no license file, `NOTICE`, project headers or README license section.

### Header Format

#### scaffold-58

Where the `scaffold` subcommand is invoked without `--update`, when it writes `specs/packages/licensing.md`, the CLI shall pin the project's own header format into that file's `licensing-9` item by resolving the seed's placeholders, so that a file the project adds carries the project's copyright rather than one copied from a template file:

| Placeholder | Resolved to | When unresolved |
| --- | --- | --- |
| `<year>` | the current year | — |
| `<holder>` | `git config user.name`, followed by ` <user.email>` when an email is configured | kept, with a stderr warning naming the placeholder, the file and the value to set |
| `<license>` | `Apache-2.0` only when the root `LICENSE` already matches the bundled text [[scaffold-37](#scaffold-37)] | kept, with the same warning |

- A placeholder never resolves to the template's own holder, and the bundled files keep their upstream SPDX lines.
- An existing `specs/packages/licensing.md` is left as it is [[scaffold-4](#scaffold-4)]; a pinned seed no longer matches a bundled version, so `--update` keeps it as user-modified [[scaffold-11](#scaffold-11)] [[scaffold-40](#scaffold-40)].

### Update

#### scaffold-11

Where the `scaffold` subcommand is invoked with `--update` and no `<path>` argument from within a git repository and the authoring language resolves ([[scaffold-53](#scaffold-53)]), while the `specs/` working tree is clean, the CLI shall:

1. Write every **framework file** from the bundled template, creating framework files that are missing in older specs trees:
   - when the framework file being replaced holds content that matches no recognized bundled version — a genuine user modification rather than an older pristine version — the CLI still replaces it while it can be recovered [[scaffold-43](#scaffold-43)], reports it with an `(overwritten — user-modified)` indicator, and warns clearly before completing, naming the file and pointing the user to where the change can be reviewed and reconciled;
   - unmodified and older-pristine framework files are replaced without this warning or indicator.
2. Refresh each **seed file** from the bundled template if it is absent or still matches a bundled version of that seed [[scaffold-40](#scaffold-40)]:
   - report a customized seed as `(kept — user-modified)`;
   - absent seeds are reported as `(created)`;
   - users who do not want a refreshed or newly created seed remove it after `--update`.
3. Reconcile the selected agent-instruction targets per [[scaffold-5](#scaffold-5)].
4. Leave every other file unmodified.
5. Print per-file indicators, a clear completion message that points to `spex lint`, and one copy-paste-ready structure-reconciliation prompt: the ordinary merge prompt, or the migration prompt of [[scaffold-26](#scaffold-26)] on a tree carrying a legacy generation:
   - per-file indicators are the only path-level summary printed to stdout for the run, with exactly one indicator line per path, and no path summary follows the selected structure-reconciliation prompt;
   - the stderr diagnostics of step 1 are not stdout path-level summaries and are exempt from this rule.

#### scaffold-40

While an existing seed file [[scaffold-19](#scaffold-19)] matches no bundled version of that same seed, when `spex scaffold --update` runs, the CLI shall leave the file in place byte for byte without overwriting it even temporarily:

- A match uses the canonical content hash [[scaffold-21](#scaffold-21)] and the histories recognized for this update [[scaffold-22](#scaffold-22)], including both languages on a switch [[scaffold-39](#scaffold-39)].

#### scaffold-43

When `spex scaffold --update` would replace a framework file [[scaffold-19](#scaffold-19)], the CLI shall replace it only while the replaced bytes stay recoverable, being either a recognized bundled version [[scaffold-22](#scaffold-22)] or what the commit at `HEAD` holds for that file:

- The bytes judged are those standing at the write, so an edit saved during the run, or one in an ignored folder that `git status` omits, is judged too.
- Every framework file is judged once before the CLI writes any file, so a file already unrecoverable then stops the run with nothing written.
- A file that fails keeps its bytes, and the CLI exits non-zero with an error that names it, says that it holds changes Git does not have, and asks for a commit and another run.

#### scaffold-12

Where the `scaffold` subcommand is invoked with `--update` while any precondition of [[scaffold-11](#scaffold-11)] does not hold (no `<path>` argument, cwd inside a git repository, `specs/` working tree clean), the CLI shall exit non-zero with an error explaining the failed precondition.

#### scaffold-19

Where files bundled under `scaffold/specs/` are concerned, each file shall be classified as either **framework** or **seed**:

- **Framework** — spex-authoritative content that users do not author, refreshed on `--update` even when customized, while the replaced bytes stay recoverable [[scaffold-43](#scaffold-43)]; when a refresh replaces content that matches no recognized bundled version, `--update` warns before completing ([[scaffold-11](#scaffold-11)]):
  - `specs/meta.md`
  - `specs/decisions/000-spec-structure-format.md`
- **Seed** — starter content that users are expected to edit, extend, or replace, written once on initial `scaffold` and only refreshed by `--update` when the user has not customized it:
  - `specs/map.md`
  - `specs/intents/000-spdx-headers.md`
  - `specs/packages/git.md`
  - `specs/packages/licensing.md`
- When a new file is added under `scaffold/specs/`, it is assigned to exactly one of these classes.
- The seeded tree carries the layout of [[meta-1](../meta.md#meta-1)] — `decisions/`, `intents/`, `packages/`, `map.md`, `meta.md` — with no `compositions/` directory, and the seeded packages carry the sections of [[meta-30](../meta.md#meta-30)] and lowercase `<pack>-<N>` item IDs [[meta-11](../meta.md#meta-11)].
- Bundled support assets outside `scaffold/specs/` (for example, the update and migration prompts, the file-history manifests, and `scaffold/LICENSE`) are not framework or seed files.
- Localized overlay files under `scaffold/i18n/<lang>/` inherit the class of the target path they replace.

#### scaffold-26

Where `--update` targets a tree whose `specs/` carries a legacy generation — a legacy directory (`user/`, `dev/`, `test/`, `items/`, `interactions/`, `compositions/`, `iterations/`) or an old-generation marker — the CLI shall complete the template refresh ([[scaffold-11](#scaffold-11)]) and print the bundled `scaffold/spec-migration-prompt.md` after the completion message instead of the ordinary merge prompt:

- structural migration is AI-agent judgment work, not CLI code ([DR-022](../decisions/022-prompt-based-migration.md)): the run moves, merges, rewrites, and deletes no legacy content;
- the prompt directs the agent to read the refreshed law, preserve existing meaning and record state, migrate every spec tree, and use `spex lint` as the sole mechanical gate;
- an old-generation marker is target content the bundled histories recognize as a retired generation — a `specs/meta.md` matching a pre-packages bundled version in its chronological history ([[scaffold-21](#scaffold-21)]), or content matching a retired bundled seed in the legacy manifest ([[scaffold-47](#scaffold-47)]).

#### scaffold-52

Where plain `scaffold` targets a tree whose `specs/` contains a legacy directory — `user/`, `dev/`, `test/`, `items/`, `interactions/`, `compositions/`, or `iterations/` — the CLI shall write nothing, exit non-zero, and direct the user to `spex scaffold --update` for the migration prompt ([[scaffold-26](#scaffold-26)]): creating current seed targets beside legacy files would entangle two spec generations before migration.

### Language Selection

#### scaffold-28

Where the `scaffold` subcommand is invoked without `--update`, when `--lang <code>` is provided, the CLI shall generate the specs from the bundled templates for that language [[scaffold-31](#scaffold-31)]:

- supported language codes are `en` and `zh`, with `zh` meaning Simplified Chinese;
- the Chinese overlay translates the complete bundled spec tree's human-readable content while preserving requirement meanings, identifiers, machine-readable markers, code syntax, and citation targets ([DR-001](../decisions/001-scaffold-localization.md));
- when `--lang` is omitted and no existing `specs/meta.md` declares an authoring language, the CLI uses `en`;
- when an unsupported language code is provided, the CLI exits non-zero and lists the supported language codes.

#### scaffold-29

Where the `scaffold` subcommand is invoked without `--update` while `specs/meta.md` exists, the CLI shall treat the existing authoring-language declaration as active, or `en` when no declaration is present:

- When an explicit `--lang` does not match the active language, the CLI exits non-zero without changing the existing scaffold.

#### scaffold-30

Where the `scaffold` subcommand is invoked with `--update` and `--lang <code>`, the CLI shall treat a code matching the tree's authoring language as an ordinary update and a differing code as a language switch ([[scaffold-39](#scaffold-39)]).

#### scaffold-53

Where `--update` needs the target tree's authoring language, the CLI shall determine it from the state of `specs/meta.md`:

| `specs/meta.md` | Resolution |
| --- | --- |
| declares an authoring language | that language |
| declares none, content matches a bundled version | `en`, silently — every bundled base `meta.md` is English |
| declares none, content matches no bundled version | none: the CLI exits non-zero before writing |
| absent | `en`, with a warning — the tree is older and `--update` creates the missing framework files ([[scaffold-18](#scaffold-18)]) |

- Where `specs/meta.md` declares no authoring language and matches no bundled version, and where it is absent, the diagnostic states the complete recovery: the `Authoring language:` line to set, the commit that the clean-tree precondition ([[scaffold-16](#scaffold-16)]) requires, and the `--update` rerun.

#### scaffold-39

Where `--update` switches the tree's authoring language, the CLI shall write the bundled specs in the target language and leave the project's own specs to their author:

- both languages' bundled versions count as pristine for the run, so a file bundled in the source language converts rather than reporting as user-modified ([[scaffold-14](#scaffold-14)], [[scaffold-23](#scaffold-23)]);
- files with no overlay for the target language stay at their English bundled version ([[scaffold-31](#scaffold-31)]);
- a customized seed is kept [[scaffold-40](#scaffold-40)] and a customized framework file replaced, as in any update ([[scaffold-11](#scaffold-11)]);
- the run reports the switch and prints `scaffold/language-switch-prompt.md`, the agent prompt for translating the project's own specs, since translation is judgment work rather than CLI work;
- `--lang` also settles the language of a tree whose own declaration cannot ([[scaffold-53](#scaffold-53)]), so neither the stop nor its warning applies.

### Agent Instructions

#### scaffold-5

Where the `scaffold` subcommand is invoked, the CLI shall reconcile Spex's managed agent instructions with the selected instruction targets:

| `--agents` name | Coding agent | Instruction target |
| --- | --- | --- |
| `claude` | Claude Code | `CLAUDE.md` |
| `codex` | Codex | `AGENTS.md` |
| `kimi` | Kimi Code | `AGENTS.md` |
| `opencode` | OpenCode | `AGENTS.md` |
| `gemini` | Gemini CLI | `GEMINI.md` |

- Without `--agents`, an interactive run suggests targets already carrying the managed section, or supported files already present when no section is managed; it asks one default-yes confirmation when that suggestion is nonempty, and opens the selector only when the user declines it. A fresh target opens the selector with all targets as the default.
- `--agents=<comma-separated names>` selects targets without prompting, and `all` selects every target; without interactive input or that option, the same inference applies and a fresh target selects all. An invalid selection or canceled prompt exits before any scaffold write.
- A selected target is created, appended, refreshed, or skipped when identical. A deselected target loses only the managed section and is deleted only when no other content remains; an unmanaged deselected file, or one that a symbolic link makes the same file as a selected target, stays untouched.

#### scaffold-56

Where the managed section directs the agent to lint the specs tree, the instruction shall name an invocation that needs no `spex` command on PATH — `npx @sublang/spex lint` — offering `spex lint` only as the alternative where the CLI is installed: a project created from the Spex app has the CLI on no PATH.

### Error Handling

#### scaffold-6

Where the `scaffold` subcommand encounters an unrecoverable error, the CLI shall print an error message to stderr and exit non-zero.

## Internal Behavior

### Directory Structure

#### scaffold-7

Where `createSpecsStructure()` is called, it shall create a `specs/` directory with subdirectories `decisions/`, `intents/`, and `packages/` [[meta-1](../meta.md#meta-1)] under the resolved base path, creating none of the legacy `user/`, `dev/`, `test/`, or `compositions/` directories.

### Template Copying

#### scaffold-8

Where `copyTemplates()` is called, it shall recursively copy files from the bundled `scaffold/specs/` directory to the target `specs/` directory:

- files that already exist at the destination are not overwritten;
- when a language is provided by the caller, bundled content is resolved using [[scaffold-31](#scaffold-31)].

#### scaffold-9

Where `getScaffoldDir()` resolves the bundled scaffold path, it shall navigate from the `dist/` output directory up to the package root and return the `scaffold/` directory path:

- The bundle ships directly from the package root’s `scaffold/` directory.
- The npm package ships the repository's `scaffold/` directory directly; the resolver and tests read the same directory.

#### scaffold-37

When resolving the license placeholder for a new licensing seed [[scaffold-58](#scaffold-58)], the CLI shall recognize Apache-2.0 only if the project's existing root `LICENSE` is a regular file whose canonical content hash [[scaffold-21](#scaffold-21)] matches the verbatim Apache License 2.0 text [[1]] bundled at `scaffold/LICENSE`.

#### scaffold-59

Where `pinHeaderFormat(basePath, { apacheLicense })` is called after the templates are copied, it shall rewrite `<basePath>/specs/packages/licensing.md` with every `<year>`, `<license>` and `<holder>` placeholder replaced as [[scaffold-58](#scaffold-58)] resolves them and return the placeholders left unresolved:

- the holder reads `git config user.name` and `user.email` in `basePath`, so a repository-local identity wins over a global one, and a failing or absent `git` leaves the holder unresolved;
- `apacheLicense` false leaves `<license>` unresolved.

#### scaffold-13

Where `getFrameworkSpecFiles()` is called, it shall return the file paths classified as **framework** by [[scaffold-19](#scaffold-19)], relative to the target repository root, using POSIX path separators.

#### scaffold-14

Where `overwriteFrameworkSpecFiles()` is called with a base path and active language, it shall, for each path returned by `getFrameworkSpecFiles()`, classify the target's pre-write state by the same content check as `isPristine` ([[scaffold-22](#scaffold-22)]) over the active-language history and refresh it from the active-language bundled template, reporting:

- on `"missing"`, it creates target parent directories as needed, writes the bundled template, and reports an `(updated)` indicator;
- when the target's canonical SHA-256 ([[scaffold-21](#scaffold-21)]) equals the active-language bundled template's, it leaves the target unwritten and reports an `(unchanged)` indicator;
- on `"pristine"` with a canonical SHA-256 that differs from the bundled template's (an older recognized version), it overwrites the target and reports an `(updated)` indicator;
- on `"modified"` (content matching no recognized bundled version), it overwrites the target where `HEAD` holds its bytes [[scaffold-43](#scaffold-43)], reports an `(overwritten — user-modified)` indicator, and includes the path in its returned list, and otherwise throws an error;
- `HEAD` holds the bytes read when their Git blob ID, computed with the filters Git applies to that path, equals the one its commit records for the file;
- a replacement checks the exact bytes read for classification again just before publication [DR-111](../decisions/111-the-core-coordinates-as-git-does.md), and creation requires a still absent file; a target found changed at either check is read and classified again once, and a second change throws an error;
- the returned list of overwritten user-modified paths drives the warning required by [[scaffold-18](#scaffold-18)] and is empty when no target was overwritten while user-modified;
- an existing target is replaced at its own path, so another path hard-linked to it keeps its bytes, while a symbolic link stays a link and its target is classified and replaced, or created where the link names no file.

#### scaffold-20

Where `getSeedSpecFiles()` is called, it shall return the file paths classified as **seed** by [[scaffold-19](#scaffold-19)], relative to the target repository root, using POSIX path separators.

#### scaffold-21

Where `getFileHistory(relPath)` is called, it shall load the bundled file-history manifest at `scaffold/.file-history.json` and return the array of canonical SHA-256 content hashes recorded for that path, or an empty array when the path is not present:

- Canonical content hashing normalizes CRLF and CR line endings to LF for text content before hashing; content containing NUL bytes is hashed byte-for-byte.

The manifest satisfies the following invariants:

- It contains an entry for every file under `scaffold/specs/`, regardless of framework/seed classification, and every file under `scaffold/i18n/<lang>/specs/`, so that any caller can detect whether a target file matches a recognized bundled version.
- Each entry's hash array lists, in chronological order, the canonical SHA-256 of every released version of that file's content, followed by one working entry for the current bundled content; the final entry equals the current bundled file content's canonical SHA-256.
- When bundled content changes between releases, the working entry is rewritten in place rather than appended, so the array grows by one entry per release and not one per commit: only a released version can be the content of a target file, so only a released hash can make a target pristine ([[scaffold-22](#scaffold-22)]).
- When a release is cut, the working entry becomes that release's frozen entry, and a new working entry is added by the next bundled change; a frozen entry is never removed or reordered, including the hash of a localized template released with inline source pins.

The manifest schema is a flat JSON object mapping POSIX relative paths to arrays of `sha256-`-prefixed hex strings, e.g.:

```json
{
  "specs/packages/git.md": ["sha256-...", "sha256-..."]
}
```

#### scaffold-22

Where `isPristine(basePath, relPath, language, alsoRecognize)` is called, it shall classify the target file against the recorded bundled history:

1. it returns `"missing"` when no file exists at `<basePath>/<relPath>`;
2. otherwise, it computes the canonical SHA-256 hash of the file's content and returns `"pristine"` when the hash is a member of the history for either the English base path or the active-language overlay path [[scaffold-21](#scaffold-21)], including any source language supplied in `alsoRecognize` on a switch [[scaffold-39](#scaffold-39)], or `"modified"` otherwise.

#### scaffold-47

Where `getLegacyFileHistory(relPath)` is called, it shall load the bundled `scaffold/.legacy-file-history.json` manifest and return the recorded canonical hash history for that path, or an empty array when the path is absent or the manifest is missing:

- The legacy manifest holds exactly the previously bundled paths that no longer ship — the old `specs/user/`, `specs/dev/`, and `specs/test/` seeds and the retired `.gitkeep` placeholders of `specs/interactions/` and `specs/compositions/` — with their full hash histories, and it stays disjoint from the live manifest of [[scaffold-21](#scaffold-21)].
- Where `isLegacyPristine(basePath, relPath)` is called, it classifies the file at that path as `missing`, `pristine`, or `modified` against the legacy manifest using the canonical content hash of [[scaffold-21](#scaffold-21)].

#### scaffold-23

Where `refreshPristineSeeds()` is called with a base path and active language, it shall classify each seed [[scaffold-20](#scaffold-20)] by the same content check as `isPristine` [[scaffold-22](#scaffold-22)] and refresh or report it:

- on `"pristine"`, when the target's canonical SHA-256 differs from the active-language bundled template's, it overwrites the target and reports the path with an `(updated)` indicator; when they match, it leaves the target unwritten and reports the path with an `(unchanged)` indicator;
- on `"modified"`, it preserves the seed [[scaffold-40](#scaffold-40)] and reports the path with a `(kept — user-modified)` indicator;
- on `"missing"`, it creates target parent directories as needed, writes the active-language bundled template, and reports the path with a `(created)` indicator.
- A replacement checks the exact bytes read for classification again just before publication [DR-111](../decisions/111-the-core-coordinates-as-git-does.md), and creation requires a still absent file. A customized seed found at either check takes the `"modified"` outcome; a seed found changed to another bundled version is classified again.
- A replacement publishes at the file a symbolic link names, so the link stays a link.

### Update Orchestration

#### scaffold-15

Where `getGitRoot()` is called, it shall return the current git repository root, or throw an error when the current working directory is outside a git repository.

#### scaffold-16

Where `assertCleanSpecsTree()` is called with a base path, it shall verify that `git status --porcelain -- specs` is empty in that repository, or throw an error when the `specs/` working tree is not clean.

#### scaffold-17

Where `updateScaffoldTemplates()` is called on a clean `specs/` working tree, missing framework files shall not be a failed precondition: the CLI creates them from bundled templates through `overwriteFrameworkSpecFiles()` ([[scaffold-14](#scaffold-14)]).

#### scaffold-18

Where `updateScaffoldTemplates()` is called, it shall resolve the current git repository root, enforce update preconditions ([[scaffold-15](#scaffold-15)], [[scaffold-16](#scaffold-16)]), allow missing framework files ([[scaffold-17](#scaffold-17)]), resolve the agent targets ([[scaffold-5](#scaffold-5)]) before writing, and then run the update pipeline in order:

1. overwrite framework files ([[scaffold-14](#scaffold-14)]);
2. refresh pristine seeds ([[scaffold-23](#scaffold-23)]);
3. reconcile agent files ([[scaffold-10](#scaffold-10)]);
4. select `scaffold/spec-migration-prompt.md` for a legacy generation and `scaffold/update-merge-prompt.md` otherwise, then print the per-file indicators, clear completion message, and selected prompt specified by [[scaffold-11](#scaffold-11)] and [[scaffold-26](#scaffold-26)].

Notes:

- When `overwriteFrameworkSpecFiles()` ([[scaffold-14](#scaffold-14)]) returns one or more overwritten user-modified framework paths, the run prints a warning to stderr that names each such path and points the user to where the replaced content can be reviewed and reconciled (for example, `git diff -- specs` and git history); when that list is empty, no such warning is printed.
- The active language is resolved ([[scaffold-53](#scaffold-53)]) before bundled templates are selected [[scaffold-31](#scaffold-31)], and passed to the framework overwrite and seed refresh helpers.

### Localization

#### scaffold-31

When a fresh scaffold or update selects project spec templates, the CLI shall use only files under the bundled `specs/` trees, resolving each project `specs/<path>` for the target language:

- for `en`, `scaffold/specs/<path>`;
- for another language, `scaffold/i18n/<lang>/specs/<path>` when that overlay exists [[scaffold-32](#scaffold-32)];
- otherwise, `scaffold/specs/<path>`.

#### scaffold-32

Where a localized bundled spec overlay exists, it shall store its translation source pins exclusively in `scaffold/i18n/<lang>/source-pins.json`, with exactly the entries required by its translations ([DR-001](../decisions/001-scaffold-localization.md)):

- Each key names an English file relative to `scaffold/`, with a heading fragment for an item. Each value is its canonical `sha256-<digest>` [[scaffold-21](#scaffold-21)]. A file title alone requires no pin.
- A localized `meta.md` includes every English `meta-*` item. Each changed item body has a pin keyed by `specs/meta.md#<item-id>` for its English source item. Translated non-item content has a pin keyed by `specs/meta.md` for the whole English file.
- A translated `map.md` body has a pin keyed by `specs/map.md` for the whole English file and preserves its Markdown link targets.
- Each other translated spec file has one whole-file pin keyed by its path and preserves its item IDs and Markdown link targets.

### Agent Instruction Reconciliation

#### scaffold-10

Where `reconcileAgentSpecs()` is called with selected targets, it shall read `scaffold/agent-specs.txt` and apply [[scaffold-5](#scaffold-5)] to `CLAUDE.md`, `AGENTS.md`, and `GEMINI.md` at the base path:

- detection parses each file as Markdown and matches the H2 heading `Specs (Source of Truth)` case-sensitively, so a lookalike inside a code fence neither starts the section nor ends it;
- replacement or removal spans from that heading to the next H1 or H2 heading, in ATX or setext form, or end of file, preserving all content outside the managed section;
- removal rejoins the survivors with the line-ending style the surviving content evidences, never the removed section's;
- when a selected file has no matching heading, the managed content is appended;
- an existing file is rewritten at its own path, so another path hard-linked to it keeps its bytes, while a symbolic link stays a link and its target is rewritten;
- a rewrite or deletion checks the exact bytes the file was read with again just before it takes effect ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)), and creation requires a still absent file; a file found changed at either check is read and reconciled again once, and a second change throws an error naming the file, which stays as it is.

## Verification

### Update Coverage

#### scaffold-41

When `spex verify` checks scaffold updates, it shall find that the CLI preserves a person's changes to a seed [[scaffold-40](#scaffold-40)] in these cases:

- permitted — a committed edit: the person commits an edit to a seed in an English project. The update leaves every byte in place throughout.
- forbidden — an edit lost: the same update replaces the edited seed with the bundled template.
- forbidden — an edit briefly lost: the same update overwrites the edited seed and restores it before returning.
- permitted — another seed's text: the person replaces a seed with the bundled text of a different seed. The update leaves that text untouched.
- forbidden — the wrong history: the same update replaces that text with the template for the path.
- permitted — an older version: the update replaces an earlier bundled version of the seed with the current template.
- permitted — a language switch: the update switches an untouched English seed to the Chinese template.
- permitted — a missing seed: the update creates the missing file from its template.
- permitted — a late edit: after the update finds an older bundled version, the person edits the seed before the replacement. The update leaves the edit untouched.
- forbidden — a late edit lost: the same update overwrites the late edit with the current template.
- permitted — a new file arrives: the update finds no seed. The person saves their own file there before creation and the update leaves it untouched.
- forbidden — a new file lost: the same update overwrites the person's new file with the template.
- permitted — current text with different line endings: the update leaves the current bundled seed with its existing Windows line endings.
- permitted — a Chinese seed in an English tree: an ordinary English update leaves the Chinese text untouched.
- forbidden — an unrelated language counts: the ordinary English update replaces that Chinese text with the English template.

#### scaffold-24

Where `--update` is exercised ([[scaffold-11](#scaffold-11)]), the test suite shall cover each row of the state matrix below — the framework ([[scaffold-14](#scaffold-14)]) and seed ([[scaffold-23](#scaffold-23)]) refresh paths — asserting both (a) the printed indicator for that path and (b) the post-run file-system state, so that an over-eager indicator cannot pass while bytes remain unchanged or vice versa:

- Hash comparisons use the canonical content hash from [[scaffold-21](#scaffold-21)].
- A text file with CRLF line endings and otherwise bundled-current content remains in the bundled-current cell and preserves its existing bytes.
- The customized seed cases include an edit saved after the first read and a file arriving during creation [[scaffold-23](#scaffold-23)].
- A framework file and an agent file hard-linked to a customized seed are refreshed while the seed keeps its bytes [[scaffold-14](#scaffold-14)] [[scaffold-10](#scaffold-10)], and a framework file, a seed and an agent file that are symbolic links stay links whose targets are refreshed [[scaffold-14](#scaffold-14)] [[scaffold-23](#scaffold-23)] [[scaffold-10](#scaffold-10)].

| File class | Working-tree state vs manifest | Indicator | Post-run file-system state |
| --- | --- | --- | --- |
| framework | hash equals bundled current | `(unchanged)` | bytes unchanged |
| framework | hash is in history but not current | `(updated)` | bytes equal bundled current |
| framework | hash is not in history (user-modified), committed | `(overwritten — user-modified)` | bytes equal bundled current |
| framework | file absent (including missing parent directories) | `(updated)` | bytes equal bundled current |
| seed | hash is in history and equals bundled current | `(unchanged)` | bytes unchanged |
| seed | hash is in history but not current | `(updated)` | bytes equal bundled current |
| seed | hash is not in history | `(kept — user-modified)` | bytes unchanged [[scaffold-40](#scaffold-40)] |
| seed | file absent (including missing parent directories) | `(created)` | bytes equal bundled current |

#### scaffold-25

Where `--update` is exercised over any cell of the [[scaffold-24](#scaffold-24)] matrix, the test suite shall additionally assert that `(updated)` does not appear in the output for any path whose post-run content equals its pre-run content ([[scaffold-23](#scaffold-23)]), so that a regression to the prior over-eager indicator cannot pass.

#### scaffold-27

Where `--update` is exercised on a repository whose `specs/` contains a legacy directory, the test suite shall run the real CLI and assert the legacy-generation contract ([[scaffold-26](#scaffold-26)]):

- the run exits zero and completes the template refresh;
- the bundled migration prompt prints after the completion message instead of the ordinary merge prompt, and names `spex lint` as the mechanical gate;
- every file under the legacy directories stays byte-identical and in place.

#### scaffold-35

Where `--update` replaces a framework file, the test suite shall run the real CLI and cover both the warn and the quiet paths:

- given a framework file ([[scaffold-19](#scaffold-19)]) whose committed content matches no recognized bundled version, the suite asserts the run exits zero, the file's indicator is `(overwritten — user-modified)` with the bytes equal to the bundled current ([[scaffold-14](#scaffold-14)]), and a stderr warning names the file and points to reviewing and reconciling the replaced content ([[scaffold-11](#scaffold-11)]);
- given such a committed customization whose line endings Git converts at checkout, or one committed with CRLF line endings before Git was set to convert them, the suite asserts the same outcome and that `HEAD` still holds the replaced content [[scaffold-43](#scaffold-43)];
- given another recognized bundled version saved after the file is read and before it is replaced, the suite asserts the run exits zero with an `(updated)` indicator and the bytes equal to the bundled current [[scaffold-14](#scaffold-14)];
- given a pre-localization specs tree whose `specs/meta.md` is a recognized older bundled version carrying no authoring-language declaration, the suite asserts the run exits zero, refreshes `specs/meta.md` to the bundled current with an `(updated)` indicator ([[scaffold-18](#scaffold-18)]), and prints no replaced-user-content warning.

#### scaffold-44

Where a framework file holds content that is neither a recognized bundled version nor committed, the test suite shall run the real `--update` in each case below and assert that the file keeps its bytes and the run exits non-zero, naming the file and asking for a commit and another run [[scaffold-43](#scaffold-43)]:

- An edit saved while the agent-selection prompt waits.
- An edit under a `specs/` that Git ignores, where the other framework file, an older seed and the agent files also stay as they were, and where committing the edit and running again replaces it with the warning [[scaffold-11](#scaffold-11)].
- An edit saved after the file is read and before it is replaced, and a file that arrives while a missing one is created [[scaffold-14](#scaffold-14)].

### License Coverage

#### scaffold-38

When the CLI integration suite scaffolds a project, it shall verify that the project retains control of its licensing files [[scaffold-36](#scaffold-36)]:

- An empty project gains neither `LICENSE` nor `NOTICE`.
- A pre-existing `LICENSE`, `LICENSE.md` or `COPYING` keeps its bytes and no additional license file appears.

### Header Format Coverage

#### scaffold-60

Where the `scaffold` subcommand creates a project, the test suite shall run the real CLI and assert the pinned header format ([[scaffold-58](#scaffold-58)]) in the written `specs/packages/licensing.md`:

- given the bundled license already present and a repository with `user.name` and `user.email` configured, `licensing-9` carries the current year, `<name> <<email>>` as the holder ([[scaffold-59](#scaffold-59)]) and `Apache-2.0` in both the Markdown and the `//` header, with no placeholder and no template holder, while every bundled file keeps its upstream SPDX line, and the tree lints clean;
- given no repository and no global or system git identity, `licensing-9` keeps `<holder>`, the run exits zero and warns on stderr naming `user.name`, the placeholder and the file, and the tree lints clean;
- given an absent or unrecognized root `LICENSE`, `licensing-9` keeps `<license>` and warns ([[scaffold-37](#scaffold-37)]) while the holder is still pinned.

### Localization Coverage

#### scaffold-33

Where the `scaffold` subcommand is exercised with language selection, the test suite shall cover a Chinese fresh scaffold ([[scaffold-28](#scaffold-28)]), a localized update refresh on a Chinese specs tree, an unsupported language code ([[scaffold-28](#scaffold-28)]), a mismatched language on an existing scaffold ([[scaffold-29](#scaffold-29)]), and `--update` with `--lang` ([[scaffold-30](#scaffold-30)]):

- the Chinese fresh scaffold case asserts that translated specs contain no source-pin comments [[scaffold-32](#scaffold-32)] and that template selection excludes the source-pin manifest and leaves fallback files byte-identical to their English templates [[scaffold-31](#scaffold-31)];
- the Chinese fresh scaffold includes the translated meta rules, structure decision, index, Git and licensing packages, and starter intent with the Chinese authoring declaration and localized record/package headings [[scaffold-28](#scaffold-28)];
- the localized update case asserts that released pristine Chinese framework and seed files with inline source pins [[scaffold-21](#scaffold-21)] update to the current templates without pin comments [[scaffold-32](#scaffold-32)] or a user-modification warning [[scaffold-18](#scaffold-18)], that a customized seed stays byte-identical [[scaffold-40](#scaffold-40)], and that a subsequent update reports the refreshed framework and seed files unchanged [[scaffold-14](#scaffold-14)] [[scaffold-23](#scaffold-23)];
- the language-switch cases assert that `--update --lang` converts the overlay-bearing bundled files in both directions with no user-modified warning and prints the translation prompt, and that a code matching the declared language is an ordinary update ([[scaffold-39](#scaffold-39)]);
- the undeterminable-language cases assert that a Chinese tree whose marker line was damaged stops the update with nothing written, that a tree with no `specs/meta.md` proceeds as `en` with a warning, and that each diagnostic states the marker, commit, and rerun steps its recovery needs before the test performs exactly those steps and reaches the Chinese overlay ([[scaffold-53](#scaffold-53)]).

#### scaffold-34

Where localized bundled spec overlays ship, the test suite shall verify each overlay against its English sources:

- Its Markdown contains no translation source-pin comments, and its `source-pins.json` has exactly the expected file and item keys, each with the current canonical hash of its English source [[scaffold-32](#scaffold-32)].
- Its `meta.md` includes every English item, its `map.md` preserves link targets, and its other translated spec files preserve item IDs and link targets [[scaffold-32](#scaffold-32)].

### Agent Instruction Coverage

#### scaffold-54

Where agent-instruction reconciliation is exercised ([[scaffold-5](#scaffold-5)]), the test suite shall cover the fresh default, default-yes confirmation, an explicit or interactive switch, an absent selected target during `--update`, and the shared `AGENTS.md` target:

- selected files are created, appended, refreshed, or skipped as applicable;
- deselection removes only the parsed managed section ([[scaffold-10](#scaffold-10)]), preserving other content and its line-ending style in both the CRLF and LF directions, and deleting a managed-only file;
- refresh and removal both keep the text under an H1 or a setext heading that follows the managed section, whose own code fence holds a heading lookalike [[scaffold-10](#scaffold-10)];
- where a symbolic link makes a selected and a deselected target one file, in either direction, that file keeps its other content and exactly one managed section, and the link stays a link [[scaffold-5](#scaffold-5)] [[scaffold-10](#scaffold-10)];
- an edit saved after a file is read and before it is appended to, refreshed, cleared of its section, deleted or created stands beside the reconciled section, and a file changed again during the second try stays as last saved, the run exiting non-zero and naming it [[scaffold-10](#scaffold-10)];
- an invalid selection or canceled prompt leaves the target tree unchanged.

#### scaffold-55

Where interactive selection is exercised ([[scaffold-5](#scaffold-5)]), the test suite shall drive the selection through the production terminal reader with the reply supplied only after the prompt is shown, asserting the targets the reply resolves to and the canceled end-of-input outcome:

- A reply buffered before the reader starts cannot discharge this item: a reader that fails while waiting for input is the regression it guards.

#### scaffold-57

Where a selected target is written ([[scaffold-5](#scaffold-5)]), the test suite shall assert that its managed section's lint instruction names `npx @sublang/spex lint` [[scaffold-56](#scaffold-56)], both on a fresh scaffold and when `--update` refreshes a section carrying the bare `spex lint` form.

## References

[1]: https://www.apache.org/licenses/LICENSE-2.0.txt "Apache License, Version 2.0"
