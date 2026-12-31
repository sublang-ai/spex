<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Environment and destinations

An environment has a root, a selected set of releases, an optional working folder, a base for local sources, an optional user home and a list of agent IDs. Project and user destinations are separate choices. At either level Claude Code has its own skills folder and takes playbook launchers. Codex, Gemini, Kimi and OpenCode share another folder and take ordinary skills. Each spelling can lead through links to a different location or to the same place as another spelling.

### H2 Inputs and installed releases

Requests hold sources, aliases by public path and a language preference. The format 2 lock binds the request digest to packages by organization and name, their sources, public paths, requiredBy lists and file inventories. Only path sources carry dependency maps, and their locked file inventories are empty. Each immutable release has a format 3 installation record entry with source, sorted paths, digests, executable flags and public paths. Live releases use a local folder and its current inventory. Each accepted release supplies a directory, metadata and a set of paths.

### H3 Generated skills

One generated collection per environment holds trees keyed by public name. The run keeps a sorted name list and a set of launcher names. Trees contain directories and files with bytes and an owner execute bit used when copying. The generated collection and the agent copies have separate configured paths that can lead to the same location.

### H4 Agent entries and marks

Each immediate name in an agent folder can be absent, a real directory, a link including a dangling one, a regular file or another entry. A directory can contain an explanatory placement mark, other files, subdirectories and links. The mark written is fixed text with mode 0644. Recognition uses its type, without comparing its bytes, owner, age or the identity of the directory. There is no separate record of who created a directory.

### H5 Agent inventory

Each agent folder has one inventory. In memory it has an ordered list of accepted names and sometimes the original text. Every format requires marks. Only numeric 1 or 2 with an array supplies original text for removal during placement. New inventories are format 2 with sorted names.

### H6 Work in progress and results

A run uses a randomly named generation directory and, per mirror, a randomly named sibling of the resolved agent folder with new and old copies by name. Each mirror accumulates names retained or successfully installed. The report holds generated names, destinations and agents, changes and skips per spelling, distinct removed names, outside paths, missing packages, spec results, languages and a changed flag. Project exclusions hold a managed block per working path within the work tree.

### H7 Coordination

The installed collection has a writer lock per environment. Requests, the package lock and work tree exclusions have separate byte versions (digest or absence) and individual writer locks for versioned changes. Lock information includes host, process ID and creation time. The placement inventory and individual skills have no corresponding writer lock of their own.

## Operations

### O1 Add or change a request

The add command selects the project, validates a package and reads requests and lock. It accepts an internal local source after folder checks or queries registry versions for an explicit requirement or a range based on the newest compatible release. It retains existing aliases. Invalid requests and matches that are all incompatible stop here. With no matching release, an explicit requirement can still go to O5, while a bare request stops here. It passes the proposed edit to O5, then reports changes including O23 for changed packages still selected.

### O2 Remove a request

Remove or its short form accepts one unversioned package. It reads requests and lock, refuses a missing direct request and can trace parents to report direct dependents. It sends a deletion to O5. A package still required can remain selected. It reports the edit and changes as in O1. This uses the remaining selection even when empty.

### O3 Install a project

Install takes no argument and refuses absent requests. O5 uses the existing selection if current, resolving when absent or stale. Even reuse of installed packages leads to placement. It reads package states again, reports missing local sources and deferred built-ins, and uses O23 even for missing local sources. Only deferred built-ins skip O23.

### O4 Update a project

Update refuses a package argument, converts eligible empty inputs first, then asks O5 to resolve all requests again. Missing requests stop it. It reports package differences and recorded placement changes even when versions stayed the same. Earlier conversions stand on a later failure.

### O5 Resolve and dispatch

Read the candidate or current requests and the lock, including their versions. When resolving, consult local, Git and registry sources as requested, apply aliases and reject conflicting public names or aliases for absent entries. Check both input versions even on resolution failure. On success check again before publishing changed requests for an edit, then again before publishing a changed lock. Each publication uses O18. A refusal stops subsequent steps.

