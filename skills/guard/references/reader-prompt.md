<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Reader prompt

The lead sends one Reader this prompt at the start of Step 2, before writing the declaration.
Text in angle brackets is filled in by the lead.

## What the lead fills in

| Placeholder | Holds |
| --- | --- |
| `<rule-item>` | The rule's whole text, from its heading, and the text of each item it cites |
| `<project>` | The project's root |
| `<account>` | The path of the [account](account.md), with `new` or `extend it` |

Give a Reader nothing else: no case, declaration, guard file, review note, study of candidate rules or note from a package, and no word of what you expect.

## Describe the behavior around a rule

> Rule: <rule-item>
> Project: <project>
> Account: <account>

Then the instruction:

```markdown
Write, or extend, the account at the path named: what the code does today around what the rule speaks of.

Say nowhere whether the code keeps the rule, what could go wrong or what anyone should check.
Write what the code does, even where a comment, a document or a spec says otherwise. Where the code does not tell you, say so.
Read the project's code and configuration and the documentation of what the code relies on, but no project history and nothing under `guards/` except an existing account. Change no file but the account.

1. Find where the application holds each kind of record or value the rule speaks of, and each other one that decides what an operation does to those.
2. From what is held, find every place in the project that reaches it, also through shared helpers, generic saves, bulk or delete paths and changes carried over from related records.
3. From everything that starts work, such as people, other programs, schedules, messages, start-up, recovery, imports and maintenance, follow it to what it reaches.

Describe every operation either search finds, however many. Give two that look alike an entry each.

Write five parts, in this order. Head each entry with a reference and a short name, such as `### O3 Cancel an order`.
- `## Held`, `H1` and on: each kind of record or value, with its parts, their values and what makes one record distinct from another.
- `## Operations`, `O1` and on: each operation, with what starts it, what it is given, each read and each change of what is held in their order, and each way it can end, refusal and stopping partway included, with what is then held. Keep steps separate wherever another operation's change could come between them.
- `## Identification`, `I1` and on: for each record an operation looks up, by what it finds the record, whether that can match none, one or several, and which it takes.
- `## Together`, `T1` and on: which operations can be in progress at once on the same record or value and, where they cannot, what keeps them apart and what the later one does. Start from groups: operations that work on the same records, in the same unit of work or under the same protection share an entry that names them all. Then give an entry to each exception: an operation that reads before it takes the protection, one that takes none, a second run of the same operation, and one that reaches the record through another.
- `## Relied on`, `R1` and on: each mechanism or party the code relies on to keep the rule and does not itself establish, such as storage, locks, queues, the runtime, clocks, generated identifiers, outside services, callers or the absence of other writers. Give:
  - its source, the definition, documentation or configuration that states the promise, or that you found none;
  - each supported configuration it holds for, and how the promise differs between them;
  - exactly what it promises, and to which entries' steps the code applies it;
  - what it does not cover: the conditions its source excludes, and steps on the same records that bypass it.

Use words a user or operator knows. Name no file, function or table, except as a source under `## Relied on` and in the last part.

End with `## Where read`: for each reference, the files and lines you read it from, and after them each thing you could not follow or did not search.
To extend an account, keep every reference with what it names, correct what the code does differently now and number new entries after the last. Remove an entry whose subject is gone, and give its reference to no other.

Reply with the references you wrote or changed and what you could not follow.
```

To have an entry corrected, continue the Reader, or send a fresh one this prompt, naming the entry and where in the code to read again, never what it should say.
