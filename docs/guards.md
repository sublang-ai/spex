<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Guards: protect critical behavior on every change

The behavior is specified in [guards](../specs/packages/guards.md), and
the `guard` skill's [SKILL.md](../skills/guard/SKILL.md) drafts a guard
with you.

A guard protects one behavior you cannot afford to break. A guard is a
test item that `spex verify` carries out, together with the files under
`guards/<its ID>/` that say how; other test items are carried out by
tests you write. Spex has no checking engine of its own for this: the
judging is done by TLA+ tools people already trust. TLC, the model
checker, checks a model of the rule at the values the guard declares;
the TLA+ proof system proves the rule on that model for any values; and
your code is then tested against the model, through a JavaScript module
that drives it or through probes that record what it does while your
own tests run, or through both. No agent and no language model takes part in a run and
nothing is drawn at random, so the same files, code and tool versions
give the same run wherever your code gives the same records, through
the module and in your tests, and your tests end the same way, unless a
tool reaches the time limit. It needs no app and no account.

The guard item cites one behavior item, the rule, and lists cases in
plain words, each marked permitted or forbidden: something the code does
and the rule allows, or something the code must never do. A permitted
case may show where the rule stops applying; what the code does there is
still tested as the case states it.

```markdown
#### environments-56

When `spex verify` checks installs into a project in which several packages provide a spec of one name, it shall find that the code keeps the rule that a standing copy keeps its path [[environments-55](#environments-55)] at every step it tries, reading the rule by these cases:

- permitted — a later arrival is blocked: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, both releases providing a `kit` spec; `zeta/kit`'s copy still stands and `acme/kit` alone is reported blocked;
- forbidden — a later arrival takes the path: the same two installs, ending with `acme/kit`'s copy standing and `zeta/kit` reported blocked;
- forbidden — the standing package is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and both packages reported blocked;
- forbidden — a package not selected is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and `acme/kit` and `mid/kit` reported blocked;
- permitted — a copy no longer selected leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` alone, each release providing a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked;
- permitted — a copy no longer provided leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, when only `acme/kit`'s release still provides a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked.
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

A guard is named by the ID of its guard item. Its items live in
`specs/` and its other files beside the code, all committed:

| Kept | Where |
| --- | --- |
| The rule, a behavior item, and the guard item with its cases | `specs/packages/<pkg>.md` |
| The guard file: its binding, its time limit and each case again as steps, each an event with its params and an effect | `guards/<guard>/guard.yaml` |
| The translations: each is the guard's items written in TLA+, one file holding the rule, clause by clause, and the model, which is what the items say each event gives | `guards/<guard>/translations/<name>.tla` |
| Each translation's proofs, which an agent writes and no person approves | `guards/<guard>/proofs/<name>_proofs.tla` |
| Each kept fault: a patch to files the binding copies that makes the code do what the rule forbids, which the guard must catch | `guards/<guard>/faults/` |
| The approval record | `guards/<guard>/approval.json` |
| A binding: its sets of values, each a mapping of a few declared values with, where the set is ordered, its order; the events it can cause in your code and the effects it can observe; and the JavaScript module that causes them, or the probes that record them, files of your tests in any language, with the command that runs your tests | `guards/bindings/<name>/`; each probe there or among the files the binding copies |
| The shared note explaining who performs each event and what the test observes | `guards/bindings/<name>/review.md` |

Every folder directly under `guards/` other than `bindings` is a guard.

## Commands

```sh
spex verify                    # check every guard under guards/
spex verify environments-56    # check the guards you name
spex verify --keep ../kept     # also leave every file TLC ran on
spex approve environments-56   # record your approval
```

## What `spex verify` needs

`spex verify` needs Java 11 or later, from `JAVA_HOME` or else the
`java` on your path; no other command does. It pins one TLC, TLC 2.19,
the `tla2tools.jar` of TLA+ tools v1.7.4. The first run downloads it
into the Spex home, `~/.spex` unless `SPEX_HOME` names another, and
keeps it only if its SHA-256 is the pinned one. Set `SPEX_TLC_JAR` to a
`tla2tools.jar` to use that file instead, as on a machine that cannot
reach the download; the report then says whether it is the pinned copy.
Without Java or the jar a guard is reported as `Cannot be checked`, with
what to install or set.

