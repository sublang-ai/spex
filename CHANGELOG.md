<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The `guard` skill 6.0.1 keeps in `references/settling.md` how to settle
  what a run reports, from translations that differ to a kept fault not
  caught, and reads it only when a run reports one of them.
- The `guard` skill 6.0.2 keeps the forms of the files step 5 writes in
  `references/module-probes-faults.md`, and those of a translation and a
  proof file in `references/translation-form.md` and
  `references/proof-form.md`, which Drafters and Provers are given. Before
  step 1 it reads less than half as much of the forms.
- The `guard` skill 6.0.3 looks up a line of a report in
  `references/results.md` by the words the line prints and reads only the
  section it leads to, no longer the whole file.
- The `guard` skill 7.0.0 has a separate agent describe the behavior
  around the rule from the code before it writes the declaration, and
  keeps that account in `account.md` in the binding's folder. The review
  note says where each entry went and what the guard leaves open, and the
  agent tells you the latter when it finishes. It proposes wording for
  requirements the rule leaves unstated and cases for differences the
  model keeps. Only the spec items carry those lessons to other projects.
- The `guard` skill 7.0.1 says what to do where a command, the module's
  process or the tests reach the time limit and where a model has no end.
  It adds no permitted case for a rule that applies at no step where a
  failed case is the cause, and where Drafters and Provers can read files
  it copies their forms without reading them.
- The `guard` skill 7.0.2 states once how to write a module, probes, kept
  faults and the review note, which step 5 repeated. Two references
  replace `references/module-probes-faults.md`: `references/probes.md`,
  read only where a binding has probes, and
  `references/module-and-faults.md` with the rest. When it finishes, the
  agent gives you the path of the review note and tells you itself what
  the guard does not check, with the part of the rule left unchecked.
- The `guard` skill 7.0.3 has the agents that describe the behavior,
  draft a translation or write a proof read their own instructions and
  write their own file. The agent you work with sends each a message of a
  few lines, where it used to copy out the whole prompt and then the file
  sent back, and reads about an eighth less to draft a guard.
- The `guard` skill 7.0.4 names a binding's `sinks` and `apart` when it
  writes the declaration in step 2, so that the first check of a new
  guard already looks for other code that reaches the guarded effect. It
  used to leave them for step 5, where it often forgot them.
- The `guard` skill 7.0.5 has the agent tell you in whole sentences what
  the guard does not check: what the rule requires, and where that goes
  unchecked. It often named only a topic, such as restarts.
- The `guard` skill 7.0.6 keeps in `references/redrafting.md` what a
  redraft asks for and reads it only before one. `SKILL.md` keeps the
  limit of one redraft on unchanged inputs, and states a few other rules
  once that it repeated.
- The `guard` skill 7.0.7 names in one step what to read before it
  writes a file of a guard it brings in step, and has a table of what to
  put back for each kind of path. A smaller model often missed both. It
  checks work it takes over from where the earlier session began. The
  skill also lists under `files` the folders where a new writer could
  appear, counts edits that cannot stand alone as one change of a kept
  fault, and uses another `tlapm` on the machine where `SPEX_TLAPM`
  names a file that is gone.
- The scaffold's `meta.md` keeps a spec package's `Intent` to three
  sentences on what the package is for, and its `map.md` summary to one
  (meta-23), with shared terms in a list opening `External Behavior`.
  `spex scaffold --update` brings the rule into an existing project.
- The `guard-candidates` skill 2.3.0 looks for outcomes users rely on
  even when every operation has a spec. It checks the limits of outside
  guarantees and ranks only the project's own rules. **Specs to settle**
  presents alternative wordings without ranking them and keeps the
  questions separate from possible defects.
- The `guard` skill 7.1.0 checks the rule against the outcome you want,
  even without a candidate report. You settle disputed cases before
  modeling. The agent checks where outside guarantees apply and considers
  the report's proposed faults only after an independent account of the code.

### Fixed

- `guard-candidates` 2.3.1 checks how the same request should behave
  in different starting states, including when an earlier action it
  depends on never happened.
- `spex verify` could pass a guard when the copy's process reported
  every sequence and then timed out before exiting. Spex now reports
  the timeout and still judges the completed sequences.
- Where a folder stands in the place of a file Spex keeps, such as
  `.spex/.gitignore`, `.gitattributes` or `spex.lock.lock`, `spex add`,
  `remove`, `install` and `update` now say so and what to do, instead of
  showing a system error. They also name a pipe there, which used to
  keep the command waiting, and a link at `.spex/placed.json`,
  `.gitattributes` or `.git/info/exclude` that leads to a folder, to
  itself or under a file. All of these are named at `home.yaml` in the
  Spex home as well.
- A failed `add` or `remove` no longer leaves its change in `spex.yaml`
  and `spex.lock` in those cases, nor where `.spex/placed.json` can't be
  read or a link to itself takes a folder's place.
- Where a `.git` file can't be read, `spex add`, `remove`, `install` and
  `update` now name it and say to make it readable. They used to say to
  make a folder writable, or named the Spex home.
- The repair in these messages names the path to move, so it can't be
  taken for `spex.yaml` or `spex.lock`.
- After a folder in the place of an agent folder's
  `.spex-exports.json` is moved aside, the skills are placed there again.
  A failed `add` used to leave a copy that Spex then took for yours.