Run O7. A stale result stops here. Read the lock version again, then installed names. Refuse a changed version or a missing immutable package other than one explicitly deferred. Call O8 with the project as environment, working folder and source base, without a home. Return the report and notices. On a recognized write failure during input publication, installation or placement, an edit attempts to restore requests then lock under the versions published, deleting newly created inputs or restoring old bytes. Restoration conflicts or errors are reported separately. Other errors propagate as refusals. Completed package, skill and inventory changes remain.

### O6 Prepare a built-in selection

A host can supply a root, seed and registry. Validate the seed and version, obtain a pending request and return unchanged if none. With a lock already present, or without a compatible sole built-in request free of release dependencies, write just the pending request. Otherwise capture and validate the seed, build its inventory and selection, reject public name conflicts including spec skills, write the request, then try to write the lock against absence. A failed lock write is logged. This operation leaves placement to the host.

### O7 Install the selected release collection

A host or O5 supplies a lock, root, source base and content providers. Read requests, missing paths and live metadata. Return stale before swapping on disagreement. Check portable paths, prepare applicable engine exclusions, check confinement when selected and reject a linked or non-directory management root. Remember the installed directory identity. Reuse matching recorded files with accepted metadata and requirements, including a reduced selection where a built-in is deferred. Otherwise gather content, copy and validate the selected immutable files in staging, prepare engine support and write the installation record. Run any supplied pre-replacement callback.

Take H7's environment lock, recheck inputs and compare the installed directory number with the one remembered. On agreement move the old tree aside, then move the staged tree in. Across devices use an adjacent backup or copy to an adjacent temporary tree before renaming. On failure installing the new tree attempt to move the old one back. On failure clean staging where possible and report the error. On success discard the old tree, logging cleanup failure. Return after releasing protection. This operation by itself does not call O8.

### O8 Start placement

A host or O5 supplies H1 and a lock. Default the source base to the working folder or root unless supplied, including explicit absence. Reject a linked or non-directory management root. If absent, perform O9 before creating it and preparing its ignore settings. Acquire H7's environment lock, repeat O9, ensure the management directory and ignore settings, then refuse any recorded package without a current release. Busy, wrong entry, input and setup errors stop the run with any setup already done.

Run O10, O11 for a working folder, then O12 for a supplied home. For a project update line ending settings and then place project specs if applicable. Return H6. An uncaught error ends the sequence at that step. Earlier changes stand, including skills when a later spec step fails.

### O9 Read current releases

Read requests and disk lock. Reject incompatible inputs or a different disk selection when present. Check requested folders when a base exists. Assess staleness, capturing and validating available local folders under the real base. Read matching installation entries and check each immutable path for real enclosing directories and regular files. For each locked package take the matching live capture with equal dependencies or read installed metadata with locked inventory. Require matching organization, package, applicable version and public paths. O8 refuses stale inputs. O21 retains staleness as data.

### O10 Generate the full collection

Choose spec mode by I2. Clear a fresh random staging path and create it. In sorted package order report and omit unavailable releases. For each public entry except applets use I3. Copy only inventoried native skill files, setting 0755 or 0644 by owner execute bit. For an alias rewrite the declared name as a YAML string. Generate launcher instructions with the public name, native ID, package and version. For specs select a matching language ignoring case or use the original. Queue project specs separately or report no spec area. In skill mode copy the selected bytes and generate a description and reading instructions. Collect and sort names.

On generation error remove staging and propagate. Compare the full generated tree by I6 without an omission. If equal discard staging. Otherwise recursively remove the prior generated collection, then rename staging into place and flag a change. These are separate steps without a backup. Errors after generation can leave staging or an absent final collection. This replacement uses the generated destination directly, without H5.

### O11 Mirror to a project

Group every configured project destination by I1. Include launchers for groups with a launcher reader. Check each spelling for an outside path. Skip the whole group if any qualifies, reporting outside paths when names or a prior inventory exist. Otherwise run O13–O17 once per group in order. For each nonempty result record the agents and add exclusions for the inventory, retained skills and staging patterns under the named parents and eligible resolved parent. Run O19 even with an empty list. An error stops later groups and steps.

