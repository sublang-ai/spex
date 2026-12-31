<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the skill-placements binding observes

The [binding declaration](binding.yaml) names seven events. The [driver](binding.mjs) runs each sequence in fresh folders under the OS temp folder: a project, which is its environment's root and working folder and also the user's home, holding an empty `.git` folder so an install writes the exclude file of no repository above it; and a global environment's root. It has no probe.

The project is the user's home so that one pair of agent folders, `.claude/skills/` and `.agents/skills/`, is written both by the project-level placement and by the user-level one, through the same `mirror()`. With a home of its own the model would hold four agent folders, and the model's steps grew past what TLC's table can hold.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `legacy(skill, removal)` | In a separate project the reader supplies an unmarked skill listed in a format 1 manifest in Claude. The host calls `removeExports` if removing, otherwise `exportEnvironment` with that skill selected. | `preserved` compares the reader's whole tree with the one left on disk after the call. |
| `takeBack(skill)` | In a separate project install and edit a placed Claude skill. During reinstall, the reader substitutes an unmarked folder at the call to rename the edited placement aside, before the move itself. | The same comparison after reinstall. The rename hook must fire. |
| `install(selected, global, arriving)` | The release of `acme/kit` provides the `selected` skills through `main`; where empty, it provides only `applets/page`. The driver writes the complete format 3 release under the environment root's `.spex/packages/acme/kit/`, including both `skills/kit/` and `skills/tool/` and the applet whether public or private. It prepares format 2 requests and a lock entry listing all those files and the public paths, with the matching format 3 install record. It then calls the production [`exportEnvironment()`](../../../src/lib/environment/exports.ts): where `global` is false with the project as root and working folder and no user home, as `spex install` does; where it is true with the global root, no working folder, the project as the user's home and the agents `claude` and `codex` present, as a host installs the global environment, so the user-level folders of both are written. Where `arriving` names a skill, the reader puts a folder of their own under it in `.claude/skills/` during the call (below). | After the call returns, `reader` is each skill under whose name `.claude/skills/<skill>` is a real folder holding exactly the entries the reader last wrote in it, each file's bytes and executable bit, its folders, and nothing more; `placed` is each skill under whose name a real folder's `SKILL.md` holds the bytes of the release's `SKILL.md` of that skill. `agentsReader` and `agentsPlaced` are the same for `.agents/skills/`. |
| `unpair` | A host that stops pairing the project calls the production [`removeExports()`](../../../src/lib/environment/exports.ts) on it. | After the call returns, the same four fields as for an install. |
| `put(skill, agents)` | The reader, in any editor or shell, between calls. | It writes `<skill>/SKILL.md` and `<skill>/notes/more.md` in `.agents/skills/` where `agents`, else in `.claude/skills/`, with text of the reader's own, and records them as what the reader wrote there. The model lets the reader put a folder only where nothing stands; anything a broken placement left at the path is removed first, so the folder holds exactly what the reader wrote. It reports no effect. |
| `edit(skill, agents)` | The reader, between calls, in the folder under the name, whoever put it there. | It appends a numbered line to the folder's `SKILL.md`, where that file stands. Where the folder is the reader's, it adds the same line to its own record of what the reader wrote, from that record and not from the disk, so a file the placement changed before the edit still differs from the record after it. An edit of a placed folder is never recorded as the reader's folder: it stays Spex's. It reports no effect. |
| `remove(skill, agents)` | The reader, between calls. | It removes the folder under the name, whoever put it there, and forgets what the reader wrote there. It reports no effect. |

**The late arrival.** For `install` with `arriving`, the driver wraps the file system's `copyFileSync` for the length of the call, the module's named import of it included, through `syncBuiltinESMExports()`. Right after the code first copies a file into its staging copy of that skill for `.claude/skills/`, `.claude/.spex-staging-*/new/<skill>/`, the driver puts the reader's folder at `.claude/skills/<skill>`: the install has by then decided the name is free and is placing the skill, and has not yet moved anything into place. Where the code copies nothing there, the driver puts the folder once the call returns. The reader's own writes go through `writeFileSync` and `mkdirSync`, which are not wrapped.