- Installing or removing skills now leaves your unmarked skill folder
  intact even if a [format 1 manifest](docs/upgrading.md#from-7x) lists
  it. If you replace a placed folder with your own just before Spex
  moves it aside during installation, Spex restores your folder.
- A link at `.spex/packages` that leads nowhere no longer stops an
  install: Spex replaces it, as it does any other link there.
- Library: where a file or a special entry stands at `.spex`, or
  something other than a file where Spex keeps one, `exportEnvironment`
  and the file writers throw the new `WrongEntryError` of
  `@sublang/spex/files`, with code `wrong_entry`, and `install` throws
  an `InstallError` with it as the `cause`. They used to pass on a
  system error or, for `.spex/placed.json`, a `PlacementReadError`.
  `exportEnvironment` and `removeExports` now throw a
  `PlacementReadError` for a `.git` file, or the `commondir` it leads
  to, that can't be read, instead of a system error.

## [10.0.0] - 2026-12-24

### Added

- `spex guard bundle <guard> <folder>` writes what the agents drafting
  a guard's translations read: the items, the declaration, the
  declaration in TLA+ and the code the rule depends on. It prints one
  digest of those facts, so a redraft on unchanged facts is plain to
  see. With `--provers` it writes the translations and the statements
  to prove. It runs no tool and writes nothing in your project. See
  [Bundles for the drafting agents](docs/guards.md#bundles-for-the-drafting-agents).
- `spex guard read` prints every guard of the project as JSON: its
  items, cases and files, and how it stands against its approval and
  check records. It is what `readGuards` returns, without an import,
  and it checks nothing. See
  [Reading guards from other tools](docs/guards.md#reading-guards-from-other-tools).
- `spex guard tools` says how `spex verify` would find Java, TLC and
  the proof system: the version of each, or the cause a run would
  give. It downloads nothing and checks no guard. See
  [What `spex verify` needs](docs/guards.md#what-spex-verify-needs).
- Library: `reformatEmptyEnvironment(root)` in
  `@sublang/spex/environment` brings an environment that requests and
  locks no package from format 1 to format 2 and returns the names of
  the files it wrote. Any other environment stays as written.

### Changed

- Library: where a host's engine links a path source's playbooks, the
  install also lists the compiler's history, `.slc/` and `.slc-verify/`
  under each of that source's playbooks, in the working folder's
  `.git/info/exclude`, so Git no longer reports it. Hosts that compile
  can write the same entries with the exported
  `compilerHistoryExcludes`, passing every path source's together.
- When a guard's code changed since the guard last passed, its model
  didn't and the checks fall short, `spex verify` says so just above the
  last line of the guard's block. If the change is meant, ask your agent
  to bring the guard in step with the `guard` skill. See
  [Bringing a guard in step](docs/guards.md#bringing-a-guard-in-step).
- The `guard` skill is 6.0.0. It needs a CLI with the three
  `spex guard` commands and stops before drafting on one without them,
  CLI 9.0.0 included: upgrade the CLI when you run `npx skills update`.
  Copies from 3.12.0 to 5.0.3 look for `--revise` and stop on this CLI.
- `guard-history` 2.0.1 looks for the new line about changed code in a
  replay's report, and for the earlier one from an older CLI.
- The `guard` skill brings a guard in step in a commit of its own. It
  compares every path it changed with what it may change, and puts back
  the rest.
- The `guard` skill takes the drafters' and provers' inputs from
  `spex guard bundle` instead of assembling them by hand or from a
  `spex verify --output` run.
- The `guard` skill reads the guards a change touches with
  `spex guard read`, wherever the CLI runs, instead of importing the
  library or inspecting each guard's files by hand.
- The `guard` skill asks `spex guard tools` about Java and the proof
  system before it drafts, instead of restating how `spex verify`
  finds and accepts them.
- The `guard` skill's results reference no longer repeats, cause by
  cause, what a `Cannot be checked` line already says: it keeps the six
  things the line does not say.
- The `guard` skill 5.0.1's results reference no longer repeats, cause
  by cause, what a line under `Result: Inconclusive` and the skill's
  own steps already say: it keeps the nine things they do not say.
  Its formats reference now says that on Linux a run also stops a
  process that started a session of its own, while its environment
  holds the path of the copy's folder.
- The `guard` skill 5.0.2 keeps the instructions for having proofs
  written in `references/proofs.md`, and reads them only when it has a
  proof to write, correct or check again.
- The `guard` skill 5.0.3 keeps in references what to do where Spex
  finds a rule broken, how to bring a guard in step and what a later
  change calls for, and reads each only when it comes to that.

### Removed

- **Breaking:** `--space` on `spex login`, `logout` and `whoami`, and with
  it every Space account. The three commands act on the registry alone:
  the one `--registry` names, else the project's, else the public one. A
  sign-in an earlier version stored for a Space is neither used nor
  removed, and `home.yaml` stays as it is. Your registry sign-ins are
  kept. See [Upgrading from 9.0.0](docs/upgrading.md#from-900).
- **Breaking:** `space` in `spex.yaml` is ignored, whatever its value,
  and never written. A file that has it is read and edited as before,
  and its `spex.lock` stays current.
- **Breaking:** `@sublang/spex/git-host` is a registry's account client
  alone. `fileCredentialStore(home, url)` and `GitHostClient` take no
  scope. Leaving it out used to mean a Space: the same call now reads
  and writes the registry sign-in of that address. `startDeviceSignIn()`
  takes no arguments and `startBrowserSignIn()` no `admit`. Gone are
  `describe`, `repositories`, `repository`, `create`, `prepareBranch`,
  `credential`, `holding`, `onHold`, their types, `AuthScope`,
  `AdmitAccount`, `anotherAccountError`, the `retryRead` call option,
  the error kinds `pending` and `name_taken` and the sign-in cause
  `account`.
- **Breaking:** `@sublang/spex/home-file` no longer changes a home's
  instances: `withSignIn`, `withSignOut`, `withDisplayName`,
  `withoutInstance`, `isSpaceGitOrigin` and `InstanceRefused` are
  gone. It still reads formats 2 and 3 and keeps the instances they
  list.
- **Breaking:** `@sublang/spex/environment` no longer has
  `Requests.space`, `environmentInstance`, `setSpaceIn`,
  `rehomeBuiltinLock`, `RegistryClient.spaces()` or
  `SpaceDirectoryEntry`. `environmentRegistry` takes the requests alone
  and returns `{ origin }`, and the functions that prepare the built-in
  package take no Space.
- **Breaking:** `spex verify --revise` and the `SPEX_AGENT` variable.
  `spex verify` calls no agent and never exits 3. Drop both from your
  scripts and CI, and ask your agent to bring a guard in step instead.
  See [upgrading](docs/upgrading.md#from-900).

### Fixed

- `spex update` brings a project with no packages from format 1 to
  format 2. It used to refuse until you edited `spex.yaml` by hand,
  although there was nothing to review. In `spex.yaml` only the format's
  number changes. Other package commands now point such a project to
  `spex update`. A project that requests or locks a package still needs
  its [review](docs/upgrading.md#review-requests-and-replace-the-old-lock).
- Where `.spex` is a file, `spex add`, `remove`, `install` and `update`
  now say so and what to do, instead of showing a system error. A failed
  `add` or `remove` there no longer leaves its change in `spex.yaml` and
  `spex.lock`. The same holds where `.spex` is a link to a file or to
  itself, and the library's `install` now names such a link as well.
- A release read from a folder or a Git revision no longer includes the
  two files a playbook compiler writes about the machine it ran on:
  `<id>.playbook/build-manifest.json` and the playbook engine's
  `<id>.playbook/package.json`. Both hold absolute paths, so
  `spex publish` would have uploaded the author's folder names. A
  `package.json` of your own in that folder is still included, and a
  lock or archive that already lists either file installs as before.
  A Git source whose revision holds either file locks without it from
  now on, and an earlier Spex refuses that new lock: update every
  reader of the lock, or remove the two files from the revision.
  The engine's file also gave the modules in `<id>.playbook/` their
  module type. A compile writes it again; a release read without one
  can state the type in a `package.json` at the playbook root. The
  compiler's entry `<id>.mjs` names the build record, so an engine
  that checks it now asks for a compile everywhere, as it already did
  wherever the same engine did not stand at the recorded path.
- A working folder below its repository's top whose path holds `[`,
  `*`, `?` or `\` now has its entries in `.git/info/exclude` match
  that folder alone.

## [9.0.0] - 2026-12-23

### Added

- `spex verify` shows where it is while it runs: the guard, the step and,
  in a terminal, the time the step has taken. Where its output is no
  terminal, as in most CI logs, it prints a line as each step begins.
  These lines go to standard error.
- In a terminal, `spex verify` prints a short report: a few lines for a
  guard that passes, and for one that doesn't, the rule, the sequence
  that breaks it and what to do. Set `SPEX_REPORT=all` for every line. A
  pipe or a file, as in CI, still gets the whole report, or the short one
  with `SPEX_REPORT=short`.
- Where a run checks several guards, the report names those that don't
  pass just above the count.
- `spex verify --output <folder>` leaves each guard's report as data in
  `<folder>/<guard>/report.json`, so that a program no longer has to read
  the printed report. A run that can't write one says so and exits 1.

### Changed

- **Breaking:** `spex verify --keep <folder>` is now `--output <folder>`,
  and `--keep` is refused. Each run now empties the folder of every guard
  it checks before it starts. The `guard` skill 4.0.0 and `guard-history`
  2.0.0 need this version of the CLI: run `npx skills update` when you
  upgrade.
- `guard-history` 2.0.0 reads a guard's report file and nothing of the
  printed report. The replay script's own `--keep` is `--output` too, and
  `--read` no longer takes a folder an earlier version kept.
- The GitHub release of each CLI version includes the package published
  to npm. A `cli-v` tag now appears only after that package has passed
  every release check on Linux, macOS and Windows.
- The `guard` skill 3.15.0 drafts guards that miss less. It splits a
  rule that holds two promises by asking which fault breaks one alone,
  keeps only the events and effects a case needs, and looks for a moment
  at which each protective check in your code is the only one left, so
  that removing it can't go unseen. It lets someone else act at every
  wait between reading a value and writing from it, and both after and
  before the two halves of a compare-and-write.
- The `guard` skill 3.17.0 finishes your guard even when your code
  breaks the rule. It used to stop there and ask for a fix with a
  regression test first. Now the agent only models what your code does,
  and `spex verify` finds whether that keeps the rule. You get the
  shortest sequence that breaks the rule and a guard to approve, which
  fails until the code is fixed. A permitted case now says what the code
  is to do, whether or not today's code does it.
- When a guard's rule is broken on the model, or a case fails without
  your code, `spex verify` now runs your code too. It tells you whether
  the code really does it (`Violated on the code`, `Case failed`) or the
  model misread the code (`Code differs from the model`). Before, it
  stopped at the model. What the code did now decides the result ahead
  of `Rule broken on the model`. The `guard` skill 3.18.0 uses this.
- `spex verify` runs your code before it checks a guard's proofs. If the
  code breaks the rule, differs from the model or fails a case, it skips
  the proofs, since the code or the model has to change first. It still
  checks them with `--full`, and when `--revise` brings a guard in step
  and leaves its model as the check record held it. The `guard` skill
  3.19.0 follows the same order: it runs your code as soon as the model
  is ready and has proofs written only once your code matches the model.
- The `guard` skill 3.20.0 and `guard-history` 1.1.1 always read the
  whole report of `spex verify`, even where you asked for the short one.
- `guard-candidates` 2.2.1 no longer marks a rule `fix needed first`. It
  says that the rule's guard will fail until the code changes.
- `guard-candidates` 2.2.0 finds the rest of a promise you already guard.
  It reads what each guard's tests can cause and lists the routes,
  writers and stored values left open, asks who else could have written
  what your program trusts, and names a test, or stages the input itself
  in a scratch folder, for each stored record that says what to remove or
  overwrite. Ask for the smallest complete set to leave the number of
  rules open. The report adds guards to strengthen and requirements that
  need an ordinary test instead.
- `guard-history` 1.1.0 fits more past trees and says better what a
  replay proves: when a later commit may stand in as the control, whose
  defect a difference is, and which evidence was written with the fix in
  view.
- The `guard-history` replay script reads a finished replay again. With
  `--read <folder>` it prints the summary, and any kept sequence with
  `--sequence`, without building or verifying anything. For a kept fault
  that is not caught but doesn't give the model's effect everywhere, it
  shows the first such sequence. For a forbidden case the code did not
  carry out though its sequence broke the rule, it says which other
  effect came, and at which record. It lists the code's other forbidden
  sequences after the named cases, and puts the cases with nothing to
  report in one list. It no longer doubts a verdict on a kept fault that
  the report settles, and no longer prints why `node_modules` was linked
  instead of cloned.
- The pull request check names each guard a change removes.

### Fixed

- A sign-in is no longer lost when another process holds
  `credentials.yaml` for longer than a second. Spex checks that it can
  save the renewed sign-in before it asks for one, and `spex logout`
  checks the same before it revokes. If the file becomes locked after
  that, Spex keeps trying for 20 seconds, then says what could not be
  saved instead of "nothing was changed". `CredentialStore` in
  `@sublang/spex/git-host` gains an optional `assertWritable`.
- Several Spex processes changing `spex.yaml`, `spex.lock`, `home.yaml`
  or another shared file at once no longer lose each other's changes. If
  one keeps a file for more than a second, the other says the file is
  busy. A paused process no longer loses its hold on the sign-in file
  and then undoes a newer sign-in.
  Library consumers: a versioned write and `updateHomeFile()` may now
  throw `FileBusyError` (code `file_busy`) from `@sublang/spex/files`.
  Nothing was changed, and the write may be tried again.
- `spex scaffold --update` no longer overwrites changes to
  `specs/meta.md` or the spec-format decision record that Git doesn't
  have, such as an edit saved while it asks for your agents or one in an
  ignored `specs/`. It names the file and asks you to commit it first.
- `spex scaffold` keeps an edit saved to `CLAUDE.md`, `AGENTS.md` or
  `GEMINI.md` while it updates that file.
- `spex scaffold --agents=claude` keeps Spex's instructions when
  `CLAUDE.md` is a symbolic link to `AGENTS.md`, or the reverse.
- `spex scaffold` keeps text under a level-1 heading that follows its
  section in an agent instruction file.
- Refreshing a package with `spex export` no longer overwrites a change
  saved in its `spex-packages/` folder while the refresh runs. It names
  the changed file and asks you to retry.
- Resolving or installing a Git source no longer trusts files altered in
  the home's `cache/git-trees/`. Spex checks them against the commit and
  exports it again where they differ.
- Library consumers: a project playbook whose files are missing no longer
  launches the global environment's playbook of the same name.
  `moduleLocations()` now lists it with `present: false`, and
  `launchModules()` reports it. `version` on such an entry is `null` for
  a Git source.
- Placing skills keeps your lines in `.git/info/exclude` when the closing
  marker of Spex's entries is missing.
- If a Space login cannot be recorded or undone, it still says why it
  could not be recorded. It also says what is left on this computer or
  at the Space and what to do about it.
- `spex scaffold --update` no longer refuses a framework file that was
  committed with CRLF line endings where `core.autocrlf` is on.
- `spex logout --space` revokes and removes a sign-in that a stopped
  login left on this computer, even if the Space is listed as signed out
  or isn't listed.
- `spex publish` prints the version it uploads, even if you change
  `version` in `meta.yaml` while the registry answers.
- `spex install`, `add`, `update` and `remove` no longer change anything
  outside the project through a link a clone carries at `.claude`,
  `.agents`, their `skills` folders, `specs`, `specs/packages` or
  `.gitattributes`. A folder there could be removed or written over. Spex
  names the link, leaves what it leads to alone and places the rest.
  Links between folders of the project still work. If you shared one
  skills folder among projects by such a link, Spex stops placing skills
  through it.
  Library consumers: `ExportReport.outside` lists those links,
  `SpecPlacement.blockedBy.outside` marks one that blocks a spec, and
  `removeExports()` leaves what they lead to.
- Skill Atlas 2.0.1 no longer loses a pipelines save when another atlas
  server or `pipelines --put` was suspended partway through its own. A
  running process keeps its lock on the state folder, and a save that
  lost its lock writes nothing.
- `spex approve` marks changed words with a Git older than 2.45, such as
  Ubuntu 24.04's, except in a partial clone, where that Git could fetch
  and Spex still says the earlier wording is unavailable.
- The `guard-history` replay script runs with a Git older than 2.45 too,
  and says so where a partial clone needs a newer one.
- Spex processes sharing a home no longer sign you out by refreshing
  the same registry or Space sign-in at once. They take turns, and the
  others use the refreshed sign-in. This covers only processes with
  this fix, so update every Spex that uses the home.
  `CredentialStore` in `@sublang/spex/git-host` gains an optional
  `withRefreshLock`.
- `spex install` no longer creates a file outside the project where a
  broken `.gitattributes` link leaves it through another link of the
  project, such as `inner/../rules` with `inner` a link.

## [8.0.0] - 2026-12-21

### Added

- `@sublang/spex/environment` adds optional `SpecPlacement.choice`, `SpecPlacement.blockedBy`, `RegistryError.archiveLimitBytes`, `ResolveErrorDetail.releaseIssues` and `Staleness.folderIssues` (on a stale lock), the `pending` inspection state and the required `ExportReport.changed` flag.
- `spex migrate <source> <destination>` converts a format 2 package
  folder offline into a separate format 3 copy. Review embedded paths
  and public entries before publishing under a new version.
- `@sublang/spex/environment` exports `migrateRelease(source, destination)`
  for the same conversion, `inspectEnvironment` for installation status,
  `publicEntries` for public paths and `appletLocations` for applet lookup.
- `@sublang/spex/guards` exports `readGuards(root)`: each guard of a
  project with its guard item, rule, cited items, cases and steps,
  binding, translations, proofs, kept faults and approval state, as
  plain JSON read from its files alone, with each error that kept a
  part from being read. Each entry's `checked` says how the guard's
  model, code and kept faults stand against its committed check record.
- `spex verify` writes each guard's check record,
  `guards/<guard>/checked.json`, for you to commit: the digests of the
  guard's model, its code and what its kept faults were tried on, and
  the versions that checked them. A later run whose model the record
  holds does not run the model check and the proofs again, skips the
  kept faults where the record holds them too, and always tests your
  code.
- When only a guard's code has changed since its recorded check,
  `spex verify --revise` calls the agent named by `SPEX_AGENT` to bring
  the guard in step. Without `--revise`, no agent is called.
- A binding can name `sinks`, the texts by which your code reaches the
  guarded effect. A guard cannot be checked while a copied file outside
  the code its rule depends on holds one, unless the binding lists that
  file under `apart`, as for a test of the sink.
- `spex verify --full` takes nothing from any check record and runs
  every step on every guard. Use it for releases and when you change
  how you install or pin TLC or the proof system.
- `@sublang/spex/environment` exports `placedSkills(dir)`, the skills
  Spex placed in an agent folder and that still stand there as its own,
  and `PLACED_MARK`, the name of the `.spex-placed` file each such
  folder holds.
- Library callers can distinguish `MissingDependencyError` and
  `LockMismatchError`, inspect the unmet requirement in a resolution
  conflict and see which spec copies placement wrote in
  `ExportReport.writtenSpecs`.
- `install()` and `exportEnvironment()` can throw `InstalledTreeBusyError`
  from `@sublang/spex/environment`, with code `installed_tree_busy` and
  the installed tree's path in `file`, after waiting one second for
  another writer. Wait for that writer to finish, then retry.
- The `guard-history` skill 1.0.0 shows which past defects a guard would
  have stopped. It finds repaired defects in your history, issues and
  pull requests, then runs the guard as it stands on commits that had each
  defect, the one before its fix and the one that introduced it, and on a
  control commit without it, in a folder outside your project. It needs a
  `spex` command that reports its version, the same for every run of a
  comparison. Install it with
  `npx skills add sublang-ai/spex --skill guard-history` and
  [ask about a guard](README.md#check-a-guard-against-past-defects).
  It starts from a defect ledger file that `guard-candidates` wrote and,
  on request, records each outcome in it with the guard's revision and
  the commits replayed. Its replay script's
  `--sequence` prints one sequence of the kept records with how each
  record was judged, and where the binding's commands or tests fail it
  shows their output from a rerun kept under `rerun/`.

### Changed

- **Breaking** — The CLI and package library now use spec package
  format 3. Each release declares public paths in `meta.yaml` under
  `main`. Installation takes whole packages and places those paths.
  Search and resolution skip older releases.
- **Breaking** — Review existing selections against each package's
  `main`, remove `select`, key aliases by public path and choose
  compatible sources. Set `format: 2` in `spex.yaml` and run
  `spex update` to replace the old lock. [Upgrade your team and CI
  together](docs/upgrading.md#spec-package-format-3). Older clients
  refuse the new requests and lock. The Spex Space registry now serves
  only format 3, so old locks cannot fetch removed releases. Ask
  publishers to migrate and republish at a new version.
- **Breaking** — In `@sublang/spex/environment`, `Manifest`, `Release`
  and their readers now use format 3. `readManifest` validates the
  whole folder. `Resolution.main` replaces `artifacts` and `exports`.
  Check `ModuleLocation.present` before reading `module`. Stale locks
  now raise `StaleLockError` with `reasons` on lookup, placement and
  playbook preparation.
- **Breaking** — Removed `InstallOptions.builtinUnserved`. If neither
  seed nor registry serves the locked built-in, installation leaves
  it out and continues with the other packages.
- **Breaking** — The environment library no longer exports
  `ARTIFACT_KINDS`, `KIND_FOLDERS`, `Artifact`, `ArtifactKind`,
  `IndexArtifact`, `LockedArtifact`, `PathPlace`, `ReadReleaseFile`,
  `ResourceArtifact`, `Selection`, `artifactFolder`, `artifactLanguages`,
  `checkRelease`, `inArtifact`, `manifestRequires`, `placeOf` or
  `providedArtifacts`. Use the release's `main` paths and inventory.
- `spex approve` on a guard approved before shows only what changed:
  each changed item marked against its earlier wording from your
  repository's Git history (`[-gone-]`, `{+added+}`) where that wording
  is found and its words differ, a gone item whose earlier wording is
  not found as `earlier wording unavailable` alone, each unchanged item
  by its file, and every case with its steps where the guard item
  changed or was added, else that the cases' steps are not compared; or
  one line that nothing changed. A first approval, an unreadable record
  and the new `--full` print the whole review. Either review records
  the approval at once, except that a record whose file already holds
  what it would write is left untouched. See
  [Approving again](docs/guards.md#approving-again).
  The `guard` skill 3.13.0 describes the new review and still shows every
  input in full before a delegated approval.
- `spex verify` reuses model checks and proofs across Spex versions
  when the model and record format match. [Recheck format 1 records
  once](docs/upgrading.md#guard-check-records) to upgrade to format 2.
- `spex scaffold` no longer adds an Apache-2.0 `LICENSE` to your project.
  See [Upgrading](docs/upgrading.md#scaffolding-a-project) for existing projects.
- `guard-candidates` 2.0.0 replaces `rule-miner` and recommends rules
  whether your specs cover all, some or none of the project. Install it
  with `npx skills add sublang-ai/spex --skill guard-candidates` and
  [ask for one shortlist](README.md#find-rules-to-guard). See the
  [upgrade guide](docs/upgrading.md#from-rule-miner) to keep your ranking preferences.
- `guard-candidates` 2.1.0 lists the repaired defects of your history
  before ranking, gives each recommended rule its past defects with
  their fixes and introducing commits, and, between rules of comparable
  loss within one kind of harm, puts a rule that past defects prove first.
  Each serious kind of harm keeps its strongest rule, marked
  `no past defect` where it has none. It says how far the history can
  be trusted, and under a thin history lets it decide only between rules
  otherwise equal. It starts from a defect ledger file you name, reuses
  a checked row's replay outcome only while the guard it names is
  unchanged, and writes the ledger to a file on request, in a form
  `guard-history` shares; see
  [this repository's ledger](docs/guard-candidates/defects.md).
- [Documentation and skill changes](specs/packages/release.md#release-63),
  including SVG diagrams directly in `docs/assets/`, get a shorter
  pre-push check and CI run. Other pull requests run the
  CLI tests and the guard checks in parallel, reusing recorded model checks
  and proofs where they match, and run `spex verify --full` on each guard
  whose check record they change, failing where the committed record
  differs from the one that run writes. Releases still run
  `spex verify --full`.
- The CLI, its guard, the scaffold and the skills build and test from the
  root of this repository, which now holds the one package. The
  [Spex IDE](https://github.com/sublang-ai/spex-ide) has its own
  repository and consumes the published CLI.
- The README is now a short introduction to Spex. The command reference,
  the guard guide and the upgrade notes are under [`docs/`](docs).
- The `guard` skill 3.12.0 checks for `--revise`, names sinks and
  reserves `--full` for the checks a record would skip.
- The `guard` skill 3.10.3 reports missing CLI options or proof
  statements and stops without trying other builds. The
  [quickstart](docs/guard-quickstart.md#use-a-source-checkout) explains
  how to use the CLI and skill from one checkout.
- **Breaking:** `GitHostClient.signOutRefused` in
  `@sublang/spex/git-host` takes the pair a call presented, from the new
  `accessCredential()`, in place of its access secret: an access secret
  alone cannot tell a refused pair from a newer one that shares it. A
  credential write may throw the new `CredentialsBusy` where another
  process holds the credential file. See
  [upgrading](docs/upgrading.md#from-7x).
- **Breaking:** `install()` in `@sublang/spex/environment`, handed no
  `registries`, asks its `registry` about a package only where the lock
  records that package from the same origin. A package the lock records
  from any other registry, or from no registry address, fails the
  install with an `InstallError` that names the recorded registry, and
  no request is sent. A host that installs from other registries hands
  `registries`, as the CLI does. See
  [upgrading](docs/upgrading.md#from-7x).

### Fixed

- [Package management](docs/packages.md) preserves the original spec
  on export refresh, keeps aliases on repeated adds and protects
  request and lock files on denied writes. Overlapping installs keep
  the winning files and report when another writer is busy.
- Package commands explain version, dependency, access and lock
  failures, report actual repairs and show the selected spec language.
  Search keeps control characters out of results. Publish rejects
  invalid UTF-8 in the manifest before uploading.
- `spex verify` names each forbidden case your code already carries out
  and the sequence that shows it. Kept faults get no credit for those
  cases. A fault is caught only by a violation absent from the run on
  your code.
- `spex approve` prints the review before writing the approval record
  and reports success only after the write. A broken output pipe stops
  approval during the review but leaves a written approval successful.
  The hint in `spex verify` addresses the person reviewing the rule and
  cases. This bug affected 8.0.0-beta.2.
- If the proof system fails on `--version` or `--where`, `spex verify`
  shows the start of its diagnostic along with the last line so a
  stack trace no longer hides the initial error. This bug affected
  8.0.0-beta.2.
- When proofs are no longer accepted for a recorded model,
  `spex verify` reports the record change and asks you to recheck
  before committing it. This bug affected 8.0.0-beta.2.
- `spex verify` lists late changes under the agent command's guard and
  counts them when deciding whether that guard passes.
- `spex verify` reports a guard as unapproved if its agent changed an
  approved item in a commit even when the working text matches.
- `spex verify` includes ignored files holding a guard's items and
  direct citations when it lists an agent's revisions.
- `spex verify` applies the same publication rules to immediate and
  late revisions, reporting one prohibited path per agent command.
- `spex verify` no longer credits a proof replaced during loading or
  writes a new model record when a cited item changes during a check.
- `spex verify` reruns the model check and proofs if the model it loads
  differs from the one it just matched to the check record.
- `spex verify` sees a change to an item while checking an earlier
  guard or between comparing and loading the guard that cites it.
- `spex verify` advances the check record's code digest only if the
  code it copied matches the project at the start and end of the check.
- `spex verify` excludes links to probes when it computes the code
  digest and checks an agent's edits. A check record that counted
  such a link shows a code change until Spex updates its `code` part.
- `spex verify` checks a guard named several times just once, in order
  of first mention. An agent's revision can no longer appear to pass
  on a repeated check in the same run.
- A credential write or removal happens only while the stored pair is
  the one its writer read, across Spex processes as well as within one:
  a late refresh, sign-in, sign-out or registry refusal no longer
  overwrites or removes a pair another process stored meanwhile. The
  processes take a lock on the credential file for that step; a lock
  left by a process that stopped is taken over, and a lock held too
  long ends the write with a plain message and no change.
- A forced Space `spex login` that signs in and then cannot record the
  account puts the earlier pair back and revokes the new one only while
  the new one is still stored, leaving a sign-in or sign-out another
  process made meanwhile as it is.
- Signing a pair out, as `spex logout` and that rollback do, still asks
  the Space to revoke it when its access token is near expiry and the
  refresh is refused or unanswered: the revocation goes with the stored
  token instead of being skipped, so a rolled-back sign-in is no longer
  left unrevoked.
- `spex scaffold --update` no longer overwrites a seed file you save
  while it runs: it replaces a seed only while the file still holds the
  bytes it judged to be a bundled version, and creates a missing seed
  only while none stands there, keeping your file as
  `(kept — user-modified)` otherwise. Framework, seed and agent files
  are now replaced at their own path: a symbolic link stays a link and
  its target is refreshed, while another path hard-linked to the file
  keeps its bytes.
- `spex publish <org>/<pkg>` no longer uploads another package when the
  folder's `meta.yaml` is changed to name it while the registry answers
  the publishing-rights check: the release it uploads is checked again
  as captured, and one naming another package is refused naming both,
  with nothing uploaded.
- `spex publish`, after its own check of the package's folder, captures
  the release by reading each file once and checking the bytes of that
  reading; it then reads each file again and refuses the publication
  where one differs, and only then packs and uploads the bytes of the
  first reading. Before, a
  `meta.yaml`, skill or spec file could be checked from one reading and
  uploaded from another, so a change made and undone while the release
  was read could leave the checked bytes apart from those uploaded.
  Reading a release folder anywhere now checks the bytes it lists.
- A publication that supplies its own org and license, as the app's
  publishing does, changes only those values in the captured
  `meta.yaml`: their text is replaced, or added as a line before the
  manifest's first field, in its indent and the file's own line ending,
  and every other byte goes up as read. Before, the whole
  manifest was written anew, turning CRLF into LF and dropping its
  layout, and a manifest whose `name` was an alias of its `org` went up
  as another package. Where a supplied value differs from the manifest's,
  a manifest whose org or license is an anchor, an alias, a tagged or
  multi-line value is now refused with a message naming the field, as is
  a flow mapping lacking one, or one whose first field does not start
  its line; a value already equal is left as written. The packed archive is
  also compared with the captured files before anything is uploaded.
- An install, and `removeExports()` in `@sublang/spex/environment`, no
  longer write over or remove a skill folder you put in
  `.claude/skills/` or `.agents/skills/` where Spex had placed a skill of
  that name, or put there while an install was placing that skill.
  **Breaking** for a library consumer reading the stored form: each
  folder Spex places now holds a `.spex-placed` file, by which an
  install tells its own folders from yours, and each agent folder's
  `.spex-exports.json` is written with `format: 2`. See
  [upgrading](docs/upgrading.md#from-7x).
- Dependency resolution no longer stops after 20,000 trials. Spex
  finds a compatible set or shows which packages require conflicting
  versions. If a missing or private dependency forces an older choice,
  Spex names the release it skipped.
- Install checks the dependencies and versions in a lock before
  replacing packages. Add refuses sources inside `.spex/` and restores
  requests and the lock if a file blocks placement.
- Update shows Git commit moves and skills placed or removed. Update
  and list explain when a saved range keeps a newer release out.
  For an edited spec, Spex explains how to save your changes and take
  the waiting version.
- Export asks you to choose between differing source copies and keeps
  placement markers out of the release. Export and publication check
  translated structure, item IDs, same-file citation targets and skill
  metadata before shipping. Ordinary release reads and offline migration
  remain compatible with existing format 3 packages.
- During a [format 3 upgrade](docs/upgrading.md#spec-package-format-3),
  search and sign-in commands work before you convert the project.
  Migration warns when rewriting the manifest will drop comments.
- Login and whoami distinguish invalid HTTP replies from connection
  failures while transient server failures still offer a retry. If the
  service doesn't confirm revocation, logout removes the local sign-in
  and gives you a link to sign out the device. Space logout succeeds
  locally when no credential pair remains to revoke.

## [7.0.0] - 2026-12-06

Upgrading from 6.x: use Node.js 22.15 or newer, and expect each folder's
packages to be reinstalled once as copies at its next `install`, `add`,
`update` or `remove`. Library consumers lose the group, member and
team-server operations of `@sublang/spex/git-host` and the `executable`
argument of the `@sublang/spex/environment` store.

### Added

- `spex verify` checks every guard under `guards/`, or the guards you
  name, and exits `0` only when each one passes. A guard protects one
  critical behavior on every change. It is a test item that
  `spex verify` carries out, together with the files under
  `guards/<its ID>/` that say how: the item cites one rule and lists
  permitted and forbidden cases in plain words, and the files hold each
  case's steps, translations of the guard's items into TLA+, each with
  a proof file an agent writes, a kept fault and a binding to the code.
  - Without your code, TLC, the model checker of the TLA+ tools, checks
    that every translation allows each permitted case and forbids each
    forbidden case, that the translations agree, and that the model
    never gives an effect the rule forbids, in every state the model
    reaches at the declared values. A guard needs two translations or
    more to pass; with one it is still checked and tested in full.
  - The TLA+ proof system then proves, for any values, that each model
    keeps the rule and that the translations agree. Spex writes what is
    to be proved and accepts the proofs only where its own reading,
    TLC's parser and the proof system agree.
  - Your code is then tested on a copy: every step of the model is
    caused once, the code must give the model's effect, and the same
    test must catch the kept fault.
  - Where a JavaScript module cannot drive the code, a binding names
    `probes` instead, small files of your tests in any language that
    write one JSON line for each event the code completes into the
    folder `SPEX_RECORDS` names, and `tests`, the command that runs your
    tests with them on. TLC walks every recorded sequence through the
    model, and the report counts the records, those matched and those
    not judged, and how many of the model's steps they reached.
  - A passing guard reads `Model proved, code tested`, with the things
    the result assumes. A run calls no language model and draws nothing
    at random.
  - It needs Java 11 or later. It pins TLC 2.19 and downloads it on
    first use, or uses the copy `SPEX_TLC_JAR` names. The proof system
    is not downloaded: set `SPEX_TLAPM` to a `tlapm` executable, without
    which the proofs are not accepted and a guard's result is
    `Inconclusive`.
  - `spex verify --keep <folder>` leaves every file it gave TLC and the
    proof system, with the command lines, so each step can be run again
    without Spex.
- `spex approve <guard>` prints the guard item's statement, the rule,
  then each case with its steps, the name of every other file and item
  it records, and what changed since the last approval. It then writes
  `guards/<guard>/approval.json` for you to commit, or leaves the file
  as it is where nothing changed. `spex verify` passes no guard whose
  items or files changed since that record.
- CLI and library consumers can preload the test-process exit guard with
  `--import=@sublang/spex/testing/exit-guard`.

### Changed

- **Breaking:** `@sublang/spex` declares Node.js 22.15 or newer, the
  release `spex verify` needs, where it declared Node.js 22.
- `spex add`, `install`, `update` and `remove` copy a package's files
  out of the store under the Spex home into `.spex/packages/` instead of
  hard-linking them, as npm does. The store stays a cache of verified files, checked again each time one is copied
  out; installed files are ordinary writable files that share nothing
  with the store or another folder. A folder an earlier release
  installed into is reinstalled as copies at its next `install`, `add`,
  `update` or `remove`, downloading nothing the store already holds.
- The scaffold's `meta.md` keeps each decision record to the decisions
  in force. A change rewrites or removes the text it replaces, a record
  left with little in force merges into its successor and is deleted
  with its citations repointed, a record's Status holds at most three
  lines, and its `map.md` summary one (meta-35, meta-36, meta-37). Git
  history keeps the earlier text. `spex scaffold --update` brings the
  new rules into an existing project.

### Removed

- **Breaking:** the `@sublang/spex/environment` store keeps one copy of
  a file by its digest: `storeKey` is gone, and `ContentStore`'s `has`,
  `put` and `pathOf` take a digest without the `executable` argument.
  Its new `copy` writes a stored file into an installed tree with the
  mode asked for.
- **Breaking:** the `@sublang/spex/git-host` library drops group and
  member operations, team-server discovery, tickets and seat sign-in.
  Personal Space sign-in and registry commands remain available.

### Fixed

- `spex scaffold --lang zh` writes Chinese specs without translation-source
  hash comments. `spex scaffold --update` refreshes previously generated
  framework files and pristine seeds, preserving customized seeds.
- On Windows under Node 24, `spex add`, `install`, `update` and `remove` no
  longer empty a folder a removed tree links to, such as the engine the app
  links into an installed playbook, and a Git source fetched twice at once
  by one process keeps one mirror; Node 24 removes neither read-only files
  nor junctions the way Node 22 did.
- `spex add`, `install`, `update` and `remove` work on Windows in a project
  folder that grants other accounts access, such as a folder on a second
  drive. `spex.yaml`, `spex.lock` and `.spex/placed.json` are ordinary
  files of the folder: a new one is written `0644` and an existing one
  keeps its mode, where they were written `0600` before.

## [6.0.0] - 2026-11-03

### Added

- `spex publish --registry <url>` chooses the destination for one dry run
  or upload. The override uses that registry's own account and leaves
  the project registry setting as it was.

### Changed

- Projects without a `registry` field in `spex.yaml` now use
  `https://spex.sublang.ai` for package resolution, search, publishing and
  default registry sign-in. To keep using another registry, set its origin
  in `registry`. Existing locks keep their recorded package sources.
- Package operations use registry-purpose credentials. For a private source
  or publishing, sign in with `spex login --registry <url>`.
- `spex whoami` now reports only the project registry account. To inspect
  a Space account, use `spex whoami --space <url>`.

### Fixed

- Publishing uploads the captured package files that passed validation. It
  refuses if a source file changes while capturing the release.
- Export hints name the default publishing registry, and publish sign-in
  guidance names the registry selected for the invocation.

## [5.0.0] - 2026-11-02

### Added

- The standalone command line is the package manager, with no running app
  or IDE project registration. Commands use the nearest `spex.yaml`, else
  the Git work tree's root, else the current folder. Commit `spex.yaml`
  and `spex.lock` with code; installed files, generated skills and the
  install record live under the ignored `.spex/`. The IDE reads the same
  files. Skills export to `.claude/skills/` and `.agents/skills/`.
  - `spex add <org>/<pkg>[@<requirement>]` or `--path <folder>` records
    a request and installs; without a requirement it uses a caret at the
    newest eligible release;
  - `spex remove` (`rm`) drops a request and installs what remains;
  - `spex install` (`i`) installs the lock, resolving if missing or stale;
  - `spex update` resolves again and installs;
  - `spex list` (`ls`) shows registry, requests, lock and placements;
    `spex search <query>` searches the selected registry.
- `spex export <org>/<pkg>` builds `spex-packages/<org>/<pkg>/` by
  copying `--spec` and `--skill` files, which stay where they are, and
  adds nothing to `spex.yaml`. A first export writes `meta.yaml` with
  `provides` listing the kinds given; run again, it keeps `meta.yaml`
  and refreshes the spec from `specs/` and each skill from the agent
  folders. The spec's citations are rewritten for the package: another
  package's spec by its address, a spec of no package dropped and a
  decision record's link reduced to its text, each with a warning.
- `meta.yaml` takes `provides`, the kinds a package offers a project —
  `[spec]`, `[skill]`, `[playbook, skill]` — every kind it holds where
  absent; an empty list is refused.
- An install places a provided spec in the project's
  `specs/packages/<pkg>.md`, opening with a marker line naming its
  package and version, for you to commit with the code. Its citations
  of other packages' placed specs become relative links; the rest are
  dropped, their words kept, until that package is added. An unedited
  copy follows its package and leaves with it; an edited one is left as
  yours, the newer version waiting; a file of yours by that name keeps
  it out. `spex lint` accepts a placed spec without a `specs/map.md` row.
- `spex list` says beneath each package where its spec stands in
  `specs/` — placed, edited and left as yours, kept out by a file of
  yours, or waiting for `spex scaffold` — and each package its links
  wait for, with `spex add <org>/<pkg>`; `spex add`, `spex install` and
  `spex update` say the same of what they placed.
- `spex --help` groups the commands as a project's Packages tab does,
  each with one line saying what it is for. `spex <command> --help`,
  `-h` or `spex help <command>` prints a command's lines and every
  option it takes; `spex --version` (`-V`) prints the installed version.
- New manifests explicitly select the public package registry with
  `registry: https://spex.sublang.ai`. Optional `space` selects records
  and Git-source brokerage independently. Existing manifests without
  `registry` retain their prior package source until explicitly migrated.
- `login`, `logout` and `whoami` accept mutually exclusive `--registry`
  and `--space` origins, defaulting to the environment's package registry.
  Registry sign-in creates no Space entry or repository consent. Credentials
  are owner-readable and never printed; logout and refresh affect only the
  selected purpose, including at the same origin.
- Every package command exits `0` on success, `1` on refusal or failure with
  its cause on standard error, and `130` on interrupt.
- The shared library ships as `@sublang/spex/environment`, `files`,
  `instance`, `git-host`, `home-file` and `words`, with the stand-in as
  `@sublang/spex/testing`. The Spex app runs the same library.

### Changed

- Registry selection, publication and private reads are independent of
  Space membership. A machine or server seat needs its own registry grant
  for private packages. Locked source origins, versions and checksums stay
  authoritative; installs do not search every signed-in Space.
- `spex publish [<org>/<pkg>] [--dry-run]` publishes the named package's
  folder to the environment's registry with that registry's grant.
  A signed-in dry run and every publication check that account's current
  publishing rights before uploading. An unsigned dry run validates local
  files and says the rights are unchecked. Export and refusals link the
  selected registry's `Your orgs` page with `scope=registry`; a Space group
  grants no publishing namespace.
- `spex install` uses the app's built-in package, `sublang/playbooks`, from
  the same home's copy or a registry; where neither serves it, that package
  is left to the app while the rest install. It can be removed like any
  other package.
- A developed package lives at `spex-packages/<org>/<pkg>/`, where the old
  `spex package init` wrote `spex-packages/<name>/`.
- Only what a package provides is placed. A support artifact — one a
  sibling names in `from`, or one a sibling of another kind names in
  `requires` — is installed but placed nowhere, so a playbook's support
  skill no longer reaches the agent folders. A project's provided spec
  is placed in `specs/`; a spec in the global environment is placed as a
  skill when its folder holds no `specs/`.
- Every printed line speaks the Packages tab's words. `spex list` heads
  with `Folder` and `Registry`, then lists what is Added, Installed and
  placed under Skills for agents, last with what to do where `spex.lock`
  is stale or a package is not installed; `add`, `remove`, `install` and
  `update` say Added, Updated, Removed and Installed, `install` says
  Already installed for a package in place, and `update` says Up to date
  where nothing moved. `publish` says `Publishing <org>/<pkg>@<version>
  to <registry>`. The built-in playbooks read `built in`.
- A registry is named by the display name its descriptor gives, kept in
  the home's `cache/registries/`, else by its host, and never by a Space
  at the same address. `whoami` lists the registry and every Space in
  one grammar; `login` and `logout` print one line each.
- Every refusal is one phrase ending in what to do: an unknown command
  or option with the command's usage, a package not at the registry or
  private — at `install` and `update` too, never a conflict of versions —
  an expired sign-in, a registry that cannot be reached or is down, an
  org not yours, a folder package's folder missing or holding no
  package, and a `spex.lock` from a newer Spex or one that cannot be
  read, which `spex update` writes again. `spex add --path` checks the
  folder holds the package before writing `spex.yaml`.
- The stand-in registry of `@sublang/spex/testing` describes itself at
  `/api/v1/registry` and names a scripted account at `/api/v1/whoami`.
- **Breaking:** the package declares an `exports` map for the library,
  scaffold paths and `package.json`; arbitrary deep imports such as
  `@sublang/spex/dist/cli.js` no longer resolve.

### Removed

- **Breaking:** attached `auth`, `project` and `package` command groups,
  `--server`, `SPEX_SERVER_URL`, `--project` and `--timeout`; the CLI no
  longer connects to a running app, and exit code `2` is gone.
- **Breaking:** `spex package init` and its `--move`, replaced by
  `spex export`, which copies files without adding a package request.

### Fixed

- Folder releases leave out slc's generated verification tests and the
  compile-time FSM bundle, alongside its build history and verifier
  support. Publishing and new Git resolutions keep the source, runtime
  module, rebuild inputs and editable intermediates; existing locks and
  registry archives retain their files.
- Spex writes LF, and an install pins `spex.yaml`, `spex.lock` and
  `specs/packages/*.md` to LF in the project's `.gitattributes`, so a
  checkout whose Git converts line endings — Git for Windows by default —
  installs from the committed files to no diff.
- A Git source's files are read as the repository holds them, whatever
  this computer's Git line-ending settings, so a `spex.lock` resolved
  on Windows installs on macOS and Linux, and the reverse.

## [4.2.0] - 2026-10-29

### Added

- `spex package init <org>/<name>` makes `spex-packages/<name>/` from
  `--skill` folders and/or a `--spec` file, with a format 2 manifest, a
  README and the project's LICENSE, and prints the next steps in the app
  and the CLI. It needs no server; `--move` moves the skill folders
  instead of copying them, and every refusal writes nothing.
- Attached commands find the running Spex app — desktop or server shell —
  through the `local/endpoint.json` file it keeps in `SPEX_HOME` or
  `~/.spex`. `--server` and `SPEX_SERVER_URL` still win; without either
  and without a running app, the command says the app must be running.

## [4.1.0] - 2026-10-27

### Added

- Attach to a running compatible local Spex server for project
  registration, Space sign-in/status and package search, add, remove,
  install, resolve, status and publish. Use `--server` or `SPEX_SERVER_URL`;
  scaffold and lint continue to work without a server.
- Package commands wait for their own result, with actual destination
  and receipt for publication. Connection loss and observation timeout
  report an unknown outcome without automatic replay.

## [4.0.1] - 2026-10-21

### Fixed

- English and Chinese licensing seeds now specify verification of
  project-owned SPDX headers: native comment syntax and placement,
  the project's license and copyright holder, first-inclusion year,
  and no unresolved placeholders. Updated template history lets
  `--update` refresh recognized pristine seeds while preserving
  user-modified files.

## [4.0.0] - 2026-10-02

### Changed

- **The CLI requires Node.js 22 or later.** Node 20 reached end of life
  in April 2026, and every Spex package now declares the same floor
  (DR-079). Raising the supported runtime makes this a major release.

### Fixed

- Chinese scaffolds now translate the complete bundled spec tree, including
  the authoring rules, structure decision, Git and licensing contracts, and
  starter intent. Source pins and drift checks preserve canonical meanings,
  identifiers, and links as the English templates change.
- The managed agent-instruction section told coding agents to run
  `spex lint`, which fails wherever no `spex` command is on PATH — a
  project created from the Spex app, for one. It now names
  `npx @sublang/spex lint`, with `spex lint` as the alternative where
  the CLI is installed; an existing project picks the sentence up on
  `spex scaffold --update`.
- `spex scaffold` pinned no copyright holder for the project: every
  seeded file carried SubLang's upstream SPDX line and nothing named
  the project's own, so an agent adding a file copied the template's.
  The licensing seed now carries `licensing-9` with the project's
  header format, resolved at scaffold time — `git config user.name`
  and email as the holder, the current year, and `Apache-2.0` when the
  root `LICENSE` is the bundled text. A value the scaffold cannot
  resolve stays a `<holder>` or `<license>` placeholder, reported on
  stderr, and IR-000 now asks for it to be replaced rather than for
  `licensing-9` to be written. Template files keep their upstream
  lines (scaffold-58).

## [3.0.0] - 2026-08-13

### Changed

- **Intent records are now disposable, non-addressable planning
  artifacts.** No other spec may cite or name an IR, and `specs/map.md`
  indexes decisions and packages only. `spex lint` enforces this across
  maps and intent records while allowing a record to identify itself.
  Existing trees must run `spex scaffold --update`, remove intent-map
  rows and cross-IR references, then reconcile until `spex lint` passes.

- Decision-record `References` sections are required only when the DR
  cites an external source. English and Chinese scaffolds carry the
  clarified law.

### Fixed

- `spex lint` now warns when a decision file, as well as a package file,
  is missing from `specs/map.md`.

## [2.1.1] - 2026-08-05

### Fixed

- Interactive agent selection no longer fails with `EAGAIN` in a real
  terminal. The fresh-scaffold selector and the `--update`
  confirmation both waited on a raw file-descriptor read that any
  touch of Node's stdin stream — or a spawning parent — could switch
  to non-blocking; the reader now probes the terminal at the
  descriptor level and tolerates a non-blocking descriptor.

- Removing the managed specs section now keeps a CRLF file's line
  endings when the content surviving above the section is a single
  line, completing the 2.1.0 line-ending fix in the other direction.

## [2.1.0] - 2026-08-04

### Fixed

- Removing the managed specs section no longer rewrites the rest of a
  file's line endings. The seam now follows the surviving content
  rather than the whole file, so a section carrying CRLF cannot push
  CRLF into an otherwise LF file.

### Added

- `spex scaffold --update --lang <code>` switches a tree's authoring
  language, rewriting the bundled specs in the target language in
  either direction and printing an agent prompt for translating the
  project's own specs. A code matching the tree's current language is
  an ordinary update.

- Scaffold and update runs now manage agent instructions for Claude
  Code, Codex, Gemini CLI, Kimi Code, and OpenCode through `CLAUDE.md`,
  `AGENTS.md`, and `GEMINI.md`. Interactive runs confirm or choose the
  selection; `--agents=<names>` selects it non-interactively; switching
  agents removes only Spex's managed section from deselected targets.

### Changed

- `spex scaffold --update` no longer assumes English when a tree's
  authoring language cannot be determined. A `specs/meta.md` that
  declares no language and matches no bundled version now stops the
  update before any write, naming the marker line to restore; a missing
  `specs/meta.md` proceeds as English with a warning. Previously both
  cases silently replaced a localized tree's framework files with
  English ones.

- Legacy-generation updates now print one bundled, agent-neutral
  migration prompt instead of directing users to a separately installed
  skill and guide. `spex lint` remains the mechanical migration gate.

## [2.0.0] - 2026-08-02

### Changed

- **The scaffolded spec law now uses one behavior-level binding model.**
  Fixed, polymorphic, and composed package relationships cite peer
  External Behavior inline; every package requires Verification of its
  own behavior; record citations use plain ID links; and attachments
  follow a statement-ending colon. Existing 1.x trees must run
  `spex scaffold --update` and reconcile their packages with the new law.
- **`spex lint` enforces the 2.0 law.** It rejects missing Verification
  sections, peer behavior citations from Verification, malformed record
  citations, and basename collisions involving any item-bearing file.
- Agent and update guidance now points to the normative meta rules,
  permits implementation-led exploration, resolves conflicts in the
  specs before coding against them, and requires specs and code to agree
  before an intent completes.
- Chinese scaffolds are source-pinned and streamlined while retaining
  Chinese GEARS syntax and a localized `map.md`.

### Fixed

- Managed `CLAUDE.md` and `AGENTS.md` refreshes now parse Markdown H2
  boundaries, so heading-like lines inside fenced code blocks cannot
  replace or truncate the managed Specs section.

## [1.0.0] - 2026-07-31

Version 0.4.0 was prepared but never published; its changes are folded
into this release. npm users upgrade straight from 0.3.0.

### Added

- **The 1.0 spec generation.** `spex scaffold` seeds the spec law this
  release stabilizes: a packages-only `specs/` tree (`decisions/`,
  `intents/`, `packages/`, `map.md`, `meta.md`) where every spec
  package is one file with `Intent`, `External Behavior`,
  `Internal Behavior`, and `Verification` sections; behavior that
  emerges from several packages working together is itself a package
  citing the peers' External Behavior — there is no compositions
  directory. Item IDs are the lowercase file basename
  (`github-login-3`), citations are enclosed inline links
  (`[[github-login-3](github-login.md#github-login-3)]`) written at
  the phrase that relies on the cited behavior, and each item is one
  GEARS statement elaborated only by attachments. Starter packages
  (`git.md`, `licensing.md`) and a sample intent record seed the tree.
- **`spex lint`, rewritten for that law.** It validates the layout,
  package sections and their order, basename item IDs unique across
  the tree, enclosed citations whose files and anchors exist,
  Verification items citing the behaviors they check, record
  sections, reference markers, and the `map.md` index.
  Relationship-metadata lines like `Verifies:` are errors; directories
  of previous generations are errors pointing at the migration skill.
  Errors exit non-zero.
- **Agent-driven migration for 0.x trees.** The bundled
  `spec-structure-migration` skill (with a meta-ID mapping and a
  mechanical conformance checker) plus the `docs/spec-migration.md`
  walkthrough migrate a tree from any 0.x generation; `spex lint` is
  the mechanical gate the migrated tree must pass.
- **Intent records.** `specs/intents/` replaces `specs/iterations/`:
  an IR carries `Status`, `Intent`, `Deliverables`, `Tasks`, and
  `Verification`, plans an intent's implementation, and is cited only
  by `map.md`; commits realizing a recorded intent reference its bare
  `IR-<N>` id.
- **Root `LICENSE` seeding.** `spex scaffold` writes the verbatim
  Apache-2.0 text at the target root when no `LICENSE` exists there;
  an existing file is never touched.

### Changed

- **`spex scaffold --update` refreshes; it no longer restructures.**
  It refreshes the spex-owned framework files (`specs/meta.md` and the
  spec-format decision record) unconditionally — warning when it
  replaces locally modified content — refreshes pristine seed files,
  and updates the managed section of an existing
  `CLAUDE.md`/`AGENTS.md`. On a tree carrying a legacy generation it
  leaves every legacy file untouched and prints migration guidance
  naming the skill and the guide. Plain `spex scaffold` refuses a tree
  with a legacy directory so two generations never entangle.
- The bundled `zh` overlays (`meta.md`, `map.md`) carry the 1.0 law;
  files without a localized template still fall back to English.
- The CLI parses Markdown with unified/remark-parse/remark-gfm and
  github-slugger; it is no longer dependency-free.
- The release workflow requires the CI workflow to conclude
  successfully for the tagged commit before publishing to npm or
  creating the GitHub release.

### Removed

- **The scripted structural migrations.** The 0.x mechanical
  restructures — merging `specs/user`/`dev`/`test` into packages,
  flattening `specs/items/`, moving `specs/interactions/` — are
  retired; generation migration is judgment work done by an agent
  following the bundled skill.
- **The compositions directory.** The interim composed model
  (`specs/compositions/` with binding and scenario items) never
  shipped to npm and does not exist in the 1.0 law; composition is a
  package pattern.

### Fixed

- Duplicate record numbers are caught instead of colliding silently:
  `spex lint` errors on a repeated number per record kind, and
  `spex scaffold --update` keeps an id-colliding legacy record in
  place, reporting the conflict instead of migrating into it.

## [0.3.0] - 2026-06-25

### Added

- `spex scaffold --lang <code>` scaffolds specs in a non-English
  language via per-language template overlays (DR-001). Chinese
  (`zh`) is bundled; any file without a localized overlay falls back
  to the English template, so the tree is always complete. The
  authoring language is recorded in `specs/meta.md` (META-27) and
  reused automatically by `--update`. Unsupported codes are rejected,
  and `--lang` is rejected on `--update` and on a tree whose declared
  language differs.

### Changed

- `spex scaffold --update` now warns when it replaces a framework
  file (`specs/meta.md`, the spec-format decision record) that
  contained local modifications, naming each affected file and
  pointing to `git diff -- specs` to recover and reapply the changes.
  Framework files that merely match an older bundled version are still
  refreshed silently.
- Tighten the `LIC-5` note in the scaffold's `dev/licensing.md`
  template: each preserved upstream SPDX line satisfies its
  respective `LIC-1`/`LIC-2` requirement, and any missing required
  line is supplied from upstream, not the project license.

## [0.2.3] - 2026-05-10

### Added

- New `LIC-5` item in the scaffold's `specs/dev/licensing.md`
  template: when a file's first comment block already carries
  upstream SPDX headers (e.g., a scaffold template copied from
  another project), those lines are preserved unmodified, even
  when the project root is licensed differently. `LIC-1`/`LIC-2`
  are satisfied by the preserved upstream headers.

### Changed

- Trim the bundled `iterations/000-spdx-headers.md` IR: cite
  `dev/licensing.md` as the normative source instead of duplicating
  its scope/exclusions, and reframe the format-documentation task
  as adding a `## Format` section to `dev/licensing.md` with the
  project's actual license and copyright.

## [0.2.2] - 2026-05-09

### Changed

- `spex scaffold --update` no longer prints post-prompt path
  summary sections. Per-file indicators are now the single
  file-level action log.
- `spex scaffold --update` now reports absent seed files as
  `(created)` and combines same-run legacy migration plus seed
  refresh status into one indicator line.

## [0.2.1] - 2026-05-08

### Changed

- `spex scaffold --update` now writes absent seed files
  (`map.md`, `dev/git.md`, `dev/licensing.md`, `test/licensing.md`,
  the sample iteration, `user/.gitkeep`) from the bundled template
  and reports the path with `(updated)`. The previous
  `(kept — missing)` indicator is removed. Remove a seed after
  `--update` if you do not want it.

### Fixed

- `spex scaffold --update` no longer fails with
  "framework files tracked in HEAD" when upgrading a repository
  whose `specs/` tree predates the current framework set. Missing
  framework files are now written from the bundled template,
  including any missing parent directories.

## [0.2.0] - 2026-05-08

### Added

- `spex scaffold --update` mode to refresh framework templates and
  pristine seeds in place, with state-matrix coverage and indicator
  output (SCAF-11, SCAF-12)
- Automatic migration of legacy `specs/items/{user,dev,test}/`
  layouts to the flat `specs/{user,dev,test}/` layout on `--update`
- Bundled file-history manifest (SCAF-21) used to distinguish
  customized seeds from pristine ones during `--update`
- Copy-paste-ready LLM merge prompt printed by `--update`,
  fenced for unambiguous selection
- Spec rules META-21 (test scope), META-23/24/25 (DR/IR drafting
  style), and META-26 (observable-outcome behaviors)

### Changed

- Project specs flattened from `specs/items/{user,dev,test}/` to
  `specs/{user,dev,test}/`; DR-000 and meta.md restructured to match,
  with citation block renumbered (META-15..META-19 → META-16..META-20)
- `--update` reports `unchanged` for refreshes whose post-run
  content equals the pre-run content, instead of `(updated)`
- Customized seed files are kept on `--update` and reported as
  `(kept — user-modified)`
- Trailing hints around the merge prompt reframed as suggestions
  rather than commands

### Fixed

- Canonical hashing for the file-history manifest normalizes
  CRLF/CR line endings so cross-platform refreshes match
- `.gitkeep` normalized to 0 bytes for stable hashing
- File-history manifest scoped to published states only

## [0.1.1] - 2026-04-05

### Changed

- Package description and npm keywords for better discoverability
- README rewritten with workflow overview, usage example, and contributing section
- RELEASE spec expanded with README requirement (RELEASE-14)

## [0.1.0] - 2026-04-05

### Added

- `spex scaffold [<path>]` subcommand to create specs directory structure
- Target resolution: explicit path, git repo root, or cwd fallback
- Recursive template copying from bundled `scaffold/specs/`
- Agent spec instructions in `CLAUDE.md` and `AGENTS.md` with section replacement
- Idempotent reruns with `(already exists)` / `(skipped)` indicators
- CRLF support in agent file section detection
- CI workflow for ubuntu, macos, windows with Node 20 and 22
- Integration tests exercising the CLI binary end-to-end
- RELEASE spec package with package hygiene and pre-release checks

[Unreleased]: https://github.com/sublang-ai/spex/compare/cli-v10.0.0...HEAD
[10.0.0]: https://github.com/sublang-ai/spex/compare/cli-v9.0.0...cli-v10.0.0
[9.0.0]: https://github.com/sublang-ai/spex/compare/cli-v8.0.0...cli-v9.0.0
[8.0.0]: https://github.com/sublang-ai/spex/compare/cli-v7.0.0...cli-v8.0.0
[7.0.0]: https://github.com/sublang-ai/spex/compare/cli-v6.0.0...cli-v7.0.0
[6.0.0]: https://github.com/sublang-ai/spex/compare/cli-v5.0.0...cli-v6.0.0
[5.0.0]: https://github.com/sublang-ai/spex/compare/cli-v4.2.0...cli-v5.0.0
[4.2.0]: https://github.com/sublang-ai/spex/compare/cli-v4.1.0...cli-v4.2.0
[4.1.0]: https://github.com/sublang-ai/spex/compare/cli-v4.0.1...cli-v4.1.0
[4.0.1]: https://github.com/sublang-ai/spex/compare/cli-v4.0.0...cli-v4.0.1
[4.0.0]: https://github.com/sublang-ai/spex/compare/v3.0.0...cli-v4.0.0
[3.0.0]: https://github.com/sublang-ai/spex/compare/v2.1.1...v3.0.0
[2.1.1]: https://github.com/sublang-ai/spex/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/sublang-ai/spex/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/sublang-ai/spex/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/sublang-ai/spex/compare/v0.3.0...v1.0.0
[0.3.0]: https://github.com/sublang-ai/spex/compare/v0.2.3...v0.3.0
[0.2.3]: https://github.com/sublang-ai/spex/compare/v0.2.2...v0.2.3
[0.2.2]: https://github.com/sublang-ai/spex/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/sublang-ai/spex/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/sublang-ai/spex/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/sublang-ai/spex/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/sublang-ai/spex/releases/tag/v0.1.0
