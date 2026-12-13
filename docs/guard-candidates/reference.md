<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The ten rules most worth a guard

The reference list: the ten rules of this repository's specs that Claude Fable 5.2 and GPT-6.3 Astra, proposing independently over three rounds, agreed are the most valuable and critical to protect with a guard.
It was read from the tree at `45d28dd9`, after DR-255; `environments-55` and `environments-57` were already guarded and are not in it.
Both round-3 proposals name nine of these ten and `environments-7` (overtaken install) as the tenth; the owner then put `scaffold-23`, the agents' first alternate among project-file rules, in its place as the least critical of the `environments` rules.
They are listed by kind of harm, not by priority.
Each is one requirement, to be split out of its item where the item holds several.

| # | Item | The rule | Harm if it breaks |
| --- | --- | --- | --- |
| 1 | `environments-12` | Every call to a registry carries only that registry origin's own registry-purpose credential, or none; never a Space grant or another origin's token. | A credential disclosed to the wrong service |
| 2 | `storage-19` | A credential write or removal takes effect only while the stored pair still equals, in every field, the pair the writer read; a stale refresh, refusal or sign-out changes nothing. | A signed-out credential returns, or a fresh sign-in is erased |
| 3 | `environments-38` | An exact install asks only the registry its lock records, or an explicitly trusted mapping of it; never every signed-in service. | Private package names disclosed; a package taken from another source |
| 4 | `environments-7` (integrity) | No file whose bytes differ from the digest the lock records is installed; a stored file that no longer matches when copied fails the install. | Altered skills and playbooks installed as the locked release |
| 5 | `scaffold-23`, with `scaffold-11` | `spex scaffold --update` overwrites a seed file only while its content is a bundled version of that seed; a seed the person changed is left exactly as it is. | A person's own spec edits overwritten |
| 6 | `cli-9`, `environments-59` | A publication naming `<org>/<pkg>` never uploads a release whose manifest names another package. | The wrong package published under a trusted name |
| 7 | `environments-8` | A placement never changes or removes a skill folder the reader put there, under a placed name included. | A person's own skills destroyed |
| 8 | `guards-76`, with `guards-62` and `guards-63` | A guard's check record names as checked only the model files a run checked and proved, so a later run skips those steps for nothing else. | Every later run reports a rule proved that no run proved |
| 9 | `guards-71` | A forbidden case counts as reproduced by a kept fault only where a sequence on that fault's copy holds every field the case's steps state and the rule forbids the effect at its last step. | An approved case that nothing exercises is credited as protected |
| 10 | `guards-65`, with `guards-25` and `guards-27` | Where the agent's command that brings a guard in step changed code a rule depends on, a kept fault that still applied, an approved item or an approval record, the guard does not pass and the run is not fit to publish. | An agent authorizes its own change to what a person approved |

## First alternates

Rules both agents ranked next, for a list longer than ten: `environments-7` (an overtaken install replaces the installed tree only while the root, the lock and `spex.yaml` still stand as it read them; in the agreed ten until the owner's change), `guards-24` (a kept fault is caught only by a judged forbidden record), `environments-5` (a resolved lock satisfies every requirement), `environments-47` (fresh authorization before an upload), `git-host-31` (registry and Space credentials at one origin kept apart).

## What decided the list

- **Loss**: irreversible and silent losses first — a disclosed credential, an unintended publication, a person's files destroyed, a false statement that a rule is protected.
- **Tests miss it**: stale answers, overtaken operations, bookkeeping across several runs, and several code paths to one effect.
- **Guard fit**: a small model of events with one forbidden effect, real code that a module or the existing fixtures can drive, and one small believable defect to keep as the fault.
- **A last barrier**: a rule ranks higher where no other check stands behind it.
- **Not a guard's work**: a stateless predicate, text parsing, filesystem identity, or an effect that happens in an outside service, however much it protects.
- **Spread**: the ten cover every kind of harm before any kind takes a further rule, and two rules on one mechanism both stay only where each can break while the other holds.