### O12 Mirror to a user home

Filter agent IDs to those supplied by the caller. Resolve their home-relative destinations, group anew by I1 and select launchers as in O11. Follow user links without the project boundary test. Run O13–O17 for each selected group and report nonempty results. Unselected locations receive no cleanup in this pass. There is no project exclusion update here.

### O13 Open one agent folder

If no name is desired and no inventory exists through the named path, return empty. Otherwise resolve the location, create missing directories, obtain the real path and examine the inventory entry at the named path. A detected directory or special entry stops the mirror before pruning. A link is allowed. Read H5 once by I4 at the resolved location. Keep this same reading for O14–O17.

### O14 Prune names no longer selected

Visit each prior accepted name in order. Pass over desired names. Test whether the destination stands, then if standing classify it by I5. Leave a standing unrecognized entry. Otherwise request recursive removal by path, including when the initial test found nothing. Ignore a missing-path error, propagate other errors and on success record removal for each spelling and once by name overall. This step alone does not set the changed flag. A stop here leaves earlier removals and the prior inventory.

### O15 Retain or skip a desired skill

After pruning choose the sibling staging path. For each desired name test existence and recognition as in O14. Report a standing unrecognized entry as skipped under every spelling and omit it from the new list. Otherwise separately test whether anything stands at the mark and, if so, compare the generated and destination trees by I6 ignoring the top mark. On equality retain the name without a write. Otherwise run O16. A comparison error that propagates ends the loop through O17's cleanup.

### O16 Stage and swap one skill

Recursively create a new staged copy in sorted order, copying regular files with normalized modes and descending into directories, omitting links and other types. Write the mark and set its mode. Repeat the standing and recognition tests against the original inventory. If now unrecognized and standing, report skips and continue without retaining the name.

For a standing recognized destination create the backup parent and rename the destination to the old position. Apply I5 there to what moved, using the same name and opening inventory. If unrecognized, rename it back, report skips and continue without retaining the name.

Rename the new copy to the destination. On success retain the name, flag a change and record each spelling. On failure with a prior destination, attempt a direct rename back, then propagate. Either restoration can fail and propagate its own error. A copy, marking or first move failure exits without a restoration attempt. Each move uses the path as it stands at that call.

### O17 Finish a mirror

A failed restoration leaves the staging path and its contents in place. On every other exit recursively force-remove the entire sibling staging path, including old copies. A loop or cleanup error stops before inventory publication. After normal cleanup build sorted format 2 text and reread current text through a regular-file target, treating read errors as absent.

With no retained names and both recognized prior text and readable current text, refuse differing text. On equality separately force-remove the inventory entry and flag a change. Otherwise leave an empty result's inventory alone. With retained names leave equal current text alone, otherwise publish via O18 without an expected version and flag a change. Return retained names. Already moved or removed skills stand independently of this result.

### O18 Publish shared bytes

For an ordinary replacement choose the supplied mode, existing regular entry's permissions or 0644. Exclusively create a random adjacent temporary file, write, set permissions, sync and close. For a versioned write take the individual lock, compare current byte version to expected, verify lock possession and rename. A mismatch or lost lock refuses replacement. For O17 rename directly without those steps. A rename replaces the entry at the path. On failure attempt temporary cleanup. Outside Windows sync the parent after replacement, so an error there follows the change. Versioned deletion during O5 restoration instead locks, compares the version and verifies possession before removal.

### O19 Update work tree exclusions

O11, O20 or a host supplies entries and a block. Installation also uses distinct engine and history blocks. Walk upward to the first work tree indicator, following its directory reference and common location if given. Return unchanged if none or unrecognized. Read the existing version, replace the block for that prefix, retaining unrelated lines and using known patterns to separate lines in an unterminated block. Escape nested prefixes, omit an empty block and leave identical text alone. Otherwise preserve mode or use 0644, create parents and use O18 with the read version. The writer propagates read, conflict or write errors, as do O11 and O20 after any preceding skill changes. Installation logs compiler history exclusion failures and continues. For engine links it stops when confined and otherwise logs the failure and continues.

