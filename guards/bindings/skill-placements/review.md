<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the skill-placements binding observes

The [binding declaration](binding.yaml) names five events. The [driver](binding.mjs) runs each sequence in fresh folders under the OS temp folder: a project, which is its environment's root and working folder and also the user's home, holding an empty `.git` folder so an install writes the exclude file of no repository above it; and a global environment's root. It has no probe.

The project is the user's home so that one pair of agent folders, `.claude/skills/` and `.agents/skills/`, is written both by the project-level placement and by the user-level one, through the same `mirror()`. With a home of its own the model would hold four agent folders, and the model's steps grew past what TLC's table can hold.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(selected, global, arriving)` | The release of `acme/kit` provides the `selected` skills through `main`; where empty, it provides only `applets/page`. The driver writes the complete format 3 release under the environment root's `.spex/packages/acme/kit/`, including both `skills/kit/` and `skills/tool/` and the applet whether public or private. It prepares format 2 requests and a lock entry listing all those files and the public paths, with the matching format 3 install record. It then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts): where `global` is false with the project as root and working folder and no user home, as `spex install` does; where it is true with the global root, no working folder, the project as the user's home and the agents `claude` and `codex` present, as a host installs the global environment, so the user-level folders of both are written. Where `arriving` names a skill, the reader puts a folder of their own under it in `.claude/skills/` during the call (below). | After the call returns, `reader` is each skill under whose name `.claude/skills/<skill>` is a real folder holding exactly the entries the reader last wrote in it, each file's bytes and executable bit, its folders, and nothing more; `placed` is each skill under whose name a real folder's `SKILL.md` holds the bytes of the release's `SKILL.md` of that skill. `agentsReader` and `agentsPlaced` are the same for `.agents/skills/`. |
| `unpair` | A host that stops pairing the project calls the production [`removeExports()`](../../../src/lib/environment/exports.ts) on it. | After the call returns, the same four fields as for an install. |
| `put(skill, agents)` | The reader, in any editor or shell, between calls. | It writes `<skill>/SKILL.md` and `<skill>/notes/more.md` in `.agents/skills/` where `agents`, else in `.claude/skills/`, with text of the reader's own, and records them as what the reader wrote there. The model lets the reader put a folder only where nothing stands; anything a broken placement left at the path is removed first, so the folder holds exactly what the reader wrote. It reports no effect. |
| `edit(skill, agents)` | The reader, between calls, in the folder under the name, whoever put it there. | It appends a numbered line to the folder's `SKILL.md`, where that file stands. Where the folder is the reader's, it adds the same line to its own record of what the reader wrote, from that record and not from the disk, so a file the placement changed before the edit still differs from the record after it. An edit of a placed folder is never recorded as the reader's folder: it stays Spex's. It reports no effect. |
| `remove(skill, agents)` | The reader, between calls. | It removes the folder under the name, whoever put it there, and forgets what the reader wrote there. It reports no effect. |

**The late arrival.** For `install` with `arriving`, the driver wraps the file system's `copyFileSync` for the length of the call, the module's named import of it included, through `syncBuiltinESMExports()`. Right after the code first copies a file into its staging copy of that skill for `.claude/skills/`, `.claude/.spex-staging-*/new/<skill>/`, the driver puts the reader's folder at `.claude/skills/<skill>`: the install has by then decided the name is free and is placing the skill, and has not yet moved anything into place. Where the code copies nothing there, the driver puts the folder once the call returns. The reader's own writes go through `writeFileSync` and `mkdirSync`, which are not wrapped.

## environments-77

The rule is about the folders the reader put in an agent folder, so the driver reads them on the disk after each call has returned: every entry, compared with what the reader wrote, never with what the call reports.
A folder written over, removed, given a file, losing one, or with a file whose bytes or executable bit changed drops out of `reader` or `agentsReader`; the rule forbids that at the call.

The model takes from the reader that a folder they put holds files of their own, never the mark `.spex-placed` and never the release's `SKILL.md`, and that an edit changes a file's bytes and leaves the folder in place; from the driver's release and lock that `selected` names exactly the skills provided by `main` and exported under their native ids; and from the file system that a removal or a write is complete when it returns. The event field keeps its name for the existing case steps and translations; it describes public entries of one whole release, not a per-artifact request selection. An empty set still installs `acme/kit`, providing the applet alone, as environments-77 requires.

A copy of a placed folder that keeps its `.spex-placed` file, under a name the manifest lists, is taken as placed, as [environments-78](../../../specs/packages/environments.md#environments-78) states, and is written again or removed like any placed folder: the reader's own folder is taken to hold no such file, and the driver never puts one.

Not driven, and so not observed:

- a user's home apart from the project, whose user-level folders are written by the same `mirror()` as the project's, and an install of one environment reaching the agent folders of another;
- a working folder whose `.agents/skills` links to its `.claude/skills`, which the mirror writes once as one folder, and an aliased skill;
- a link, a file or a folder holding a `.spex-placed` file that the reader puts under a skill's name, and a reader removing the mark from a placed folder;
- an agent folder whose `.spex-exports.json` an earlier version wrote, with `format: 1`, whose folders count as placed until the next placement marks them; [exports.test.ts](../../../src/lib/environment/exports.test.ts) covers it;
- a reader arriving in `.agents/skills/` during an install, or under a name a placed folder stood at, or between the second check of `mirror()` and its rename aside, which no check can close;
- an install that fails or stops part way, and a rename into place that fails, which leaves the replaced placed folder standing.

Each call is read only once it has returned: one that moved a reader's folder away and put the same files back before returning would not be seen.

## The code the rule depends on

The declaration's `code` names two files of `src/lib/environment/`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` builds `.spex/skills/` and mirrors it into each agent folder: `mirror()` reads the folder's manifest, tells a folder it placed from the reader's by `placedHere()` and the mark, removes the placed folders no longer selected, writes the selected skills it may, testing again after staging a copy, and records them. `removeExports()` removes the placed folders by the same test. Every kept fault patches it. |
| [`agent-folders.ts`](../../../src/lib/environment/agent-folders.ts) | The agent table names the project-level and user-level folders an install writes, `.claude/skills` and `.agents/skills`, and the folders `removeExports()` reads. |

Everything else the install reaches is input the model takes as given: the requests, release, lock and install record the driver writes, how a manifest says what a release provides, the building of `.spex/skills/`, the exclude file's block and the placement of specs, of which this package has none. The production `installRecord()` supplies only the installed-inventory record; preservation is judged independently from the bytes in the agent folders. The driver bypasses package resolution and installation and observes their valid output boundary.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install leaves in the agent folders is still found.

## Sinks

`sinks` names `PLACED_MARK`, the mark by which [`exports.ts`](../../../src/lib/environment/exports.ts) tells a folder it placed from the reader's, and `removeExports`, its removal of the folders it placed.
`apart` lists three files outside placement and removal.
[export.ts](../../../src/commands/export.ts) excludes the root marker from the captured skill's files and executable paths without changing the source folder.
[exports.test.ts](../../../src/lib/environment/exports.test.ts) reads the mark and calls `removeExports` only in tests, and [placement.integration.test.ts](../../../src/lib/environment/placement.integration.test.ts) calls it only to show that a removal leaves what a link out of the project leads to.
