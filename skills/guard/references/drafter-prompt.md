<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Drafter prompts

The lead sends every Drafter the same first prompt, in one turn, with a name of its own in it.
Text in angle brackets is filled in by the lead.

## Contents

- [What the lead fills in](#what-the-lead-fills-in)
- [Draft a translation](#draft-a-translation)
- [Correct a translation's form](#correct-a-translations-form)

## What the lead fills in

| Placeholder | Holds |
| --- | --- |
| `<name>` | The translation's name, which is its file's and the one its opening line, `---- MODULE <name> ----`, gives: `a`, `b`, `c` and so on, another for each Drafter |
| `<bundle>` | The folder `spex guard bundle <guard> <bundle>` wrote in Step 3, which holds every input below but `<format>` |
| `<rule-item>` | `rule.md`: the rule's whole text, from its heading |
| `<guard-item>` | `guard-item.md`: the guard item's whole text, from its heading, with every case |
| `<cited-items>` | Every file of `cited/`: the whole text of every other item those two cite, or `none` where the bundle has no such folder |
| `<declaration>` | `declaration.yaml`: the `values` and `events` of `binding.yaml` with their comments, and nothing else of that file |
| `<code>` | The **declared code**: every file under the bundle's `code/`, in full, each under its path. Spex puts there the files the declaration's `code` names, or its `files` where `code` is omitted or empty, without the probes |
| `<declaration-in-tla>` | `Declaration.tla`: the declaration in TLA+, as [formats.md](formats.md) says |
| `<format>` | The path of a copy of [translation-form.md](translation-form.md) in a folder of its own outside the project; its whole text where a Drafter cannot read files |
| `<translation>` | The Drafter's translation as it was saved |
| `<cause>` | Every `Cannot be checked` line `spex verify` printed that names this translation, each with the lines printed under it |

Give a Drafter nothing else: no other code, no guard file, no other translation, and no word of what you expect.
A Drafter is an independent agent: it drafts from the items, the declaration, the declaration in TLA+, the form of a translation and the declared code alone, and sees no other Drafter's work.

## Draft a translation

Where the host supports it, give the inputs in the read-only bundle outside the project: name every Drafter the path of each file in the same bundle in place of its text, and the path of the same copy of the format. Otherwise quote all the inputs inline, every file of the bundle and the format whole.
Never substitute summaries or excerpts or narrow `code` to fit.

> Rule: <rule-item>
> Guard item, with its cases: <guard-item>
> Items they cite: <cited-items>
> Declaration: <declaration>
> Declaration in TLA+: <declaration-in-tla>
> Format: <format>
> Code the rule depends on: <code>

Then the instruction:

```markdown
Draft one translation: one TLA+ file in the supplied format, opened by the line `---- MODULE <name> ----`.
A translation holds the rule, written in TLA+ clause by clause as its item reads, and the model, which says what the supplied code does at each event, as far as the rule depends on it.

Read every supplied input in full, inline or at the path named for it, including the format and every declared code file.
Work from these inputs alone. Do not consult files or tests outside these inputs, read project history or look for another translation.
Take what the rule requires from the items' words, and what each event gives from what the supplied code does, not from how you expect software to behave or from what the rule requires.
Use the cases to interpret the rule. Preserve what the code does even when that makes a case fail.
Where the items or the code leave something open, choose what you find most faithful to them and go on; do not ask.

Define the seven operators, under these names and with these parameters:
- `Start`, `Legal(s, e)`, `Effect(s, e)` and `After(s, e)`, the model: its starting state, when the event `e` can happen in the state `s` at all, the one effect the code gives there, and the state after it;
- `When(e)`, `While(s, e)` and `Shall(s, e, f)`, the rule, clause by clause as its item reads: its trigger, its conditions in the state before the event, and whether the effect `f` is what it requires.

Let the model say what the supplied code does, and the rule only what the supplied items say.
Say that an event is not legal only where it cannot happen in that state at all, never where the code declines to act: an event at which the rule can apply is legal wherever the rule's Where and While clauses can hold, whatever the code decided, or left out, before it, and its effect says whether the code acted. What the rule forbids belongs in `Shall`, never in `Legal`.
Write `Shall` to judge every declared effect of the event, not only the one your model gives.
Keep only the state needed for later steps. If the rule needs history the code forgets, track it separately and use it only to judge the rule. The model must reach finitely many states at the declared values.
Put the ID of the item, or the place in the code, a branch translates in a TLA+ comment above it.
Use only the declared sets, events, params and effect fields, under the names the declaration in TLA+ gives them.
Each set in the declaration in TLA+ is any set of values, not only the few the declaration lists, so speak of its values by these names alone.
A set is a type, not a list of who takes part: give the same answers whatever other values a set holds, and keep who or what takes part in the state, from the events that say so; never ask something of a whole set, as whether every one of its values has done something or whether an unused one is left.
Where a field may be `Missing`, ask that it holds a value of its set before you compare it with a value written out, as `e.who \in User /\ e.who = "alice"`: a proof cannot use that `Missing` differs from a string.
Where the items rely on an order among a set's values, use the declaration's `<Set>Before(x, y)`, that `x` comes before `y`, and `<Set>First(S)`, the member of a nonempty set `S` that comes first.
Never write `CHOOSE`: choose among values with `<Set>First`, so no answer rests on TLC's own order.
Make `CASE` arms disjoint and exhaustive for all inputs. TLA+ gives no priority to the first true arm. If overlapping arms give different results, TLC can pass while a proof that depends on the first result fails.
Use `[] OTHER ->` for a fallback. Where the code gives one condition priority over another, use nested `IF ... THEN ... ELSE`.
Avoid `RECURSIVE`. TLC can check a model that some TLAPM builds fail to load. Keep the full input domain when writing a nonrecursive definition.
Never write a prime, `ENABLED` or `UNCHANGED`: a translation speaks of the state it is given, never of the next.
State no theorem, lemma, constant, variable or assumption: a translation only defines operators.
Write the word MODULE only in the opening line, and use only printable ASCII characters, comments included.
Extend `Declaration` and, where you need them, `Naturals`, `Integers`, `FiniteSets` and `Sequences`, and nothing else.

Reply with the whole TLA+ file in one fenced block.
After it, list in plain words each point the items or the code left open and what you chose.
```

The lead saves the fenced file unchanged as `<name>.tla`, with any header comment lines the project requires under its line `---- MODULE <name> ----`.
The points a Drafter lists are for the lead to read: where two Drafters chose differently, `spex verify` will print a sequence that tells their translations apart.

## Correct a translation's form

Sent to the Drafter of a translation that `spex verify` cannot check, or whose model has no end.
Continue the same Drafter where the host allows it; otherwise send a fresh one the first prompt with these two quotes added.
For a model that has no end, `<cause>` is the line that says TLC was stopped and, after it, this sentence of the format: `The model must reach finitely many states at the declared values, or TLC does not end and is stopped at the time limit.`

> Your translation, saved as <name>.tla: <translation>
> Cause: <cause>

```markdown
The translation quoted above cannot be checked, for the cause quoted.
A place in the cause is a line and a column of the file as it was saved; a sequence under it is the events after which the cause was met.
Correct the file's form so that it says what you meant, and change nothing else.
Work from the cause alone: do not read another file of the project or another translation.
Reply with the whole TLA+ file in one fenced block.
```

The lead gives the Drafter no reading of the cause and no suggestion of its own.