### O20 Remove a working folder's exports

The library takes a working folder alone. Visit each distinct configured project spelling, skipping outside paths and inventories absent through that path. Read I4. For each accepted name separately test standing and I5. Leave a standing unrecognized entry. Otherwise recursively force-remove by name and append it to the result even for absence. Force-remove the inventory without a text comparison, including when parsing yielded no names. Continue to the next spelling, then clear the exports block via O19 and return the sorted list including repeats. An error stops there with completed removals in effect. This leaves generated and user collections outside the explicit traversal.

### O21 Inspect an environment

A host supplies a root and optional working folder, source base, home and store. Read inputs, returning empty placement data without a lock. Otherwise use O9, report missing sources and package and dependency state, inspect applicable project specs, then use O22 once per distinct configured path in the working folder or, when that is absent, the supplied home. Outside project paths yield empty lists. No agent-presence filter is applied. Input or inspection failures propagate without placement.

### O22 Enumerate recorded skills

A caller supplies an agent directory. Read I4 and return every name passing I5 in order. This read makes no changes.

### O23 Report project skills

List uses O21 and can refuse input errors or legacy folders. Install and edit reports can instead reread requests and use O22. Derive public names except specs, examine folder components for blockers, and consult the recorded names per spelling. Ignore non-launcher destinations for playbooks. Report a blocker first, then a recognized name with an existing skill document as placed, then an unrecognized standing entry as the reader's. In a current inspection with installed package and no dependency issues count other destinations as missing. Results affect output only.

### O24 Export an explicitly selected skill

Package export resolves each supplied folder, refuses duplicate real paths, links at the leaf, invalid trees or invalid skill metadata. It captures bytes and executable flags, omitting the top mark from the package copy. Duplicate names or a retained launcher of the same name stop export. If the real parent matches a project agent folder and O22 includes the basename, add a warning. The captured skill enters the authored package assembly. Source placement records are unchanged.

### O25 Refresh an authored skill

For each existing package skill without an explicit source, search configured project spellings for real directory components ending in its ID. Pass over O22 names. Capture as in O24 and require the declared name to match. Keep existing package content if none qualify, take the first equivalent copy or refuse differing bytes or executable sets. The resulting package can later supply O9 through a local request.

### O26 Scan skills in Skill Atlas

Scan, standalone export, serving and rescanning can read the same project and home locations. Select roots by scope and real path, skip absent roots, enumerate skills and read each real folder once, recording additional copies and merging identical copies. The scan does not classify folders by H5 or publish placements.

### O27 Check translation records

Atlas in check mode takes target paths and can use O26 to identify shared files. It compares translation records with source bytes and applicable translation digests, reports missing, shared, incomplete or changed inputs and writes no translation.

### O28 Record translations

Atlas in write mode examines the same targets and identities, computes replacement records and passes over current translations. Refusals during preparation precede all writes. It writes prepared translations directly in sequence. A write failure reports earlier completed paths and stops. It does not update H5 or the placement mark.

## Identification

### I1 Destination groups

Agent IDs are matched exactly. Sort configured IDs by locale, retaining the first directory spelling per resolved location, all distinct labels and all readers. Any reader accepting launchers enables them for the group. Zero to several groups are possible per level. Resolution follows existing components by real path and expands broken links up to 64 times, retaining unresolved components. For project containment each prefix must resolve strictly below the root. Windows also tests broken link text normalized before traversal. O20–O23 use distinct configured spellings or paths independently of mirror grouping.

### I2 Roots and releases

Commands choose the nearest eligible request folder, otherwise work tree top, otherwise current folder, refusing excluded roots. A missing working folder or one resolving differently from the supplied environment root selects spec skills. A matching root selects project files if its spec directory exists, otherwise no spec placement. Each package key selects zero or one matching installed record or one live source by relative path. A null source base yields no live release.

