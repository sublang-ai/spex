<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guards: protect critical behavior on every change

A *guard* protects one rule your software must never break.
This guide shows what a guard is made of, what `spex verify` does with it, what you approve, and how to run it in CI.
The behavior is specified in [guards](../specs/packages/guards.md).
The `guard` skill's [SKILL.md](../skills/guard/SKILL.md) drafts a guard with you.
The [`guard-candidates` skill](../skills/guard-candidates/SKILL.md) recommends rules from your specs, code, tests and history, even if you have no specs yet.
The [`guard-history` skill](../skills/guard-history/SKILL.md) shows which past defects a guard would have stopped, by running it on the commits that had them.
Both can share a defect ledger file, as in this repository's [ledger](guard-candidates/defects.md).
For the shortest path from finding a rule to CI, start with [Guard your first rule](guard-quickstart.md).

Every example below is one small project: a lock that one user holds while others wait.
Every command was run, and every report is what it printed.

## What a guard is

A guard is a test item in your specs that `spex verify` carries out, with the files under `guards/` that say how.
No AI judges a guard.
TLA+ tools that people already trust do the judging:

- TLC, the model checker, checks a model of your code against the rule, at a few values the guard declares;
- your code is then tested against the model, through a JavaScript module that drives it, through probes that record what it does while your own tests run, or through both;
- last, the TLA+ proof system proves the rule on that model for any values.

