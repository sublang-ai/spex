<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-268: A Program Reads a Guard's Report as Data

## Status

Accepted (2026-12-23).
Amends [DR-244](244-a-guard-is-checked-on-the-implementation.md), [DR-252](252-a-guard-is-kept-beside-the-code.md).

## Context

`spex verify` told what it found in one form, the report a person reads ([DR-243](243-guards-protect-critical-behavior-on-every-change.md)).
The script of the `guard-history` skill ([DR-267](267-a-guard-is-checked-against-past-defects.md)) took results, causes and sequences out of that text with some sixty patterns.
Rewording a line could break the script, and no check of the CLI said so.
Some facts it needed stood only inside a sentence, and one in neither text nor data: whether TLC was stopped on a kept fault's records after the fault was caught.
The option that named the folder the script needs, `--keep`, did not say what it is for.

## Decision

- The printed report is for people, and its wording is no interface: no program this repository ships takes a fact from it.
- A program reads a guard's **report file**, `report.json` [[guards-97](../packages/guards.md#guards-97)].
- `spex verify --output <folder>` leaves it, beside the files of the run's tools [[guards-41](../packages/guards.md#guards-41)]. `--output` replaces `--keep`, which gets no alias.
- The data goes to a file in that folder and not to standard output, a library call or a variable: its reader needs the kept records the file points into, the report stays on standard output for the person, and one file for each guard is there whole or not at all.
- What a program acts on is a word, a number, a name or a sequence of steps under a key of its own. What it only shows is `text`, in the report's words.
- The file holds what its readers read and the verdict. A key is added when a reader needs it.
- Its verdict is the one the report prints and the exit status follows.
- A run makes each guard's folder anew before it checks the first guard, so that no earlier result is taken for a later one, and a run that cannot write a report file it was asked for fails.
- No run reads a report file: an earlier run decides nothing in a later one but through the check record ([DR-260](260-a-guard-keeps-a-record-of-what-was-checked.md)).
- The form has a number, which stays while every reader can go on [[guards-99](../packages/guards.md#guards-99)]. Raising it is a breaking release ([DR-255](255-two-repositories-spex-and-spex-ide.md)).
- `guard-history` requires a CLI with `--output` and has no reader for an older one.

## Consequences

- The report's words can change without breaking a tool.
- Dropping `--keep` is a breaking release, and the guards whose approved items name the option are approved again.
- Copies of the `guard` and `guard-history` skills from before this change do not work with a CLI that has it, nor the new ones with an older CLI: the two are updated together.