### I3 Skill names

A public path selects its alias if supplied, otherwise its native ID. Specs default to organization and package joined by a hyphen, dropping the organization if over 64 characters. Resolution groups all claims by name, including specs in confined resolution, refusing multiple claims. Generation iterates supplied entries in order within sorted packages and uses the same destination for equal names. Each folder and name addresses one immediate entry or none.

### I4 Inventory lookup

Follow the single inventory path for a regular target and parse its text. A missing, nonregular, unreadable or unparsable result supplies no names. Filter an array to strings of at most 64 lowercase ASCII letters or digits with single internal hyphens separating nonempty groups. Retain duplicates and order. H5's format and raw-text decisions are independent of how many names survive.

### I5 Recognition at a name

Membership is any exact match in I4. Without membership recognition fails. For every matching name inspect the entry itself for a directory and then its mark itself for a regular file, without following either final link. An inspection error fails recognition. The separate standing test counts any entry including a dangling link, treating every lookup error as absence.

### I6 Tree equality

Compare sorted child names at both paths, omitting the specified mark only at the top on both sides. Listing failure means different. Match each pair as directories recursively or regular files by length, owner execute bit and exact bytes. Other pairs differ. Child status and byte-read failures propagate. Directory listing uses the supplied paths, including a linked top directory.

### I7 Original sources and copies

O24 uses the first matching real project parent and the actual basename. O25 considers all eligible paths in sorted project-folder order. O26 groups by real path, preferring project, then user, plugin and extra roots, favoring unlinked roots within a scope. O27–O28 distinguish multiple sources and other names or unseen hard links for the same translation before writing.

## Together

### T1 Installed collection writers

O1–O5 reach O7 and O8 in separate protected steps. O7's final swap and O8's O9–O17, nested O18–O19 and subsequent project work request the same environment writer lock. A later acquirer rechecks inputs and installation state. Timeout or stale-lock failure becomes busy. O7 also compares the earlier directory identity. The lock ends between installation and placement.

### T2 Work before acquisition

O1–O7 read or publish inputs, prepare content or reuse an installation outside the placement lock. O8 can run O9 and prepare the management directory before taking it. Individual version checks in O5, O6, O18 and O19 serialize publication per target only. O19 reads before locking. A changed version stops that publication.

### T3 Unlocked removal

O20 can overlap another O20 or O8 on the same inventory and entries. It takes no installed collection lock. O19 protects only the later versioned exclusion change. Each removal uses its own previous reading and later path lookups.

### T4 Other readers and writers

O21–O28 and people or tools editing agent folders do not acquire the placement lock. They can run between inventory reads, recognition tests, each move, cleanup, recursive deletion and inventory publication. O16 repeats recognition on the moved entry before publishing its replacement. O14 and O20 do not repeat it before deletion. O17 compares text only on the empty-result removal branch.

### T5 Repeated placement

A second O8 for the same protected root normally waits or returns busy, then on acquisition reads current state anew. It compares generated and agent copies again and uses a new staging name. No prior staging directory is enumerated for recovery. A later O7 can also refuse a changed installed directory even with equal requested versions.

### T6 Shared locations through other roots

Different environment roots can reach the same working folder or user home through O11 or O12 without sharing an environment lock. Within O8 the project pass finishes before the home pass and each groups independently. A link can also make an agent path reach a generated or installed collection, which O10 or O7 replaces as a whole by its own path. O20 revisits distinct spellings even where they lead to one location.

## Relied on

### R1 Filesystem and runtime

Source: package.json lines 83–84 and the Node imports in exports.ts and files.ts. Node 22.15 or later is configured. No bundled operating-system guarantee for these calls was found. O7–O20 rely on synchronous path lookup, link handling, directory enumeration, recursive removal, exclusive temporary creation, rename and sync. Windows uses the extra I1 interpretation and omits O18's directory sync. O7 handles cross-device moves explicitly. O16 uses sibling staging and accepts an optional caller rename for the two outward moves, using the runtime for restoration. No promise was found that multiple lookups, moves or recursive changes form a single indivisible action or survive interruption together.