`spex verify` also needs the TLA+ proof system, TLAPM. Spex does not
download it: set `SPEX_TLAPM` to a `tlapm` executable, and the report
names its version and the solvers it runs. Without it the report reads
`Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`,
the result is `Inconclusive` and the guard does not pass;
the rest is still checked and your code is still tested.
Spex pins no release of TLAPM. Its maintainers publish a rolling build,
[1.6.0-pre](https://github.com/tlaplus/tlapm/releases/tag/1.6.0-pre),
for Linux on x86-64 (glibc 2.42 or later) and macOS on Apple silicon,
and the TLA+ community's own checks use it, so that is the one to take.
A result can change when that build is replaced; it names the version.

## What a run checks

Both commands read `specs/` and `guards/` at the top level of the Git
work tree, else in the current folder. `spex verify` writes nothing in
your project. For each guard it compares the items and files with the
approval record, and then:

Without your code, by TLC:

1. reads each translation alone, and prints every error of form with its
   file and, where it has one, its line and column;
2. checks that every translation allows each permitted case and forbids
   each forbidden case;
3. checks the translations side by side: at every step any of them
   reaches, they must answer alike on whether the event is legal, what
   it gives, whether the rule applies and which effects the rule
   forbids. A guard needs two translations or more for this: with one
   the run still goes on in full, the report says there is nothing to
   compare the translation with, and the guard does not pass;
4. checks the model of the first translation in name order: in every
   state the model reaches, for every legal event, the model's effect is
   one the binding declares and the rule does not forbid it. TLC ends
   only when no state is left, so this check is complete for that model
   and the declared values.

For any values, by the proof system:

5. checks each translation's proofs. Spex writes the statements: that
   the translation's model keeps the rule, `KeepsRule`, and, for every
   translation but the first, that it answers as the first does,
   `Agrees`. The proof file proves them as the theorems `RuleProved`
   and `AgreementProved`. It holds only printable ASCII characters,
   definitions of new names and theorems with their proofs, and no
   constant, variable, assumption or axiom of its own, so a proof rests
   only on what the declaration in TLA+ assumes of its sets, such as
   that an order is total. The proofs are accepted only where Spex's own
   reading of each file, TLC's parser and the proof system all agree,
   with every step proved and none left out. Proofs that are not
   accepted do not stop the tests on your code.

On a copy of the files the binding names, in a temporary folder, which
is testing:

6. through the module, where the binding has one, causes each permitted
   case's steps and compares each effect a step states, then causes
   every step of the model once: a fresh start, a shortest sequence to
   its state, then its event;
7. through the probes, where it has them, runs your tests with
   `SPEX_RECORDS` naming an empty folder, reads the lines the probes
   wrote there into sequences, finds each whole or not, and finds each
   permitted case at the opening of a sequence;
8. has TLC walk every sequence of records, the module's and the
   tests', from the model's start through the model, each no further
   than its first record that is not the model's: an effect the rule
   forbids, another effect, or an event the model does not find legal.
   The records after it are counted as not judged;
9. does 6 to 8 again on a copy with each kept fault, which is caught
   only where TLC finds a judged record whose effect the rule forbids.

A step is one event with its params and an effect: stated in a case,
given by the model, judged by the rule, observed on the code. An event
is legal where the event can happen in this state at all, as a refund
cannot before a charge. An event that is not legal is not tried on the
code; it is never a violation. The guard file sets one limit,
`limits.seconds`, which stops each run of a tool — TLC, TLC's parser or
the proof system — each of the binding's commands and its test
command, along with every process they started.

## Where translations differ

A translation is drafted from the items and the binding's declaration
alone, before its drafter sees your code, and two or more are drafted
independently. Where translations differ,
the report prints TLC's shortest sequence to the difference, with the
one question its last step puts and each translation's answer. That
sequence is not run on your code: the effects of its earlier steps are
the model's, on which the translations agree. You answer the one
question:

| Question | Your answer becomes |
| --- | --- |
| Is step n legal? | Legal: a permitted case that holds the step. Not legal: no case can show it, so the item is reworded |
| What must step n give? | You name the effect, and a permitted case states it. Where no item says it, the item is reworded too |
| Does the rule apply at step n? | It applies: a forbidden case that ends at the step. It does not: no case can show it, so the rule's item is reworded |
| Is this effect forbidden at step n? | Forbidden: a forbidden case. Permitted, and the model's effect: a permitted case. Permitted, and not the model's effect: no case can show it, so the rule's item is reworded |

Where a case can show your answer, the answer becomes a case; where
none can, the item is reworded to say it. Either way an item has
changed, and all the translations are then drafted again by fresh
drafters, from the changed items. No translation is edited to agree. Agreement shows that
the drafters read the items alike, not that the reading is right; the
cases and your approval carry that.

## A sample run

The following run checked this repository’s approved `environments-56` guard
with the proof system named by `SPEX_TLAPM`. The revision and tool
versions identify the run.

```text
Protect critical behavior on every change

environments-56 — checks the rule environments-55:
  While a package's copy stands at `specs/packages/<pkg>.md` [environments-41], with that package
  still selected and its release still providing the spec, when an install runs in a project's
  environment, the package manager shall leave that copy in place as that package's and report
  exactly the other selected packages whose releases provide a `<pkg>` spec as blocked at that path
  (DR-174).
  Approval: approved
  Cases, without the code: each of 3 translations allows the 3 permitted cases and forbids the 3 forbidden cases
  Translations against each other: 3 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 4 states, 256 steps; the rule applied at 48 steps
    TLC's own estimate of the chance it missed a state: 3.6E-15
  Proofs: accepted — the proof system f075721 proved, for any values, that each model keeps the rule and b and c agree with a
  On the code: 256 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 3 permitted cases went as their steps state
    454 records in 259 sequences: 454 matched, 0 not judged; the rule applied at 49; they reached 256 of the model's 256 steps
  Result: Model proved, code tested
    assumes: the translations say what the items say: checked by the cases, by their agreement and by a person's approval
             the declaration says what the rule is about, its sets as it states them: checked only by a person's approval
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system f075721 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 24.19.0, TLC 2.19 (the pinned copy), the proof system f075721 (SPEX_TLAPM), Java 21.0.12.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    revision d4f77be0, copied files sha256 419f58c812c5
    limits: 300 seconds for each run of a tool and each command
  Kept fault first-by-org: caught at step 2 of the permitted case "a later arrival is blocked"
    1. install selected={zeta/kit} providing={zeta/kit} -> standing=zeta/kit blocked={}
    2. install selected={acme/kit, zeta/kit} providing={acme/kit, zeta/kit}
       the model gives standing=zeta/kit blocked={acme/kit}
       the code gave   standing=acme/kit blocked={zeta/kit}
       forbidden by the rule
  Passes

1 of 1 guards pass.
```

Run without `SPEX_TLAPM`, the same guard reads
`Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable`,
its result is `Inconclusive` with that reason under it, the versions
line names `no proof system` and has no `its solvers:` line under it,
and the guard's block ends `Does not pass — the result is Inconclusive`.
The tests on the code and the kept fault go as above.

In this repository itself the guard is approved: the owner's approval is
committed as `guards/environments-56/approval.json`, so
`spex verify environments-56` here ends the guard's block `Passes`,
counts `1 of 1 guards pass.` and exits `0`, or, without a proof system,
ends it
`Does not pass — the result is Inconclusive` and exits `1`. A guard
with no approval record reads
`Approval: not approved — no approval record` instead, ends its block
`Does not pass — not approved`, or
`Does not pass — not approved; the result is Inconclusive` without a
proof system, counts `0 of 1 guards pass.` and exits `1`. The checks and
the result between those lines are as above.

## Results

A guard gets one result, the highest row found:

| Result | What it establishes |
| --- | --- |
| `Conflict in the items` | TLC found a sequence after which the items, as translated, require an effect the rule forbids. |
| `Violated on the code` | The code did what the rule forbids. The sequence that shows it is printed. |
| `Code differs from the model` | The code gave an effect the model does not give and the rule does not forbid. The rule was not seen broken, and the check cannot go on from there. |
| `Case failed` | A permitted case did not go on the code as its steps state. |
| `Inconclusive` | The check could not settle, as when time ran out, a case did not hold without your code, the translations differ, the rule applied at no step, a sequence did not repeat or was not whole, a permitted case was not seen, your tests failed, the binding failed, the translations judge a recorded sequence differently, or the proofs were not accepted. |
| `Model proved, code tested` | TLC checked every state the model reaches, complete for the declared values, and the model never gives an effect the rule forbids. The proofs were accepted, so the proof system proved, for any values, that each translation's model keeps the rule and that every other translation agrees with the first. On the code, every step of the model was caused once through the module, or every sequence your tests recorded was whole, every record was the model's, and every permitted case went as its steps state. |

## What a result assumes

Spex gives no one-word verdict on your code. `Model proved, code
tested` is two things. The model is proved: TLC checks it at the
declared values, and the proof system proves the rule on it for any
values. The code is tested: through the module every step of the model
is caused on your code once, nothing drawn at random; through the
probes your own tests choose what runs, and the report says how many of
the model's steps they reached. Spex does not explore your code's own
states, and your code can still break the rule in a run no test made.
The result rests on the `assumes` lines the report prints under it:

- the translations say what the items say, which the cases, the
  agreement of the translations and your approval check;
- the declaration says what the rule is about, with its sets as it
  states them, which only your approval checks;
- a proof rests on nothing beyond the declaration's assumptions, which
  Spex's own reading of the proof files checks;
- TLC and the proof system read a file alike, which is not checked;
  translations and proof files hold only printable ASCII, where the two
  are known to differ otherwise;
- the proof system and its solvers are sound, which is not checked: the
  report names each with its version;
- where the binding has probes and a `values` set with an order, values
  outside the declared ones are given to TLC in the declared order, by
  Spex's own sort: TLC checks only that no value stands twice;
- the module reports every event truly and in order, which each kept
  fault checks in part; for probes, the probes do, which each kept fault
  and each sequence being whole check in part;
- the tests reach the behavior that matters, which is not checked: the
  module tries each step of the model once, so code that keeps something
  the model does not could behave differently after a longer sequence;
  for probes alone, the result says how much of the model the records
  reached.

The translation says what the items mean; the cases you approved are
what tie it to the items' words. Where the same sequence gives another
effect when caused a second time through the module, the report says
so under the result, which is `Inconclusive` unless TLC found a record
that is not the model's.

Spex sees a project file loaded from outside the copy only in the main
thread of the check's process, not in worker threads, in processes
your code starts or in your tests. Where the binding fails, the cause names a file of the
copy by its path in the copy, so two runs print the same report.

## When a guard passes

A guard passes only when all of these hold:

- its approval is current;
- every translation allows each permitted case and forbids each
  forbidden case;
- it has two translations or more, and they agree;
- the result is `Model proved, code tested`;
- it has at least one kept fault, and every one is caught.

A guard with an error in its files, with no translation, or whose
guard item lacks a permitted or a forbidden case, is reported as
`Cannot be checked` and does not pass. `spex verify` exits `0` when
every guard it checked passes, `1` otherwise, and `130` when
interrupted, after it stops its processes and removes its temporary
folders.

## Keeping a run's files

`spex verify --keep <folder>` leaves, for each guard, the declaration
in TLA+ that Spex generates from the binding, the translations, the
TLA+ file and configuration of each run of TLC, TLC's output, the files
and output of each run of TLC's parser and the proof system on a proof
file, the exact command line of each run, and, where the binding has
probes, each file of lines your tests wrote, byte for byte, with
`sequences.txt`, which lists each sequence and whether it is whole.
TLC judges the records in runs of `records`, `records~2` and on, from a
generated `SpexRecords.tla` that holds each record as a TLA+ value, and
in `records@b` and on where another translation, `b`, judges them too.
Anyone can then run each step again
with the standard TLA+ tools, without Spex. The folder must lie outside
your project, whether or not Git ignores a folder inside it: a guard
copies the folders its binding names as they stand, and would test
kept output as code. If an earlier version left kept output in an
ignored folder of your project, move or remove it once. For a guard that has no translation
yet, the run needs no Java and leaves `spex-verify.txt` and the
declaration in TLA+, `Declaration.tla`, in `<folder>/<guard>/`, for the
drafters to write over.

## Approving a guard

`spex approve <guard>` prints the guard item's statement, the rule,
then each case with its steps, then the name of every other file and
item it records, and what changed since the last record. It then writes
`approval.json`, or leaves the file as it is where nothing changed. It
needs no Java. Commit the record, so an approval shows as a change in
review. After a change to an item, the
guard file, a translation, a kept fault or the binding, `spex verify`
names what changed and the guard cannot pass until you approve it again.
Changes to your code need no approval, nor do changes to your tests; a
change to a probe does.

Read the binding's `review.md` before approving. It identifies who
performs each event, which actions only prepare state, and where and
when the test reads an effect. It explains why that observation can
expose a breach and which relevant paths it misses. Reasons specific
to one guard appear under its name in the shared note. If a binding
has no note yet, the guard author adds it before the next approval of
any guard using it. Changing the note changes every such guard's
approval inputs.

## Drafting a guard

Draft a guard with the `guard` skill
(`npx skills add sublang-ai/spex --skill guard`), then ask your agent to
guard a behavior; an agent also writes the proofs. Where a proof is not
accepted, declare more values so that TLC searches further, or have the
proof completed; no statement, assumption or translation is changed to
make a proof pass.

## Probes

Choose an observation that can reveal a breach when the rule applies.
For a rule about the final contents of a file, a JavaScript module can
call the real interface and read the file after it returns. If a lock
must have only one holder throughout a call, reading the final holder
would miss a second grant that was undone before return. Use test-only
probes to record grants and releases in the order they take effect.
A kept fault that briefly grants the lock twice and restores the final
holder should leave a forbidden grant in the recorded sequence.

Use both a module and probes when ordinary tests add histories of
the same events and effects beyond the cases and steps the module drives.
TLC checks each sequence from its own start. A probe is written in your
code's own language and writes one JSON line for each event it observes
in tests. It writes nothing unless `SPEX_RECORDS` is set. Every
file whose code writes a line or works out what one holds is a probe,
so a helper your tests call to cause an event and record it is one, and
no kept fault may change a probe. The binding's declaration names them
and the command that runs your tests:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

A probe writes a start where a test makes the code fresh, a record for
each event with its params and the effect the code gave, and an end in
the test's tear-down, each line with its sequence and its place:

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

Each process writes a file of its own, `<pid>.jsonl`, in that folder.
With probes alone, a permitted case is seen in a sequence of your tests
that opens with the case's steps. The report then counts what TLC found of the records,
as in

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 40 steps
```

and names a violation or a difference at a record of a named sequence.
Where the translations judge a recorded sequence differently, the
report prints that sequence to the record at which they part, with
each translation's answer there, and marks the line of counts, and
that of the steps tested, `as translation <t> judges them`: the first
translation's alone.
A sequence that is not whole, a line the probe wrote that does not match
the declaration, a permitted case no sequence opens with, and tests that
end with another status than `0` each leave the result `Inconclusive`
unless a higher one was found, with the cause under it. The tests' records are what was tested: the
result says nothing of a run your tests did not make. The `guard`
skill's `references/formats.md` gives a probe in ten lines in
JavaScript and in Python.
