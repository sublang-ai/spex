<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=1c161dea10a327024feb925bd49e4592a03a77990f54680a6e519316c8293f16 own=299d7e53a366a6b126820054959449b2bd5ca3d5f64cf335294d341d87123b93 -->
> 本文件是 `reader-prompt.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# Reader 提示词

主导者在步骤 2 开始时、编写声明之前，把这个提示词发给一个 Reader。
尖括号中的文本由主导者填写。

## 主导者填写什么

| 占位符 | 内容 |
| --- | --- |
| `<rule-item>` | 规则的全文，从其标题开始，以及它引用的每个条目的全文 |
| `<project>` | 项目的根目录 |
| `<account>` | [行为描述](account.zh-CN.md)的路径，并注明 `new` 或 `extend it` |

不要给 Reader 别的任何东西：不给用例、声明、守卫文件、审查说明、对候选规则的研究或包中的笔记，也不透露你预期什么。

## 描述规则周围的行为

> Rule: <rule-item>
> Project: <project>
> Account: <account>

然后是指示：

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

要改正某个描述项时，让原来的 Reader 继续，或把这个提示词发给一个全新的 Reader，指名该描述项以及要在代码中重读的位置，绝不说它应当写什么。