### R2 Environment lock provider and time

Source: package.json line 98 and install-record.ts lines 17–78. The configured fs-safe 0.26.13 call requests a synchronous exclusive step, a one-second timeout and removal of an unchanged stale record. Its implementation and independent documentation were not found here. On all platforms the callback rejects reclamation if reported held by this process. Otherwise it accepts a matching local process ID of this process or a local process reported absent. Remaining identified records, including live or foreign ones, qualify after ten minutes by modification time, incomplete ones after thirty seconds. This relies on host names, process probes, clock and timestamps. It covers T1's protected portions only.

### R3 Individual publication locks

Source: files.ts lines 250–305 and 404–435. The same provider is asked to retry within one second, recover unchanged ended locks and verify possession before versioned replacement. Unknown or foreign holders age out after ten minutes. Local decisions use boot time, process start or an absent process. O5, O6 and O19 rely on byte versions and these checks for individual writes. O17's inventory replacement, direct deletions and directory moves bypass this mechanism.

### R4 Callers and placement evidence

Source: agent-folders.ts lines 14–38, exports.ts lines 95–114 and docs/upgrading.md lines 270–279. The configuration specifies agent locations and launcher eligibility. O12 uses supplied IDs, without detecting installed agents itself. The upgrade documentation describes marks and legacy names. No guarantee was found authenticating the writer of an inventory or mark, reserving a directory name between calls, excluding other writers, or coordinating hosts that supply different roots. O13–O25 use the evidence at their respective read times.

### R5 Temporary names

Source: exports.ts lines 34, 492 and 1317, install.ts lines 693–695 and files.ts lines 407–413. The runtime supplies random UUIDs in all configurations. O7, O10 and O16 rely on separate staging names. O10 clears its chosen location first and O17 removes its staging location recursively unless restoration failed. Only O18 uses exclusive creation for its temporary file. No absolute uniqueness promise was found.

## Where read

Source keys below identify the original snapshot. Numbers following a key are line ranges.
For the change in `48afb403`, H5, H6, I4, I5, O16, O17, O22, T4 and R5 use `src/lib/environment/exports.ts` lines 303–340, 451–562 and 1417, and R4 uses `docs/upgrading.md` lines 269–279.

- Pkg — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/package.json
- Upgrade — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/docs/upgrading.md
- Files — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/files.ts
- exports — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/exports.ts
- agent-folders — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/agent-folders.ts
- current — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/current.ts
- install-record — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/install-record.ts
- layout — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/layout.ts
- format — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/format.ts
- resolve — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/resolve.ts
- builtins — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/builtins.ts
- install — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/install.ts
- index — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/index.ts
- requests — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/lib/environment/requests.ts
- cmd-environment — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/environment.ts
- cmd-settle — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/settle.ts
- cmd-add — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/add.ts
- cmd-remove — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/remove.ts
- cmd-install — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/install.ts
- cmd-update — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/update.ts
- cmd-list — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/list.ts
- cmd-export — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/src/commands/export.ts
- atlas — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/skills/skill-atlas/scripts/atlas.mjs
- roots — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/skills/skill-atlas/scripts/lib/roots.mjs
- scan — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/skills/skill-atlas/scripts/lib/scan.mjs
- pin — /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot/skills/skill-atlas/scripts/lib/pin.mjs

### Entry sources