**Disposable installs.** Only during an install, the driver checks each descriptor with `fstatSync` in place of waiting for `fsyncSync` and restores the original function on exit. Every sequence has fresh folders. Placement still writes, renames, removes and rereads real files. The cases observe the trees after successful calls without a restart, so they do not test flush failures or crash durability. The ordinary placement tests run with the real flushes.

## environments-77

The rule is about the folders the reader put in an agent folder, so the driver reads them on the disk after each call has returned: every entry, compared with what the reader wrote, never with what the call reports.
A folder written over, removed, given a file, losing one, or with a file whose bytes or executable bit changed drops out of `reader` or `agentsReader`; the rule forbids that at the call.

A match on the release's `SKILL.md` is a separate observation from preservation. A reader could write those bytes in a folder of their own. The two measurements can therefore coincide without a lost file, even though this fixture uses distinct texts.

Both isolated histories start from empty agent folders and leave the outer state alone.
In `legacy`, `placedHere` requires both the manifest entry and a mark, so installation skips the reader's folder and removal leaves it alone.
In `takeBack`, `mirror` checks the moved folder against the original record and restores the reader's unmarked substitute and skips the staged copy (exports.ts:514–532).
The three losses described in [the evaluation](../../../docs/guard-candidates/evaluation.md#what-the-placement-guard-found) would each change `preserved` to false.

The model takes from the reader that a folder they put holds files of their own, never the mark `.spex-placed` and never the release's `SKILL.md`, and that an edit changes a file's bytes and leaves the folder in place; from the driver's release and lock that `selected` names exactly the skills provided by `main` and exported under their native ids; and from the file system that a removal or a write is complete when it returns. The event field keeps its name for the existing case steps and translations; it describes public entries of one whole release, not a per-artifact request selection. An empty set still installs `acme/kit`, providing the applet alone, as environments-77 requires.

A copy of a placed folder that keeps its `.spex-placed` file, under a name the manifest lists, is taken as placed, as [environments-78](../../../specs/packages/environments.md#environments-78) states, and is written again or removed like any placed folder: the reader's own folder is taken to hold no such file, and the driver never puts one.

Not driven, and so not observed:

- a user's home apart from the project, whose user-level folders are written by the same `mirror()` as the project's, and an install of one environment reaching the agent folders of another;
- a working folder whose `.agents/skills` links to its `.claude/skills`, which the mirror writes once as one folder, and an aliased skill;
- a link, a file or a folder holding a `.spex-placed` file that the reader puts under a skill's name, and a reader removing the mark from a placed folder;
- a format 1 record used across multiple operations or naming several folders, or its introduction through a clone rather than direct setup,
- an arrival during removal, in `.agents/skills/` during install, or at a free name after the last check,
- an install that fails or stops part way, and a rename into place that fails, which leaves the replaced placed folder standing.

Each call is read only once it has returned: one that moved a reader's folder away and put the same files back before returning would not be seen.

### What the account adds

The [account](account.md) led to the isolated histories above. The following differences remain outside them.

#### Outstanding

**Further histories.** These paths remain unchecked. Bare line numbers refer to `src/lib/environment/exports.ts`. Other environment files are in that same folder.

- What happens if a reader takes a free name after the last existence test and before the new copy moves into place (515–535)?
- After pruning finds a recorded name absent or its folder placed, can it delete the reader's arrival or replacement at that path (474–481)? Can unpairing do the same between its own check and removal (676–680)?
- If `.claude/skills` links to `.spex/skills`, can an extra reader folder make the trees differ and be removed with the generated collection before the mirror looks (345–365, 1377–1383)? How does the rule apply to that shared location and to a linked installed collection replaced by installation alone (`install.ts:734–775`)?
- What happens with a matching record and a mark of unrelated bytes (308–333), or if just the mark is removed?
- Does the rule protect a link in place of a skill folder? Which changes to identity or permissions count when the bytes stay the same?

**Other differences still unchecked**

- A reader can replace an edited placement during staging, arrive between renames or act in `.agents/skills`. The guard cannot tell whether a folder disappeared or changed and was restored before return.
- A recorded but absent name, duplicate entries, a linked mark, an unlisted marked folder or a changed manifest can alter which reader folders a later pass skips, replaces or removes.
- Aliases, launchers, generated spec skills, missing sources or agents, links and separate or combined project and home passes can change where a reader's name is met. Preservation at each such location is unchecked, including where other writes reach it.
- Overlapping placements, installations and unpairings can act on earlier readings of the same folder. The guard misses changes to a reader's folder between those calls' decisions and writes, including across roots.
- Lookup errors, occupied staging paths, interrupted removals, failed moves, cleanup or publication can leave a different folder or record for a retry. Preservation through failure and the next call is unchecked. A failed restore leaves the tree in staging (491–497, 542–544).

#### Gaps in the evidence

For `install` the driver puts the folder just after the first real file copy into staging. If the copy hook misses, the driver puts the folder after the call, so the result alone cannot show when it arrived. In contrast, `takeBack` requires the move-aside hook to fire. The free-name cases allow either instant during placement.
The driver prepares the installed release and calls placement directly. It checks reader trees after normal return, edits only by appending to `SKILL.md`, and recognizes placement by that file alone. It does not vary nested edits, empty folders, executable bits, equal-length edits or reader bytes matching the release, or check marks, manifests, timestamps, link targets or exact modes independently.
No approved case shows the reader's replacement surviving deselection of both skills, an arrival after a no-copy call, or a project and global install in succession. There are no cases for competing writers, independent records or marks, linked collections, an interrupted swap followed by a retry, or arrivals during removal.
No probe brings the separate tests below into the guard. Host scheduling, lock recovery and differences between Windows and Unix filesystems under interruption remain unshown here.

#### Where the entries go

The table distinguishes the repeating steps from the two isolated histories.

| Entries | In the model | Outstanding |
| --- | --- | --- |
| H1, I1, R4 | `global` chooses the level. Both levels reach the same two distinct folders. | Caller IDs, absent agents, resolution of links, project boundaries and grouping by real location. Agent selection gives no assurance about who wrote a mark or who else can write. |
| H2, I2 | `selected` gives the public skills of one available release at the chosen root. | Source base, live or installed contents, missing or stale releases, refusal and the choice of spec destination. |
| H3, I3, O10 | Both folders get the same native names from `selected`. | Aliases, competing names, launcher filtering, generated spec skills and the comparison, removal and rename of the generated tree before either mirror. |
| H4, I5 | Each name in each folder can be absent, the reader's, placed and matching, or placed and edited. Editing retains ownership. Reinstall refreshes an edited placement and skips copying a matching one. | Who put it there apart from what stands there, its type, mark, record and lookup result. Identical files can hide a replacement. |
| H5, I4, O13 | Ordinary placements are listed and marked. `legacy` supplies a recorded name alone. | Early return, named and resolved paths, whether the manifest can be replaced, its source, format, accepted names in order with repeats, and the original text. The opening read serves the whole mirror (451–479). |
| H6, O17, R5 | The effects give the resulting reader and placed names. | Retained names, occupied temporary paths, old and new copies, cleanup and progress at failure. A move can leave a marked copy unlisted. Only empty-result removal checks current text against the opening text (542–562). |
| H7, T1, T5, R2 | Completed calls can repeat. | Lock target, waiting, refusal, reclamation, fresh checks and retries. The installed-tree lock covers the swap and placement separately (`install-record.ts:33–78`). It does not reserve an agent name for either. |
| O1–O5, T2 | `install` takes the resulting selection. | Earlier writes, refusal, release of the installation lock, rechecks and retry. Restoring requests and lock does not restore a skill (`src/commands/settle.ts:414–437,524–573`). |
| O7 | Only the resulting release is supplied. | Reuse or swap, identity checked under the lock, shared destinations, cross-device moves, recovery and cleanup (`install.ts:639–668,717–775`). |
| O8, O9 | `install` assumes current inputs and normal return. | Checks before and under the lock, the release reading kept for generation, refusal and partial completion through later project work (1305–1316, 1383–1389). |
| O11, O12, T6 | Project and home calls share `install` and the two folders across calls. | Grouping afresh per level, earlier groups' effects, project then home in one call, distinct homes and shared locations under different locks. |
| O14 | `install` drops deselected placements and keeps reader folders. | Each prior name's check and later removal, even after absence. A repeated name gives another opportunity for an arrival. |
| O15, I6 | Matching and edited placements both end up placed when selected. | First recognition, a separate mark lookup, equality by entries, bytes and owner execute bit, errors and changes before staging (345–365, 499–509). |
| O16, T4 | `arriving` adds one reader folder in Claude. `put`, `edit` and `remove` act between calls. | `takeBack` covers substitution at the move aside and observes the result of recognition there and restoration. Further changes between moves, during restoration or before publication remain unchecked (514–545). |
| O18, R3 | No separate publication step. | Versioned input and exclusion writes check possession and version. The mirror replaces a nonempty manifest directly. Failure may follow rename (`src/lib/files.ts:377–378,404–435`). |
| O19 | No separate exclusion step. | A shared Git directory can direct a write into a reader tree. Failure can stop the home pass (568–588, 625–658, 1442–1447). |
| O20, T3 | `unpair` keeps reader folders and removes placements. | Independent traversal by spelling, fresh manifest per spelling, repeated checks, force-removal and manifest deletion without the installed-tree lock. Two removals or removal and placement can overlap (669–685). |
| O28 | `edit` keeps the distinction between editing one's own folder and a placed copy. | Which translation changed, when, and which earlier writes survived a failure. |
| R1 | Operations complete in sequence apart from the one arrival. | Failed lookups counted as absence (373–379), changing links, partial deletion, rename outcomes and platform differences. No single filesystem call covers the sequence. |

R2 describes the Reader's snapshot. This working copy has `@openclaw/fs-safe` 0.26.13. Its `dist/file-lock-sync.js:353–355` acquires the lock for the callback and `dist/file-lock-sync-stale-admission.js:98–141,176` consults the reclaim checks and can remove an unchanged sidecar. This gives no exclusion across different targets or against a reader.

#### Paths that share a step and what is left out

- O1 and O2 pass an addition or deletion through `settleAndTell` to O5. O3 can reuse a current selection. O4 converts eligible empty inputs before resolving again. Each reaches the same project `install` through O7 and O8 as a direct O8 call once the inputs and earlier effects agree. A direct O7 call ends after installation. Its writes and the intervening checks remain outstanding even for the same selection.
- O6 is left out as a separate call. It prepares requests and possibly a lock, then returns without placing or holding protection into O8 (`builtins.ts:282–305`). O9 reads the resulting inputs. H2's version search adds no decision once the source, release, refusal and earlier writes are fixed (`current.ts:55–94`).
- O11 and O12 both use O13–O17. Project placement checks every configured group for outside links and writes exclusions. Home placement filters by supplied IDs and follows home links (1401–1449). Only the common selection and final effects coincide here. O20 shares recognition with O14, but has its own event, traversal and removal. Neither path supplies evidence for the other's deletion.
- O17 and O19 share O18 with input writers only for publishing bytes. O19 also follows O20 and serves installation, which can log an exclusion failure and continue (`install.ts:573–581`). With separate destinations and the outcome fixed, exclusion wording and unrelated file locks decide nothing about a skill. H6's report labels, counts and change flag are left out because the mirror acts on names and the opening record (467–562).
- O21–O23, O26 and O27 are left out as separate steps. Inspection, enumeration, reports, Atlas scans and checks return readings or diagnostics. They carry no lock or choice into placement. O21 uses O9 for inspection alone. O22 also informs source selection below.
- O24 and O25 are left out as placement steps. Explicit capture warns about a placed source and refresh passes it over. Both omit the mark in memory. Only a subsequent release supplies those bytes to O9 and O10 (`src/commands/export.ts:192–229,250–265,608–647`).
- O28 shares only the effect of an outside edit. O26 and O27 supply no write. I7's lookup and Atlas's digest calculation are left out once the affected file, resulting bytes and timing are fixed. Placement compares the tree, never the source lookup (`skills/skill-atlas/scripts/lib/pin.mjs:146–218`).

#### Cases and other evidence

The 23 cases distinguish editing a placed folder from replacing it. Six added cases pair preservation with loss on legacy replacement, legacy removal and substitution at the move aside. [The package guide](../../../docs/packages.md) also treats a copy retaining its mark as placed under a recorded name. The revised rule also brings environments-78 into approval.

The [defect study](../../../docs/guard-candidates/defects.md) records all four losses before `fee28556` with fixtures for the older formats. Only the staging loss was also judged at introduction. The earlier tables lacked `.agents/skills`, and the earliest lacked standalone removal.

| History | Where it stands now |
| --- | --- |
| A second install takes the reader's replacement (`4554d488`) | The reinstall cases keep the earlier manifest. `unmarked-taken.patch` accepts the name alone. |
| Deselection deletes the replacement (`4554d488`) | The forbidden case has `cleanup-by-name.patch` as well as the shared recognition fault. Its permitted counterpart is missing. |
| Unpairing deletes the replacement (`1b2372bb`) | Both cases and `unpair-by-name.patch` cover replacement before the call. |
| Staging loses an arrival (`15d0fb86`) | Both late-arrival cases and `skip-recheck.patch` cover arrival before the recheck. Either ownership check after copying suffices for this arrival, so the fault omits both. |
| A clone supplies the manifest | The [candidate evaluation](../../../docs/guard-candidates/evaluation.md) identified this gap. `legacy` supplies the resulting record at the point of use. `unmarked-taken.patch` trusts the name on both installation and removal. |
| A reader takes back a folder at the rename | `takeBack` makes the substitution after the staging check. `skip-moved-check.patch` removes only the check on the moved folder. |

`writes-over.patch` and `clears-the-rest.patch` cover a reader folder under a selected name and one beside it. The global cases put the reader's folder in `.agents/skills`. Other cases remove ordinary placements by deselection and unpairing.

Separate tests check marks, manifests, skips, timestamps, both legacy paths and that the staging and substitution hooks fired (`exports.test.ts:807–956`), links (`placement.integration.test.ts:503–518,554–647`) and competing and nested calls on one root (`environment-contract.integration.test.ts:1626–1701`).

## The code the rule depends on

The declaration's `code` names two files of `src/lib/environment/`; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`exports.ts`](../../../src/lib/environment/exports.ts) | `exportEnvironment()` builds `.spex/skills/` and mirrors it into each agent folder: `mirror()` reads the folder's manifest, tells a folder it placed from the reader's by `placedHere()` and the mark, removes the placed folders no longer selected, writes the selected skills it may, testing again after staging and after moving a folder aside, and records them. `removeExports()` removes the placed folders by the same test. Every kept fault patches it. |
| [`agent-folders.ts`](../../../src/lib/environment/agent-folders.ts) | The agent table names the project-level and user-level folders an install writes, `.claude/skills` and `.agents/skills`, and the folders `removeExports()` reads. |

Everything else the install reaches is input the model takes as given: the requests, release, lock and install record the driver writes, how a manifest says what a release provides, the building of `.spex/skills/`, the exclude file's block and the placement of specs, of which this package has none. The production `installRecord()` supplies only the installed-inventory record; preservation is judged independently from the bytes in the agent folders. The driver bypasses package resolution and installation and observes their valid output boundary.
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that alters what an install leaves in the agent folders is still found.

## Sinks

`sinks` names `PLACED_MARK`, the mark by which [`exports.ts`](../../../src/lib/environment/exports.ts) tells a folder it placed from the reader's, and `removeExports`, its removal of the folders it placed.
`apart` lists three files outside placement and removal.
[export.ts](../../../src/commands/export.ts) excludes the root marker from the captured skill's files and executable paths without changing the source folder.
[exports.test.ts](../../../src/lib/environment/exports.test.ts) reads the mark and calls `removeExports` only in tests, and [placement.integration.test.ts](../../../src/lib/environment/placement.integration.test.ts) calls it only to show that a removal leaves what a link out of the project leads to.