Agents write the model, the proofs and the tests.
An agent can also bring a guard in step when the code changes ([below](#bringing-a-guard-in-step)).
But no agent and no language model takes part in a check, and nothing is drawn at random.
Where no agent runs and no tool reaches a time limit, the same items, guard files, code, tool versions and check record give the same report if your code produces the same records and your tests end the same way.
A guard needs no app and no account.

### The rule and its cases

The rule is a behavior item.
The guard item cites it and lists *cases* in plain words, each marked permitted or forbidden.
A permitted case is something the code is to do and the rule allows, whether or not today's code does it.
A forbidden case is something the code must never do.

```markdown
### lock-3

While a user holds the lock, when another user takes it, the lock shall stay with its holder, refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.

### lock-4

When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.

## Verification

### lock-9

When `spex verify` checks the lock, it shall find that a held lock stays with its holder [[lock-3](#lock-3)], reading the rule by these cases:

- permitted — a second taker waits: ann takes the free lock and gets it, and bob takes it;
  the lock is refused, stays with ann, and bob waits;
- forbidden — a second taker gets the lock: the same two takes, ending with the lock granted;
- permitted — the first waiting user is next: ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits.
```

The guard is named by the ID of its guard item, here `lock-9`.
The code it guards is this:

```js
export function take(lock, who) {
  if (lock.holder === null) {
    lock.holder = who;
    return true;
  }
  if (!lock.waiting.includes(who)) lock.waiting.push(who);
  return false;
}
```

Each case is a list item with no indent, `- permitted — <label>: <the
case in plain words>` or `- forbidden — …`, the dash an em dash with one
space either side; one `;` or `.` at its end is dropped. In specs written
in Chinese, `允许` and `禁止` may stand for `permitted` and `forbidden`,
with `：` after the label and `；` or `。` at the end, as in
`- 禁止 — 后到者占用路径：…。`; reports still print the kinds as
permitted and forbidden. A list item that starts with one of these words
and is not written so is an error, so no case you meant goes unchecked.

## Where a guard's files live

The items live in `specs/`.
The other files live beside the code, and all are committed.

| Kept | Where |
| --- | --- |
| The rule, a behavior item, and the guard item with its cases | `specs/packages/<pkg>.md` |
| The guard file: its binding, its time limit, and each case again as *steps*, each an event with its params and an effect | `guards/<guard>/guard.yaml` |
| The translations: each writes the rule and the model in TLA+, two or more drafted by separate agents | `guards/<guard>/translations/<name>.tla` |
| Each translation's proofs, which an agent writes | `guards/<guard>/proofs/<name>_proofs.tla` |
| The kept faults: each a patch that plants a defect in the code, which the guard must catch | `guards/<guard>/faults/<name>.patch` |
| The approval record | `guards/<guard>/approval.json` |
| The check record: what the tools last established of the guard, which `spex verify` writes ([below](#the-check-record)) | `guards/<guard>/checked.json` |
| A binding: its declaration, and its module or the probes in your tests | `guards/bindings/<name>/`, each probe there or among the files the binding copies |
| The binding's review note: who performs each event, and what the test observes | `guards/bindings/<name>/review.md` |

Every folder directly under `guards/` other than `bindings` is a guard.

### The model follows the code

A guard's *model* says what the code does, as far as the rule depends on it.
Its events are the steps the code takes that the rule depends on.
Here there are three: `take`, `leave`, and `reset`, which starts a fresh lock.
The drafters of a translation read the items, the binding's declaration and the code it names.
Each translation then holds two readings in one file: of the rule's item, and of the code.

### The binding's declaration

The declaration, `binding.yaml`, says what the binding can cause and observe, and which files a run copies:

```yaml
format: 1
values:
  user:
    declared: [ann, bob, cy]
    order: text
events:
  take:
    params: { who: user }
    effect: { granted: bool, holder: user?, waiting: set of user }
  leave:
    params: { who: user }
    effect: { holder: user?, queue: 0..2 }
  reset: {}
files:
  - src
code:
  - src/lock.mjs
```

- `values` are the few values TLC searches with.
- `files` are what a run copies to test.
- `code` names, among them, *the code the rule depends on*: the files that hold the steps the model follows.
  Leave it out and every copied file counts, but a probe.
  A kept fault may change only these files.
  A change to them is what calls for bringing the guard in step.

A binding may also name `commands` that build the copy, and `probes` with the `tests` command that runs your tests with them on ([Probes](#probes)).

A binding may name `sinks` too: the texts by which your code reaches the effect the rule guards, such as the call that performs it.
Spex then searches every file the run copies for each sink, byte for byte, comments and strings included.
A file of `code`, a probe and a file under `guards/` may hold one, and so may a file under a path of `apart`, such as a test of the sink. Each path of `apart` is written as one of `code` is, and `apart` stands only with `sinks`:

```yaml
sinks:
  - 'lock.holder ='
apart:
  - src/lock.test.mjs
```

Any other copied file that holds a sink leaves the guard one that cannot be checked:

```text
lock-9
  Cannot be checked — binding.yaml: sinks: src/admin.mjs holds 'lock.holder =' outside the code the rule depends on — list it under code, or under apart
```

So code that reaches the guarded effect outside the code the rule depends on cannot slip past the guard.
Settle it by listing the file under `code` where the rule depends on it, which widens what is guarded, or under `apart` where it is a test of the sink, with the reason in the binding's review note.
Dropping a sink narrows the search: the `guard` skill never does it to settle the error.
Code that reaches the effect without a sink's text stays unseen.

### Kept faults

A kept fault is a patch, as `git diff` writes it, that makes the code do what the rule forbids:

```diff
A take of a held lock is granted.

diff --git a/src/lock.mjs b/src/lock.mjs
--- a/src/lock.mjs
+++ b/src/lock.mjs
@@ -10,7 +10,7 @@
     return true;
   }
   if (!lock.waiting.includes(who)) lock.waiting.push(who);
-  return false;
+  return true;
 }
```

For a guard to pass, its kept faults must *reproduce* every forbidden case.
On a fault's copy, one sequence must match the case's events, params and every stated field at every step.
At the last step, every translation judging the sequence must find the observed effect forbidden.
If your code already does what the case says, Spex [names the breach](#results) and credits no fault for that case.
Where two forbidden cases end the same steps in different effects, they need a fault each.

## Commands

The three `spex guard` commands are newer than CLI 9.0.0.
If `spex guard --help` fails, [build the CLI from a source checkout](guard-quickstart.md#use-a-source-checkout).

```sh
spex verify                     # check every guard under guards/
spex verify lock-9              # check the guards you name
spex verify --full              # run every step, taking nothing from the check records
spex verify --revise            # have the agent SPEX_AGENT names bring guards in step
spex verify --output ../kept    # also leave each guard's report as data and every file TLC ran on
spex approve lock-9             # record your approval of the rule and its cases
spex approve --full lock-9      # the same, printing the whole review even where little changed
spex guard bundle lock-9 ../in  # write what the agents drafting the guard's translations read
spex guard bundle --provers lock-9 ../pf  # write what the agents writing its proofs read
spex guard read                 # print every guard's items, cases, files and state as JSON
spex guard tools                # say how a run would find Java, TLC and the proof system
```

With guard names on the command line, Spex checks each guard once, in the order you first name it.

```text
Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]

Guards
  verify [--full | --revise] [--output <folder>] [<guard>…]  Check that each guard's protected behavior still holds

Options
  <guard>…           The guards to check, by name (every guard under guards/ by default)
  --full             Run every step, taking nothing from the check records
  --revise           Have the agent SPEX_AGENT names bring a guard whose code changed in step
  --output <folder>  Leave each guard's report as data, and every file generated for TLC and the proof system with their command lines, in <folder>
  SPEX_REPORT=all    Set in the environment: print every line of the report in a terminal too; short prints the short report everywhere
  -h, --help         Show this help
```

## What `spex verify` needs

`spex verify` needs Node 22.15 or later and Java 11 or later, from `JAVA_HOME` or else the `java` on your path.
No other command needs Java.

It pins one TLC: TLC 2.19, the `tla2tools.jar` of TLA+ tools v1.7.4.
The first run downloads it into the Spex home, `~/.spex` unless `SPEX_HOME` names another, and keeps it only if its SHA-256 is the pinned one.
Set `SPEX_TLC_JAR` to a `tla2tools.jar` to use that file instead, as on a machine that cannot reach the download.
The report then says whether it is the pinned copy.
Without Java or the jar, a guard is reported as `Cannot be checked`, with what to install or set.

A fresh proof check needs the TLA+ proof system, TLAPM.
When Spex reuses the model check and accepted proofs from the check record, the guard can pass without TLAPM.
Spex does not download it: set `SPEX_TLAPM` to a `tlapm` executable.
Spex pins no release of TLAPM.
Its maintainers publish a rolling build, [1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre), for Linux on x86-64 and macOS on Apple silicon.
Its Linux build runs today on Ubuntu 24.04, which GitHub's `ubuntu-latest` runners use; as the build is replaced, it may need a newer Linux.
The TLA+ community's own checks use it, so that is the one to take:

```sh
curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz | tar -xz
export SPEX_TLAPM="$PWD/tlapm/bin/tlapm"
```

On macOS take `tlapm-1.6.0-pre-arm64-darwin.tar.gz`.
A result names the version, and can change when that build is replaced.
If the proof check runs with `SPEX_TLAPM` unset, the report reads `Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable` and the guard does not pass.
Spex still tests your code.
The result is `Inconclusive` unless the code reveals a higher-priority result.

To see what a run would find, without checking a guard, ask Spex:

```console
$ spex guard tools
Java: 21.0.13.1, from JAVA_HOME
TLC: 2.19, the pinned copy, in the Spex home
Proof system: 451dd89, from SPEX_TLAPM
  its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
```

It finds each tool the way `spex verify` does, with the same code, and downloads nothing.
A tool that is not there reads `none` with the cause a run would give, and a TLC not downloaded yet says so:

```text
Java: none — Java was not found: spex verify runs TLC, which needs Java 11 or later — install one, or set JAVA_HOME to one
TLC: 2.19, not downloaded yet — spex verify downloads it where it first needs TLC
Proof system: none — no proof system: set SPEX_TLAPM to a tlapm executable
```

The command exits `0` whatever it finds, since which tool you need depends on what you run.
To try a Java or a `tlapm` before you adopt it, set `JAVA_HOME` or `SPEX_TLAPM` for that one run, as in `SPEX_TLAPM=~/tlapm/bin/tlapm spex guard tools`.

The `guard` skill checks Node and `spex` before it drafts, asks `spex guard tools` about Java and the proof system, and offers to install what is missing: Java through your package manager and the build above outside your project.
It installs only what you agree to in the conversation, and Spex itself still downloads no proof system.

If discovery fails, run the executable named by `SPEX_TLAPM` with `--version` and `--where` in the same environment.
Spex shows the first and last nonempty lines of standard error when they differ.
Some TLAPM builds run `ps` at startup.
If the host blocks a required command, use a host where the proof system can run with permission.

### If a previously accepted proof step fails

Spex says `the proof system was stopped after <n> seconds` when it enforces the time limit.
An unproved step alone does not tell you whether load mattered or whether the statement is false.
Save the report and tool versions, and the failed run's `proofs-<n>/prove/<n>_proofs.tlapm` if you used `--output` and the prover ran.
For comparison, run `spex verify --full --output <fresh-folder> <guard>` once under ordinary load on unchanged inputs, using a new folder outside the project.
A run reporting `Not run again: the model check and the proofs, …` reused recorded proofs.
If you report the failure to the guard's author, include both outcomes and any change of failing step.

## Approving a guard

You approve the whole guard item with its cases, the rule, and every item either cites directly.
Nothing else needs your approval.
The guard file, the translations, the proofs, the kept faults, the binding and its probes are each checked by `spex verify` instead.

Before writing the record, `spex approve` prints a review of what you are approving.
At a first approval, where the last record cannot be read, and with `--full`, the review is whole: the guard and rule statements, each case in plain words with its steps, and the other inputs by label only.
Otherwise it shows what changed since the last approval ([below](#approving-again)).
It asks no question and prints `Approved` only after a successful write.
If Spex cannot print the review, it leaves the record untouched and exits `1`.
If the write fails, the review remains on standard output and the cause appears on standard error.
If the output pipe closes only at the `Approved` line, the record has already been written and the command exits `0`.
Read the steps: they are the drafting agent's reading of the case, and no tool checks that they say what the words say.

```text
$ spex approve lock-9
lock-9 — the guard item:
  When `spex verify` checks the lock, it shall find that a held lock stays with its holder [lock-3],
  reading the rule by these cases:

lock-3 — the rule:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.

permitted — a second taker waits
  ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and
  bob waits
    1. take who=ann -> granted=true
    2. take who=bob -> granted=false holder=ann waiting={bob}

forbidden — a second taker gets the lock
  the same two takes, ending with the lock granted
    1. take who=ann
    2. take who=bob -> granted=true

permitted — the first waiting user is next
  ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits
    1. take who=ann
    2. take who=cy
    3. take who=bob
    4. leave who=ann -> holder=bob queue=1

Also recorded, not printed here:
  item lock-4

First approval.
Approved lock-9 — commit guards/lock-9/approval.json.
```

It needs no Java.
Commit the record, so an approval shows as a change in review.
The record holds one digest for each approved item:

```json
{
  "format": 1,
  "inputs": {
    "item lock-3": "f7361fe6726bfbaf678de3d984af82d341e4a34233fdf949bbf3cd99d6017ec3",
    "item lock-4": "c57c6952980177ffd0324fee6ea66fab7724f4e59af00637115037241b3ec53d",
    "item lock-9": "4f55e0691d143c277805514d0b5a9b60038b15aa6805cf30d214038d0951e469"
  }
}
```

After a change to any of these items, `spex verify` names what changed, and the guard cannot pass until you approve it again.
Here `lock-4` was reworded:

```text
$ spex verify lock-9
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: not approved — changed: item lock-4
    The person reviewing the rule and cases can run spex approve lock-9 if they agree.
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  …
```

Read the binding's `review.md` before approving.
It says who performs each event, which actions only prepare state, and where and when the test reads an effect.
It explains why that observation can expose a breach.
It lists known relevant paths the tests did not exercise separately from paths the observation cannot see.

### Approving again

Run again after an approval, `spex approve` shows only what changed, so that you read the difference and not the whole guard again.
Under a heading naming the rule, each item that changed is printed with its earlier wording marked against the current one, where that wording is found and its words differ: `[-gone words-]` and `{+added words+}`, words gone before words added within one printed line.
Across lines, words gone stand on the line of the next word of their own line that stays, or after the last where none follows.
Lines next to a change are kept and each run of other lines stands as one `…`.
Where white space or a line break between unchanged words also differs, the lines it touches are kept too, and the entry ends with `white space or line breaks also differ`.
Where only white space or line breaks differ, the entry says so over the current text.
An added item is printed whole and a gone one with its earlier text.
Each unchanged item is named with its file, and the cases' steps, which are no approved input, are not compared.
Where the guard item itself changed or was added, every case is printed with its steps in place of that note.
Here one word of `lock-4` changed:

```text
$ spex approve lock-9
lock-9 — checks the rule lock-3. Since the last approval:

changed: item lock-4 — specs/packages/lock.md
  …

  When the holder leaves, the lock shall pass to the waiting user who [-comes-] {+ranks+} first
  among ann, bob and cy.

Unchanged, not printed here:
  item lock-3 — specs/packages/lock.md
  item lock-9 — specs/packages/lock.md

Not an approved input, not compared: the steps of its cases — guards/lock-9/guard.yaml

To see the rule and every case with its steps: spex approve --full lock-9
Approved lock-9 — commit guards/lock-9/approval.json.
```

The earlier wording comes from your repository's own Git history: the commit whose item has the digest the last record holds, searched without fetching anything.
Spex marks changed words when it finds the earlier wording.
In a [partial clone](https://git-scm.com/docs/partial-clone), this needs Git 2.45 or later; an earlier Git could fetch, so Spex reports earlier wording unavailable.
Where no commit holds it, as for a wording approved and changed before it was committed, or with no Git, a changed item's entry says `earlier wording unavailable; as it stands:` over the current text and a gone item's says only `earlier wording unavailable`; the approval is still recorded.
Where nothing changed and `approval.json` already holds exactly what the command would write, it prints one line that the record stands as it was, and writes nothing.
Where nothing changed but the file differs, as one an earlier version wrote, it says nothing changed and writes the record again.
Otherwise either review records your approval at once.
Run `spex approve --full <guard>` whenever you want to read the rule and every case with its steps again.

## What a run checks

Both commands read `specs/` and `guards/` at the top level of the Git work tree, or else in the current folder.
`spex verify` writes one file in your project, each guard's check record ([below](#the-check-record)); only an agent `spex verify --revise` runs to bring a guard in step may write anything else.
For each guard, in order:

1. It loads the guard's files and items.
2. It compares the approved items with the approval record.
3. It finds Java, TLC and the proof system.
4. TLC reads each translation, and every error of form is printed with its file and place.
5. Without your code, TLC checks three things at the declared values:
   - that every translation allows each permitted case and forbids each forbidden case;
   - that the translations answer alike at every step any of them reaches, with two translations or more;
   - the model of the first translation: in every state it reaches, for every legal event, its effect is one the rule does not forbid.
     TLC ends only when no state is left, so this check is complete at the declared values.
6. On a copy of the files the binding names, in a temporary folder, the code is tested:
   - through the module, each case is caused, permitted and forbidden, then every step of the model once, each after a shortest sequence from a fresh start;
   - through the probes, your tests run with `SPEX_RECORDS` naming a folder, and the lines the probes wrote there are read into sequences.
7. TLC walks every sequence of records through the model, from its start, and judges each record.
8. Steps 6 and 7 run again on a copy with each kept fault.
   A fault is *caught* at the first violation on its copy that TLC did not also find on your code.
9. Last, the proof system checks each translation's proofs, for any values.
   Spex writes what they must prove: that the model keeps the rule and, for every other translation, that it agrees with the first.
   A proof file may define names and prove theorems, and nothing more, so a proof rests only on what the declaration assumes.
   This step is skipped where your code broke the rule, differed from the model or failed a case, since the code or the model is then to change.
   It runs whatever your code did with `--full`, and when `--revise` brings the guard in step and the check record already held this model.

A *step* is one event with its params and an effect.
An event is *legal* where it can happen in this state at all: a holder does not take the lock again.
An event that is not legal is never a breach.
On the code, a forbidden case's last step is judged like any record: the code passes it by giving the model's effect.

Where the check record holds the model as it stands, steps 4, 5 and 9 are not run again ([below](#the-check-record)).
Where it also holds the kept faults' inputs as they stand, step 8 is not run again either; your code itself is tested on every run.
Your code is tested before any proof is checked, so proofs of a new model wait until your code matches it.
The guard file sets one time limit, `limits.seconds`, for each run of a tool and each command, the agent's included.

### The short report

In a terminal, Spex prints a short report. A guard that passes takes a few lines:

```text
lock-9 — checks the rule lock-3:
  Not run again: the model check and the proofs, as the check record holds them.
  Result: Rule proved, code validated
  Not run again: the kept faults, as the check record holds them.
  Passes

Short report: set SPEX_REPORT=all to print every line and what each result assumes.
1 of 1 guards pass.
```

Where a guard does not pass, the short report shows why.
If the result is another than `Rule proved, code validated`, it gives the rule, what each check found and the sequence that breaks the rule or differs from the model.
It names each kept fault that was not caught, and says when the guard is not approved.
It leaves out:

- what the result assumes;
- the versions, unless TLC is not the pinned copy;
- each kept fault that was caught, unless a forbidden case is reproduced by no kept fault.

Every line of a guard's block is one of the whole report.
Below the last block, `What each result means:` gives the address of [Results](#results) in this guide.

Here someone changed the lock so that a second taker gets it:

```text
lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  …
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 10 gave the model's effect, 6 an effect the rule forbids, 0 another effect, 36 not reached
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 61 matched, 45 gave an effect the rule forbids, 0 not the model's, 50 not judged; the rule applied at 45; they reached 10 of the model's 52 steps
    Violated on the code — found at step 2 of the permitted case "a second taker waits"
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob
         the model gives granted=false holder=ann waiting={bob}
         the code gave   granted=true holder=ann waiting={bob}
         forbidden by the rule
    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true
  Result: Violated on the code
  Kept fault grants-twice: not caught — the patch does not apply: the change at line 10 of src/lock.mjs matches nowhere in the file
  Forbidden case "a second taker gets the lock": the code as it stands does this
    the module, the forbidden case "a second taker gets the lock"
  Does not pass — the result is Violated on the code; kept fault grants-twice not caught

Short report: set SPEX_REPORT=all to print every line and what each result assumes.
What each result means: https://github.com/sublang-ai/spex/blob/main/docs/guards.md#results
0 of 1 guards pass.
```

A pipe or a file gets the whole report, so a CI log has every line.
A program should read [the report file](#keeping-a-runs-files) instead.
Every other sample of a report in this guide is from the whole report, which the text describes too.
To choose yourself, set `SPEX_REPORT` to `all` or `short`:

```sh
SPEX_REPORT=all spex verify lock-9
```

In PowerShell, run `$env:SPEX_REPORT = "all"` first.
Where a run checks several guards, both reports name those that do not pass just above the count.

### While it runs

A run can take minutes, so Spex says which guard it is at, and which step, as each begins:

```text
lock-9 (1 of 1): reading the guard
lock-9 (1 of 1): finding Java, TLC and the proof system
lock-9 (1 of 1): checking the model
lock-9 (1 of 1): testing the code
lock-9 (1 of 1): trying kept fault 1 of 1
lock-9 (1 of 1): checking the proofs, 1 of 2
lock-9 (1 of 1): checking the proofs, 2 of 2
```

Where standard output and standard error are both a terminal, this is one line, rewritten in place, with the time the step has taken: `lock-9 (1 of 1): testing the code, 12s`.
Trying the kept faults often takes longest, since Spex tests a copy of your code with each one.
These lines go to standard error.
The report goes to standard output: each guard's block when its checks end or, with `--revise`, every block at the end of the run.

## A sample run

The run checked the approved `lock-9` for the first time, with the proof system that `SPEX_TLAPM` names.
The revision and the versions identify the run.
It wrote the guard's check record, for you to commit.

```text
$ spex verify
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 9.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    revision 7d20553, copied files sha256 7a75ef9494e7
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Passes

1 of 1 guards pass.
```

Without `SPEX_TLAPM`, this first run of the guard reads `Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`.
Its result is `Inconclusive` with that reason under it, the versions line names `no proof system`, and the block ends `Does not pass — the result is Inconclusive`.

This repository checks [its own guards](../guards) the same way.
For example, run `node dist/cli.js verify environments-56 environments-58` in a built checkout to check just those two guards.

## Results

A guard gets one result, the first row that holds:

| Result | What it means |
| --- | --- |
| `Violated on the code` | The code did what the rule forbids. Spex prints the sequence up to the first violation and names each forbidden case your code carried out. |
| `Code differs from the model` | The code gave an effect the model does not give and the rule does not forbid, or an event the model does not find legal there. The rule was not seen broken, and the check cannot go on from there. |
| `Rule broken on the model` | TLC found a sequence after which the model, which says what the code does, gives an effect the rule forbids, and nothing the code did shows whether it does the same. The sequence is printed. |
| `Case failed` | A case did not go on the code as its steps state. |
| `Inconclusive` | The check could not settle: time ran out, a case did not hold without your code, the translations differ, the rule applied at no step, a sequence did not repeat or was not whole, a permitted case was not seen, your tests failed, the binding failed, the translations judge a sequence differently, the proofs were not accepted, or an agent changed what it may not. |
| `Rule proved, code validated` | None of these. TLC checked every state of the model at the declared values, and the model never gives an effect the rule forbids. The proof system proved, for any values, that each translation's model keeps the rule and that the others agree with the first. On the code, every step of the model was caused once through the module, or every sequence your tests recorded was whole, every record matched the model, and every permitted case and all but the last step of each forbidden case the module caused went as stated. |

The first violation can turn up in a permitted case, such as “a second taker waits”.
Look below the kept faults for every forbidden case your code carried out, in the guard item's order.
Each names the first sequence that shows it.
Here the lock already grants a second take, and the patch adds no other violation.

```text
  Kept fault grants-twice: not caught — every violation on this copy was also found on the code as it stands
  Forbidden case "a second taker gets the lock": the code as it stands does this
    the module, the forbidden case "a second taker gets the lock"
  Does not pass — the result is Violated on the code; kept fault grants-twice not caught
```

Spex compares every event, its params and the observed effect from a fresh start through the forbidden record.
The same steps can appear under different test names or come from the module on one copy and a probe on the other.
If every violation was already present, no sequence follows the fault's line.
If the fault also causes a different violation, Spex shows the first such sequence under the fault.
The case your code carried out already rules out a pass, so it adds no separate reason about missing reproduction.

When TLC finds the rule broken on the model, Spex goes on to run your code, so the result tells you more than the model could:

- `Violated on the code`: your code really does it, if the rule is read right. Spex prints the sequence it ran. Where a permitted case also fails with `step <n> is forbidden`, have your agent compare the translations' reading of the rule with the item first.
- `Code differs from the model`: your code does something else, so the model misreads it. Your agent corrects the model.
- `Rule broken on the model`: the code was not run, or no test went where the model breaks the rule.

Spex still runs the code when a case fails without it, so `Case failed` tells you that your code does not do what the case says.
It does not run the code where the translations differ, a check without the code was stopped, or the rule applies at no step.

A rule broken on the model alone has its fault in one of three places:

- the code does what the rule forbids. The guard has done its work, and can pass once the code is changed and your agent has finished the guard.
- the model misreads the code. The drafting agent names the lines the model contradicts, explains what the code does there and corrects any omissions in the shared declaration.
- a rule operator misreads the item. The agent quotes the words that `When`, `While` or `Shall` contradicts and explains how the operator differs. The item stays unchanged.

The sequence TLC prints, read against the code and the item, tells which.
The rule and its cases are never changed to suit the code.

A model misreading can also show up in `Code differs from the model` or `Case failed`.
For either misreading the agent keeps its reading from the drafters and applies the [same limit on redrafting](#when-to-redraft).

## What a result assumes

Spex gives no one-word verdict on your code.
`Rule proved, code validated` is two things.
The rule is proved on the model: TLC checks it at the declared values, and the proof system proves it for any values.
The code is validated against the model: the runs your tests made are runs of the model.
Spex does not explore your code's own states, and your code can still break the rule in a run no test made.

Under every result the whole report prints what it rests on, one line each, with what checks it:

- the translations say what the rule's item says and what the code does;
- the declaration says what the rule is about, with its sets as it states them;
- a proof rests on nothing beyond the declaration's assumptions;
- TLC and the proof system read a file alike;
- the proof system and its solvers are sound;
- where the binding has probes and an ordered set, values outside the declared ones are given to TLC in the declared order;
- the module or the probes report every event truly and in order;
- the tests reach the behavior that matters;
- where the model check and the proofs were taken from the check record, that the record is true of this model;
- where the kept faults were taken from the check record, that the record is true of these kept faults.

## When a guard passes

A guard passes only when all of these hold:

- its approval is current;
- every translation allows each permitted case and forbids each forbidden case;
- it has two translations or more, and they agree;
- the result is `Rule proved, code validated`;
- it has at least one kept fault, and every one is caught;
- every forbidden case is reproduced by a kept fault;
- no agent revised a file of the project in this run.

A guard with an error in its files, with no translation, or whose guard item lacks a permitted or a forbidden case, is reported as `Cannot be checked` and does not pass.

| `spex verify` ends | Status |
| --- | --- |
| Every guard it checked passes, or there is none, and with `--output` every report file was written | `0` |
| An agent revised a file, the run is fit to publish ([below](#bringing-a-guard-in-step)), and with `--output` every report file was written | `3` |
| Otherwise: a guard does not pass or cannot be checked, an agent revised a file and the run is not fit to publish, or a report file could not be written, which standard error says after the report | `1` |
| Interrupted (SIGINT); hung up (SIGHUP), quit (SIGQUIT) or asked to end (SIGTERM) | `130`; `129`, `131`, `143` |

Before it exits on a signal, it stops every process it started and removes the folders it made.

## The check record

After it checks a guard, `spex verify` writes what the tools established of it in the guard's **check record**, `guards/<guard>/checked.json`.
Commit it with your change, as you commit the approval record.
The next run, on your machine, a teammate's or in CI, then skips what the record shows was already done.

The record holds digests and versions, and nothing else:

```json
{
  "code": {
    "sha256": "3b3e28508b581d7d9e397e1b3f2ebacaff8e864b1ba3377013b65b1fa92d1aa2"
  },
  "faults": {
    "sha256": "9c0f4e7d2b8a61f35e0d7c4b9a2e6f1d8c3b5a7e0f2d4c6b8a1e3f5d7c9b0a2e"
  },
  "format": 2,
  "model": {
    "proofs": "451dd89",
    "sha256": "ac586f19990e5ddf776f45090d1185c64d2ced5f10b364aa585e505b04800a13",
    "spex": "9.0.0",
    "tlc": "2.19"
  }
}
```

- `model` is a digest of the guard's **model**: the items you approve, the guard file, the binding's `binding.yaml`, the translations and the proof files. Beside it are the versions of Spex, TLC and the proof system that checked it. It is written where the cases hold under every translation, the translations agree, TLC checked the model and found the rule kept and applying, and the proofs were accepted.
- `code` is a digest of the files of the code the rule depends on, `code` in `binding.yaml`. It can advance only when the guard passes or when being brought in step is the only reason it does not pass.
  If the code Spex copied for validation differs from the project's code at the start or end of the check, Spex keeps the previous `code` part, or leaves it absent if there was none.
  This holds even when the project files changed back before the check ended.
- `faults` is a digest of what the kept faults were tried on: the `model` and `code` digests, the files of the binding's folder, the probes and the kept faults. It is written where every kept fault was tried in the run and caught, every forbidden case was reproduced, and the `code` part was written anew. A run that took the kept faults from the record keeps it, and any other run drops it.

A new guard awaiting approval can earn its `model` part even though it cannot yet earn its `code` part.
`spex approve` writes only the approval.
After approval, run `spex verify <guard>` to test the code and kept faults again and record the code and kept faults' digests.
That run can reuse the model check and proofs.
You can commit the guard, approval and final check record together.

A record has no time, machine or revision in it, so two runs that find the same write the same bytes.
Each digest is of the files the tools read: a file changed while a guard is checked leaves its `model` or `code` part as the record held it.
A run that reuses `faults` keeps it unchanged.
If the inputs change during fresh trials, the run drops `faults`.
The record is the file at its path: Spex reads and writes nothing through a link there.
A run that finds what the record says changes nothing, and prints no line about it.

### What a run takes from it

Spex can reuse a model check and proofs across CLI versions when it supports the record's `format` and the model digest matches.
The record keeps the versions of Spex, TLC and the proof system that did the original work.
It always tests your code against the model.

| The record | What runs |
| --- | --- |
| Holds the model, matches the code or has no `code` part, and holds the kept faults | Your code is tested against the model. The model check, the proofs and the kept faults are taken from the record |
| Holds the model, matches the code or has no `code` part, and not the kept faults | Your code and each kept fault are tested against the model. The model check and the proofs are taken from the record |
| Holds the model, and not the code | The change touches the code and not the model: with `--revise`, an agent brings the guard in step, then every step runs ([below](#bringing-a-guard-in-step)). Without it, the same as the row above |
| Does not hold the model | Every step, no agent: the change already revises the guard |
| Is missing, or cannot be read | Every step, no agent |

After your sample run's record is committed, a change to the README of the lock project leaves the guard as recorded:

```text
$ spex verify
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Not run again: the model check and the proofs, as the check record holds them.
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
             the check record is true of this model: not checked
             the check record is true of these kept faults: not checked
    Spex 9.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    revision a2c3dc3, copied files sha256 7a75ef9494e7
    limits: 60 seconds for each run of a tool and each command
  Not run again: the kept faults, as the check record holds them.
  Passes

1 of 1 guards pass.
```

The block says `Not run again` in place of the four lines from `Cases, without the code:` to `Proofs:`, and again in place of the lines on the kept faults, and counts the record among what the result assumes, once for the model and once for the kept faults.
A forbidden case your code as it stands does is still reported: the record cannot vouch for code that does what the rule forbids.

A kept fault's result can depend on a test or a helper outside the recorded digests.
After changing one, run `spex verify --full <guard>` to try the kept faults afresh; every release does.
A machine with no proof system can still find the rule proved this way, by the record.

A new guard or a record in an unsupported format requires a fresh check.
For `format must be 2`, [recheck the guard with TLAPM](upgrading.md#guard-check-records).
`spex verify --full` takes nothing from any record: every step runs on every guard, no agent is called, and the records are written as after any run.

If Spex does not accept the proofs for the same model the previous record covered, it drops the `model` part even when no prover ran.
It keeps any previous `code` part and removes the file if nothing remains.
The `Check record:` line asks you to review why the proofs were not accepted and rerun `spex verify --full <guard>` before committing the change.
Read the reason on the `Proofs:` line.
If no prover was available, set `SPEX_TLAPM` to a working TLAPM before rerunning.

### Trusting the record

A check record is a file in your repository: whoever can commit can write one, as with the approval record.
A run that takes from it is as sound as the commit that holds it.
Review changes to `checked.json` with the guard.
If you cannot trust a proposed record, run `spex verify --full` before merging.
This repository does that for every release, not on pull requests, so review a changed record with care ([Set up CI](#set-up-ci)).
If a change to verification invalidates earlier evidence, Spex changes the record format so those checks run again.
Run a full check from time to time because the proof system's rolling build can change even when your files stay the same.

A record that was not committed costs time, not soundness: the next run on another machine checks and proves the model again.

### A merge conflict in the record

Two branches that each change one guard's model each write its record, and their merge conflicts in it.
You do not need to resolve it by hand: run `spex verify` on the merged tree.
It cannot read the record, so it runs every step, and writes the record again:

```text
$ spex verify
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: cannot be read — guards/lock-9/checked.json: not readable as JSON
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  …
  Passes

1 of 1 guards pass.
```

Then commit the record with the merge.

### What changed in review

Neither the approval record nor the check record shows who wrote it, and no tool checks that a case's steps say what its words say.
The diff of a change shows both: a changed `approval.json` is an approval, and a changed `guard.yaml` shows each case whose steps changed.
Where a project wants it, a rule of its repository can limit who may change `approval.json`.

## Bringing a guard in step

Code changes often, and a guard's model follows the code.
When a change touches a guard's code and not its model, an agent can bring the guard in step: revise the model, its proofs and the binding to say what the changed code does.
You do not approve its work.
Spex, TLC and the proof system check it, and the change's diff shows it to whoever reviews.

Name your agent's command in `SPEX_AGENT`, and run `spex verify --revise`.
`SPEX_AGENT` only names the command: without `--revise`, `spex verify` calls no agent, whatever the variable holds.
`--revise` is refused with `--full`, as `spex verify: --revise cannot be given with --full`, and where `SPEX_AGENT` holds no word, as `spex verify: --revise needs an agent — name its command in SPEX_AGENT`; either refusal checks no guard and exits `1`.
The agent is called for a guard whose check record holds its model and not its code.
Spex splits the variable on white space, the program first, and runs it without a shell in the project's root.
Use a script where an argument holds a space.
The agent needs the `guard` skill in the project, and the agent's own sign-in.

The command gets this text on its standard input:

```text
Bring the guard lock-9 in step with the code its rule lock-3 depends on.
That code has changed since the guard last passed.
Follow the guard skill's step for bringing a guard in step.
Commit what you revise, with the check record `spex verify` leaves.
```

The command runs with the environment `spex verify` was given, less `SPEX_AGENT`, so that a `spex verify` the agent runs can call no agent, whatever options it is given.

The agent reads the changed code and revises what the change requires: the declaration, the case steps, the translations and proofs, the module, the probes and your tests.
It may replace a kept fault of that guard only where the fault's patch no longer applies, and the kept faults must still reproduce every forbidden case.
It adds one for a forbidden case none reproduces.
It drops no sink, and lists a file under `apart` only where it is a test of the sink, saying why in the binding's review note.
For shared files it reports other affected guards.
It never approves.
It runs `spex verify <guard>` only for the assigned guard and commits its revision with the check record that run leaves.
Spex commits nothing and stages nothing.

When the command ends, Spex finds what it changed, in the working folder and in the commits, and settles the guard:

| What the agent did | The guard |
| --- | --- |
| Changed a file of the code any guard's rule depends on | Not checked further: `Inconclusive` |
| Changed a kept fault of this guard whose patch still applied, or any kept fault of another guard | The same |
| Changed, added or removed the check record of another guard | The same |
| Could not start, ran past the time limit, or failed | The same |
| Changed an approved item, or wrote or removed an approval record | Not approved, until a person approves it |
| Anything else | Checked as revised |

A guard whose model, code or check record the agent changed takes nothing from its record: every step runs on it.
A guard the agent revised does not pass in that run, even where every check finds it sound.
Its check is the next run's: on a clean checkout of the agent's commit, without `--revise`.

### An example

A person changes `take` without changing what it does:

```js
  // A user already waiting keeps their place.
  if (lock.waiting.includes(who)) return false;
  lock.waiting.push(who);
  return false;
```

The kept fault no longer applies, so the guard cannot pass.
The check record holds the model and not the code.
Without `--revise`:

```text
$ spex verify
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Not brought in step: --revise is not given.
  Approval: approved
  Not run again: the model check and the proofs, as the check record holds them.
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
             the check record is true of this model: not checked
    Spex 9.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    revision 0d59061, copied files sha256 6f933d829dc1
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: not caught — the patch does not apply: the change at line 10 of src/lock.mjs matches nowhere in the file
  Forbidden case "a second taker gets the lock": reproduced by no kept fault
  Does not pass — kept fault grants-twice not caught; forbidden case "a second taker gets the lock" reproduced by no kept fault

0 of 1 guards pass.
```

With `--revise` and an agent named, the agent plants the same fault again where the code moved, runs `spex verify`, and commits the fault with the check record:

```text
$ SPEX_AGENT=../agent.sh spex verify --revise
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    guards/lock-9/checked.json
    guards/lock-9/faults/grants-twice.patch
  Approval: approved
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 9.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    revision 2957c47, copied files sha256 6f933d829dc1
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — brought in step: run again on the committed revision

0 of 1 guards pass.
Guards were brought in step: run again on the committed revision.
```

The run exits `3`: the agent's revision is committed and fit to publish.
A run on a clean checkout of that commit, without `--revise`, finds the guard as the agent's check record holds it: it says `Not run again:` for the model check and the proofs and for the kept faults, ends `Passes`, and exits `0`.

A run that is not fit to publish exits `1`.
Here the agent changed the code itself:

```text
$ SPEX_AGENT=../bad-agent.sh spex verify --revise
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    src/lock.mjs
  Result: Inconclusive
    the agent changed code the rule depends on: src/lock.mjs
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
Not fit to publish: an agent changed what it may not: src/lock.mjs
Guards were brought in step, not fit to publish: do not publish the agent's commits.
```

A run is fit to publish only where no agent changed what it may not or failed, every file an agent revised is committed, the working folder holds no other change that is not committed, and Spex could read every guard of the project.
The check record Spex writes after the agent counts too: where it differs from the one the agent committed, it is a change that is not committed.

Where the changed code can do what the rule forbids, the agent still revises the model to say what the code does.
It changes neither the code, the rule nor a case, and leaves what Spex then finds, `Rule broken on the model` or `Violated on the code`, for a person to decide.

## Set up CI

Run `spex verify` on every change after lint and tests, with Java, Node 22.15 or later, the proof system and `spex`.
Run `spex verify --full` on the tree you intend to release and when you change how you install or pin TLC or the proof system.

This repository runs less on a pull request, because every release checks all guards in full.
A pull request runs plain `spex verify` on each guard it affects: one whose own files, such as its translations, proofs, binding, kept faults or records, or the code its rule depends on changed since the branch left `main`.
A change to an item alone, or to code outside every guard's scope, runs none.
It also names in a warning each guard the change removes, since removing one takes a person's approval.
For a change to the guard tools in this repository, [run the full checks on the branch](releases/publishing-the-cli.md#full-checks).

These GitHub Actions jobs assume your project installs `@sublang/spex` with `npm ci`, and runs on Linux.

### Without an agent

This job tests your code against the model on every pull request.
It reuses the model check and proofs for each guard whose [check record](#the-check-record) matches the model, and the kept faults where the record matches them too.
It gives no `--revise`, so it calls no agent even where `SPEX_AGENT` is set.
If a record is missing, unreadable or no longer matches the model, Spex runs every step for that guard.

```yaml
name: guards
on:
  pull_request:
jobs:
  guards:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
      - uses: actions/setup-java@cf277c60eb25467037889841efdb72551f06f6c3 # v4.9.1
        with:
          distribution: temurin
          java-version: '21'
      - run: npm ci
      - run: npx spex lint
      - run: npm test
      - name: Fetch the proof system
        run: |
          curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz | tar -xz -C "$RUNNER_TEMP"
          echo "SPEX_TLAPM=$RUNNER_TEMP/tlapm/bin/tlapm" >> "$GITHUB_ENV"
      - run: npx spex verify
```

If only the code changed, the job checks it against the model as it stands.
If the guard fails, read the report and fix the code or bring the guard in step before pushing again.
For release validation, use `npx spex verify --full` in the last step so every model check and proof runs again.

### With an agent

With an agent, a second job brings each guard in step and pushes the agent's commits to the pull request's branch.
Keep the job above as the check that gates a merge: it gives no `--revise`.
Its run on the pushed commit is the one that counts.

```yaml
name: bring guards in step
on:
  pull_request:
jobs:
  bring-in-step:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262 # v4.4.0
        with:
          ref: ${{ github.head_ref }}
          # A push with the default token starts no new run: use a token that does.
          token: ${{ secrets.GUARD_PUSH_TOKEN }}
      - uses: actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020 # v4.4.0
        with:
          node-version: 22
      - uses: actions/setup-java@cf277c60eb25467037889841efdb72551f06f6c3 # v4.9.1
        with:
          distribution: temurin
          java-version: '21'
      - run: npm ci
      - name: Fetch the proof system
        run: |
          curl -fsSL https://github.com/tlaplus/tlapm/releases/download/1.6.0-pre/tlapm-1.6.0-pre-x86_64-linux-gnu.tar.gz | tar -xz -C "$RUNNER_TEMP"
          echo "SPEX_TLAPM=$RUNNER_TEMP/tlapm/bin/tlapm" >> "$GITHUB_ENV"
      # Install your coding agent here.
      - name: Check the guards, bringing them in step
        env:
          BRANCH: ${{ github.head_ref }}
          # The key your agent needs, under the name it reads.
          AGENT_API_KEY: ${{ secrets.AGENT_API_KEY }}
        run: |
          git config user.name "guard agent"
          git config user.email "guard-agent@users.noreply.github.com"
          export SPEX_AGENT="./scripts/guard-agent.sh"
          # On the agent's own commit, check without --revise.
          revise=--revise
          if [ "$(git log -1 --format=%ae)" = "guard-agent@users.noreply.github.com" ]; then
            revise=
          fi
          status=0
          npx spex verify $revise || status=$?
          if [ "$status" -eq 3 ]; then git push origin "HEAD:$BRANCH"; fi
          exit "$status"
```

- The job checks out the pull request's branch, not the merge GitHub makes, so that it can push to it; this works for branches of the same repository, not for forks.
- `spex verify --revise` calls the agent only for a guard whose committed check record holds its model and not its code. A pull request that changes no guard's code calls none.
- `SPEX_AGENT` names a command that reads its prompt from standard input, then edits and commits with no one answering. Here it is a script of yours, `scripts/guard-agent.sh`, that starts your coding agent in its unattended mode. Give the agent only what the task needs: to edit files and run commands in this checkout. Your agent's documentation says how.
- The agent follows the `guard` skill, so the skill must be committed in the repository where the job can find it; one installed on your own machine is not there.
- The agent's command runs under the guard's time limit, `limits.seconds` in its guard file, like every run of a tool and every command. The example guard's 60 seconds are too few for an agent to read the code, revise the guard and run `spex verify` itself: raise the limit to cover all of that. At the limit Spex stops the agent, the result is `Inconclusive`, the run is not fit to publish, and nothing is pushed.
- The job pushes only at exit `3`. At any other failing status it pushes nothing, and a person reads the report.
- The run that exits `3` fails. The push starts new runs on the agent's commit. The job that gates the merge runs lint, tests and `spex verify` there without `--revise`, and that result is the one that counts.

## Where translations differ

Two or more translations are drafted independently, none seeing another's.
Where they differ, the report prints TLC's shortest sequence to the difference, with the one question its last step puts and each translation's answer.
That sequence is not run on your code.

The model says what your code does, bugs included, so it can break the rule or fail a permitted case.
If Spex reports either, the agent first checks that the model reads the code and the item right, then settles any difference.

| Question | What settles it |
| --- | --- |
| Is step n legal? | The code shows whether the event can happen in that state. |
| What does step n give? | The code shows the effect at that step. |
| Does the rule apply at step n? | Read the rule operators first, as below. If the question is about the item, you settle it. If the rule applies, add a forbidden case ending at that step. Otherwise reword the item. |
| Is this effect forbidden at step n? | Again, you settle only a question about the item. Add a forbidden case for a forbidden effect or a permitted case for a permitted effect the model gives. For a permitted effect it does not give, reword the item. |

The rule's `While` can depend on the state left by an earlier step.
If the rule operators read the item alike and the difference comes from that state, the code settles it.
When the code settles a difference, the agent corrects missing events, inputs or files in the shared declaration, or points to the decisive branch in a `values` or `events` comment.
That comment names only where to read, never what the code does there or which answer is right.
After either settlement the agent returns to drafting under the same limit as for a misreading.
No translation is edited to agree.
Agreement shows only that the drafters read the items and code alike.
Your cases and approval still matter.

### When to redraft

Fresh drafters draft all translations again without seeing earlier drafts, how they answered or the agent's answer.
After the first draft or a draft from changed inputs, the skill allows at most one redraft per guard while the inputs stay the same, whatever the reason.
If another redraft would be needed, the agent keeps the drafts, reports the finding, any sequence and its reading of the code or item to you and stops.

The agent tells changed inputs from unchanged ones by the `Facts:` digest [`spex guard bundle`](#bundles-for-the-drafting-agents) prints.

For example, suppose a difference reveals a missing event.
Adding it to the declaration gives the drafters new information.
If the new drafts misread the code, fresh drafters can try once more on those inputs.
Calling a later finding a misreading of the item gives no further attempt.
A change to the declared code itself gives the drafters new information even if the declaration stays the same.
So does a change to the items or the words of a case.
The drafters never see the case steps in `guard.yaml`.
Adding a declared value changes nothing a translation may rest on, so it renews no redraft.

## Keeping a run's files

`spex verify --output <folder>` leaves two things for each guard in `<folder>/<guard>/`: its report as data, `report.json`, and every file each run of TLC, TLC's parser and the proof system read and wrote, with its exact command line.
Each run makes the folder of every guard it checks anew, so give each `<folder>` to one run at a time.
A refused run, which exits `1` and prints nothing on standard output, does not renew them, so read `report.json` only after a run that printed its report.

`report.json` is for programs, so that none has to read the printed report.
It says whether the guard passes, its result, what left the checks short, by a `kind` for each cause, and the reasons the report's last line gives.
Here is part of one, from a run that found a defect in the code:

```text
{
  "format": 1,
  "spex": "9.0.0",
  "guard": "lock-9",
  "passes": false,
  "result": "Violated on the code",
  "reasons": [
    "the result is Violated on the code",
    "kept fault grants-twice not caught"
  ],
  …
  "faults": [
    {
      "name": "grants-twice",
      "outcome": "not-caught",
      "reason": {
        "kind": "also-on-the-code",
        "text": "every violation on this copy was also found on the code as it stands"
      },
      …
```

A program should go by `passes`, `result`, each `kind` and the other keys, pass over a key it does not know and refuse a `format` it does not know.
[guards-97](../specs/packages/guards.md#guards-97) gives the whole form, and [guards-99](../specs/packages/guards.md#guards-99) what may change within one `format`.
What stands under `text` and `reasons` is the printed report's own wording, for a person to read, and may change in any release.
A check the run took from [the check record](#the-check-record) is `null`.

With the other files, anyone can run each step again with the standard TLA+ tools, without Spex.
Where the binding has probes, it also leaves each file of lines your tests wrote, and `sequences.txt`, which lists each sequence and whether it is whole.
The folder must lie outside your project: a run copies the folders its binding names as they stand, and would test kept output as code.
For a guard that has no translation yet, the run needs no Java, and leaves `report.json`, `spex-verify.txt` and the declaration in TLA+, `Declaration.tla`.

Once the run reaches the proof check, `<folder>/<guard>/statements/` holds `Declaration.tla`, every translation and a `SpexStatements_<name>.tla` for each.
Spex needs TLAPM to check the proofs and stops at the first failure in name order.
To hand an agent the declaration in TLA+ or the statements, [write a bundle](#bundles-for-the-drafting-agents) instead: it needs no run.
Where the kept faults were taken from the record, no fault's copy ran and none of its files are left: add `--full` to keep them.

## Bundles for the drafting agents

The agents that draft a guard read the same few things every time, and Spex works each of them out by rule.
`spex guard bundle` writes them into a folder for the `guard` skill to hand over, so the agent that leads the draft assembles nothing by hand.
It checks no guard, runs neither TLC, the proof system nor your code, and needs no Java.

```console
$ spex guard bundle lock-9 ../bundles/lock-9
Drafters' bundle of lock-9: /…/bundles/lock-9
Rule: lock-3
Guard item: lock-9
Cited items: lock-4
Code: 1 file
Facts: feff4416f622d2ea1bf1b979ef42fa6b251e6f681ec449a788bdabdbbd574487
```

```text
../bundles/lock-9/
  rule.md            the rule, lock-3
  guard-item.md      the guard item with its cases, lock-9
  cited/lock-4.md    each other item those two cite
  declaration.yaml   the values and events of binding.yaml, with their comments
  Declaration.tla    the declaration in TLA+
  code/src/lock.mjs  each file of the code the rule depends on
```

The first line gives the folder's full path, shortened here.
This is all a drafter is given but the form of a translation, which the skill adds.
The command works with or without translations, so a redraft needs no special run.

`Facts:` is one digest of what a translation may rest on: the items, the declaration in TLA+, the comments of `values` and `events`, and the code.
The case steps in `guard.yaml`, the declared values, the translations, the proofs and the kept faults are no part of it.
Equal digests mean the drafters would read the same facts, which is how the skill applies its [redraft limit](#when-to-redraft).

With `--provers` it writes what the agents that write the proofs read:

```console
$ spex guard bundle --provers lock-9 ../bundles/lock-9-proofs
Provers' bundle of lock-9: /…/bundles/lock-9-proofs
Translations: a, b
First in name order: a
```

```text
../bundles/lock-9-proofs/
  rule.md, guard-item.md, cited/lock-4.md
  statements/
    Declaration.tla
    a.tla, b.tla              every translation
    SpexStatements_a.tla      what the proofs of a must show
    SpexStatements_b.tla      what the proofs of b must show
```

The statements are the files a [kept run](#keeping-a-runs-files) leaves once it reaches the proof check, byte for byte, without the run.

The folder must be new or empty and lie outside your project.
A bundle replaces nothing, and its files are read-only so that every agent of one draft reads the same bytes.
Keep the folder to this command until it exits.
Where a file cannot be written, as on a full disk, the command removes the files it made, by their paths, and the folders it made that are then empty, so a file another program put in the place of one of them is removed with them.
The command writes nothing in your project.

```text
Usage: spex guard bundle [--provers] <guard> <folder>

Guards
  guard bundle [--provers] <guard> <folder>             Write what a guard's drafters or provers are given

Options
  <guard>     The guard, by name
  <folder>    A new or empty folder outside the project to write the bundle in
  --provers   Write the provers' bundle, the translations with the statements to prove, not the drafters'
  -h, --help  Show this help
```

## Reading guards from other tools

`spex guard read` prints one entry for every guard under `guards/` as JSON, for an agent or a script that needs to know what your guards protect and how they stand.
It reads a guard the way `spex verify` loads one, so the two never disagree on which items a guard has.
It finds `guards/` where `spex verify` does, at the top level of the Git work tree, so in a Git repository it prints the same entries from any folder.
Outside one it reads the current folder alone: run it from the folder that holds `guards/`, since a folder below prints `[]`.
It reads files alone: it checks nothing, runs neither Java nor your code, and writes nothing.

```console
$ spex guard read
[
  {
    "name": "lock-9",
    "item": { "id": "lock-9", "path": "specs/packages/lock.md", "line": 22 },
    "rule": { "id": "lock-3", "path": "specs/packages/lock.md", "line": 12 },
    "cited": [{ "id": "lock-4", "path": "specs/packages/lock.md", "line": 16 }],
    "cases": [
      {
        "kind": "permitted",
        "label": "a second taker waits",
        "words": "ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and bob waits",
        "steps": [
          { "event": "take", "params": { "who": "ann" }, "effect": { "granted": true } },
          { "event": "take", "params": { "who": "bob" }, "effect": { "granted": false, "holder": "ann", "waiting": ["bob"] } }
        ]
      },
      …
    ],
    "binding": { "name": "lock", "path": "guards/bindings/lock" },
    "translations": [
      { "name": "a", "path": "guards/lock-9/translations/a.tla", "proof": "guards/lock-9/proofs/a_proofs.tla" },
      { "name": "b", "path": "guards/lock-9/translations/b.tla", "proof": "guards/lock-9/proofs/b_proofs.tla" }
    ],
    "faults": [{ "name": "grants-twice", "path": "guards/lock-9/faults/grants-twice.patch" }],
    "approval": { "state": "approved", "changed": [], "added": [], "gone": [] },
    "checked": {
      "model": "same",
      "code": "same",
      "faults": "same",
      "versions": { "spex": "5.0.0", "tlc": "2.19", "proofs": "451dd89" },
      "unreadable": null
    },
    "problems": []
  }
]
```

The entry is shortened and folded here: the command prints every case, one value to a line.

| Field | Says |
| --- | --- |
| `item`, `rule`, `cited` | the guard item, the rule it cites and the items those two cite, each by ID, file and heading line |
| `cases` | each case with its kind, label and plain words, and its steps from `guard.yaml` |
| `binding`, `translations`, `faults` | where the guard's files are |
| `approval` | `approved`, `changed` or `none`, with the inputs that changed, were added or are gone since [the approval](#approving-a-guard) |
| `checked` | for the model, the code and the kept faults, whether [the check record](#the-check-record) holds the digest the guard has now: `same`, `changed` or `none` |
| `problems` | each error that kept a part of the guard from being read, in the words `spex verify` gives it |

A guard that cannot be read whole still gives what could be read, with `unknown` for its approval and check states.
The command exits `0` whatever the entries hold, since it judges no guard: only `spex verify` tells whether a guard passes, and `same` means the record matches, not that the guard passed.
The same files print the same bytes, so two readings compare as text.
Save one before a change to the specs or a shared file and one after, and the difference shows each guard whose items moved or whose approval or check state the change altered.
The difference can miss a guard: an entry holds the words of the cases and of no other item, so a guard with neither an approval record nor a check record yet reads the same after its rule or an item it cites is reworded in place.
To find every guard a change touches, also look for the ID of each item you edit under `item`, `rule` and `cited`.
For a shared file, read the declaration of each entry's `binding` for the paths it names.
An entry with `problems` may hold no `binding`: read that guard's `guard.yaml` for the binding it names before you rule the guard out.

Tools written in JavaScript can call the same reader as `readGuards(root)` from `@sublang/spex/guards`.

## Drafting a guard

[Set up the CLI and the `guard` skill together](guard-quickstart.md), then ask your agent to guard a behavior.

With you, it writes the rule and the cases, after [reading your guards](#reading-guards-from-other-tools) to see which of them a change to an item or a shared file would touch.
It then reads the code, writes the binding's declaration, and has two or more agents draft translations independently, each from the same [bundle](#bundles-for-the-drafting-agents).
It models what the code does and leaves it to Spex to find whether that keeps the rule.
Once the cases pass, [the translations agree](#where-translations-differ) and the model passes its check, the agent writes the binding, its review note and a fault for every forbidden case, and has the proofs written only once your code matches the model.
At a failed proof step it checks for overlapping `CASE` arms with different results.
TLA+ gives the first true arm no priority, even if TLC passed.
If a translation relies on that priority, the same evidence and [redraft limit](#when-to-redraft) apply.
Otherwise the agent declares more values so that TLC searches further or has the proof completed. It changes no statement, assumption or translation to make a proof pass.
It plants faults only on copies and never changes your project's own code to make a fault reproducible.
The review note lists paths the tests miss.
If Spex finds the rule broken, the agent finishes the guard all the same, shows you the shortest sequence, says whether Spex ran it on your code or found it on the model alone, and asks for your approval.
Your approval covers the rule and the cases, not the finding.
That guard fails `spex verify`, in CI too, until the code changes. Commit it now or with the fix. Once the code is fixed, ask your agent to finish the guard. A finding the model shows too stays in the report until the agent has updated the model, even after Spex ran it on your code: the result is then `Code differs from the model`. One found on your code alone goes, but leaves kept faults to write. `spex verify --revise` calls no agent for a guard that never passed.
Its proofs wait for the changed code, because the change may alter the model they prove.
If the guarantee is in dispute, settle it in the specs before you approve.
Asking for a guard gives no permission to change your code. If you ask for a fix too, the agent makes it apart from the guard, then finishes the guard on the changed code with a kept fault that restores the old behavior.
Before changing an exported contract, it reads the code that uses it.
Before splitting an item or changing shared files, it checks which guards depend on them. After editing, it reports affected guards before verification can update their records.
Before asking for approval, it shows you all the inputs in full and the cases with their steps.
It stops at `awaiting approval` unless you expressly authorized it to approve those inputs in this conversation.
Commit the guard with the check record its last `spex verify` left, if any.

## Strengthen an existing guard

Ask the agent in plain words, for example “Use guard on lock-3 again. Keep the driver and require probes in the queue tests.”
You can also name the guard (`lock-9`) or describe the rule.
The skill checks what the current binding already observes, keeps working evidence and adds any missing probes.
If the tests cannot supply the requested evidence, the agent explains what remains unmet even if `spex verify` prints `Passes`.

For example, the lock driver reaches all 52 model steps. Its shortest paths never have Bob try three times while Ann holds the lock.
A queue test can check that Bob gets the lock once Ann leaves yet miss a mistaken grant on his third attempt.
Recording each attempt and its result lets TLC catch the error at the fourth record, counting Ann's initial take.
Look for the named test in the binding's review note and the [retained sequences](#keeping-a-runs-files). The report combines driver and test counts.

On a return visit, check the rule against paths the previous driver skipped, including other writers.
For instance, a verified command might share a ledger with a scheduled job that writes directly to the database.
A test may reuse an event only if it observes the same operation and effect. A queued write cannot stand for a committed row.
Test records can match beyond the declared values. Report these separately from the number of model steps reached.

Adding probes to an unchanged interface leaves the approved items, translations and proof files intact.
Editing `binding.yaml` makes Spex check the model and proofs again, so have TLAPM available.
If the test reaches another writer outside the declared code or needs a different event, the agent revisits the declaration and translations.

## Probes

Choose an observation that can reveal a breach when the rule applies.
For a rule about the final contents of a file, a JavaScript module can call the real interface and read the file after it returns.
If a lock must have only one holder throughout a call, reading the final holder would miss a second grant that was undone before return.
Use test-only probes then, to record grants and releases in the order they take effect.

Use both a module and probes when your tests reach additional histories or can reveal a different failure through the same events, such as a failed database commit hidden by a simulated store.
A probe is written in your code's own language, and writes one JSON line for each event it observes in tests.
It writes nothing unless `SPEX_RECORDS` is set.
Every file whose code writes a line or works out what one holds is a probe, so a helper your tests call to cause an event and record it is one.
A probe is never part of the code the rule depends on, and no kept fault may change one.
The declaration names the probes and the command that runs your tests:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

A probe writes a start where a test makes the code fresh, a record for each event with its params and the effect the code gave, and an end in the test's tear-down, each line with its sequence and its place:

```json
{"spex":"start","seq":"1","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"1","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"record","seq":"1","n":2,"event":"take","params":{"who":"bob"},"effect":{"granted":false,"holder":"ann","waiting":["bob"]}}
{"spex":"end","seq":"1","n":3}
```

Each process writes a file of its own, `<pid>.jsonl`.
A test sequence opens with a case if its first records have the case's events and params in order.
Spex looks for forbidden cases this way on your code and on each fault's copy, even when a module also runs.
It checks the module's sequence for the case first.
The report then counts what TLC found of the records:

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
  …
  Kept fault grants-twice: caught at record 2 of the sequence "a second taker waits" (21977.jsonl, seq "1")
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: "a second taker waits" (21977.jsonl, seq "1")
  Passes
```

Your tests can take different paths with and without a fault.
On your code, a test that opens with a forbidden case can identify a violation, but no test has to open with it and a mismatch with that case adds no `Case failed` line.
A sequence that is not whole, a line that does not match the declaration, a permitted case no sequence opens with, and tests that end with another status than `0` each leave the result `Inconclusive`, unless a higher one was found.
The tests' records are what was tested: the result says nothing of a run your tests did not make.
The `guard` skill's `references/formats.md` gives a probe in JavaScript and in Python.