- H1 — exports 95–114, 678–681, 1382–1441. agent-folders 14–38.
- H2 — current 21–95. install-record 102–139, 168–191. requests 198. builtins 258–274.
- H3 — exports 182–209, 1307–1373. layout 18–35.
- H4 — exports 79–84, 330–338, 378–386, 505–508.
- H5 — exports 303–345, 535–551. format 90–99.
- H6 — exports 148–180, 492–552, 1316–1319, 1420–1439.
- H7 — install-record 17–78. Files 164–183, 250–305, 404–435.
- O1 — cmd-add 30–31, 56–120. cmd-settle 912–950.
- O2 — cmd-remove 4–43. cmd-settle 912–950.
- O3 — cmd-install 20–55. cmd-settle 390–409, 524–575.
- O4 — cmd-update 39–72.
- O5 — cmd-settle 390–575. resolve 604, 618–641.
- O6 — builtins 258–305.
- O7 — install 609–775. install-record 139–163.
- O8 — Pkg 21–28. index 43. exports 95–114, 1294–1306, 1373–1380. install-record 50–78. layout 50–76.
- O9 — current 37–95. install-record 126–158, 168–191.
- O10 — exports 182–301, 351–372, 773–776, 1146–1165, 1302–1373.
- O11 — exports 1382–1433. agent-folders 28–38.
- O12 — exports 678–681, 1391–1407, 1434–1441.
- O13 — exports 457–476. Files 206–226.
- O14 — exports 476–487.
- O15 — exports 488–504, 532–534.
- O16 — exports 196–209, 505–534, 1407.
- O17 — exports 532–553. Files 377–385, 404–435.
- O18 — Files 278–305, 340–364, 377–435.
- O19 — exports 558–649, 674, 1423–1432. install 573–580.
- O20 — exports 659–676. index 43.
- O21 — exports 1242–1292. current 37–95.
- O22 — exports 311–345.
- O23 — cmd-list 55–68, 138–153. cmd-settle 317–344, 618–629, 659–695, 721, 944–949. cmd-install 34–52.
- O24 — cmd-export 192–229, 549–625, 753–768, 777–799.
- O25 — cmd-export 238–266, 595–603, 629–647, 753–764.
- O26 — atlas 249–288. roots 27–29, 278–309. scan 40–108.
- O27 — atlas 249–250. pin 140–193, 219–223.
- O28 — atlas 249–250. pin 140–218.
- I1 — agent-folders 28–38. exports 396–455, 659–666, 1284–1290, 1391–1419.
- I2 — cmd-environment 101–107, 318–320. exports 773–776. current 21–25, 55–95.
- I3 — exports 257–276, 1321–1362. resolve 604, 618–641. builtins 268–274.
- I4 — exports 311–324. format 90–99.
- I5 — exports 330–346, 379–386, 476.
- I6 — exports 351–372, 501, 1367.
- I7 — cmd-export 238–266, 608–623. scan 40–108. pin 146–166.
- T1 — cmd-settle 524–573. install 717–722. install-record 50–78. exports 1295–1299, 1373–1379.
- T2 — cmd-settle 390–409, 442–509. builtins 282–305. install 639–722. install-record 51–70. Files 404–435. exports 623–648.
- T3 — exports 659–676, 457–553.
- T4 — exports 343–346, 476–552, 667–672, 1284–1291. cmd-export 192–229, 250–266. scan 74–93. pin 178–218.
- T5 — install-record 33–78. install 640–641, 718–722. exports 492–534, 1295–1299, 1316–1319.
- T6 — exports 396–455, 659–674, 1367–1374, 1391–1441. install 733–775.
- R1 — Pkg 83–84. exports 34–51, 111–114, 396–455, 518–534, 1407. Files 404–435. install 733–769.
- R2 — Pkg 98. install-record 9, 17–78.
- R3 — Files 15, 250–305, 353–364, 404–435. exports 535–550.
- R4 — agent-folders 14–38. exports 95–114, 311–345, 1434–1439. Upgrade 270–279.
- R5 — exports 34, 492, 531–534, 1317–1319. install 693–697. Files 407–413.

### Limits of the reading

I found no production caller in the snapshot for standalone removal or for selecting the user home and agent IDs on a global placement. I could not follow external host startup, unpairing, scheduling or retries, agents' own loading behavior, or independent filesystem writers. I found no bundled implementation of the lock dependency or runtime filesystem documentation. I did not search project history, other guard material, external sources or live machines. I followed package sources to the selection and inventory used for placement, without tracing remote service internals, every possible caller-selected output path of unrelated tools, or downstream consumption of generated instructions. This was a source reading without executing the application.
