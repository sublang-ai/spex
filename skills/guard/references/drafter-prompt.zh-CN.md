<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=4d0e709f46f126cb145e468e313b31f2788080e5cc3d8c9c743da8ced3b99817 own=1e1601702fc0d10a2870f578131a14139623febeb4158c9f690767ddf2b9c942 -->
> 本文件是 `drafter-prompt.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# Drafter 提示词

主导者在同一轮次中向每个 Drafter 发送相同的第一个提示词，其中带有它自己的一个名字。
尖括号中的文本由主导者填写。

## 目录

- [主导者填写什么](#主导者填写什么)
- [起草一份转译](#起草一份转译)
- [改正转译的形式](#改正转译的形式)

## 主导者填写什么

| 占位符 | 内容 |
| --- | --- |
| `<name>` | 这份转译的名字，也是它的文件的名字和它的起始行 `---- MODULE <name> ----` 给出的名字：`a`、`b`、`c` 等，每个 Drafter 各不相同 |
| `<bundle>` | 步骤 3 中 `spex guard bundle <guard> <bundle>` 写出的文件夹，其中有下列除 `<format>` 之外的每项输入 |
| `<rule-item>` | `rule.md`：规则的全文，从其标题开始 |
| `<guard-item>` | `guard-item.md`：守卫条目的全文，从其标题开始，连同每个用例 |
| `<cited-items>` | `cited/` 中的每个文件：这两个条目引用的其他每个条目的全文；文件包中没有这个文件夹时为 `none` |
| `<declaration>` | `declaration.yaml`：`binding.yaml` 的 `values` 和 `events`，连同其中的注释，不含该文件的其他内容 |
| `<code>` | **声明的代码**：文件包的 `code/` 中每个文件的全文，各在自己的路径下。Spex 在其中放入声明的 `code` 指名的文件，`code` 省略或为空时放入 `files` 指名的文件，不含探针 |
| `<declaration-in-tla>` | `Declaration.tla`：TLA+ 形式的声明，见 [formats.md](formats.zh-CN.md) |
| `<format>` | [translation-form.md](translation-form.zh-CN.md) 的一份副本的路径，副本单独放在项目外的一个文件夹中；Drafter 读不了文件时给它全文 |
| `<translation>` | 该 Drafter 的转译，与保存时一致 |
| `<cause>` | `spex verify` 打印的、指名这份转译的每一行 `Cannot be checked`，各自连同打印在它下面的行 |

不要给 Drafter 别的任何东西：不给其他代码，不给守卫文件，不给其他转译，也不透露你预期什么。
Drafter 是一个独立的代理：它仅依据条目、声明、TLA+ 形式的声明、转译的形式和声明的代码起草，看不到其他 Drafter 的成果。

## 起草一份转译

如果宿主支持，就用项目外的只读文件包给出输入：向每个 Drafter 指出同一个文件包中每个文件的路径，以代替其全文，并指出同一份格式副本的路径。否则，在提示词中直接给出全部输入，文件包中的每个文件和格式都给出全文。
绝不用摘要或节选代替，也不为适应篇幅而缩小 `code` 的范围。

> Rule: <rule-item>
> Guard item, with its cases: <guard-item>
> Items they cite: <cited-items>
> Declaration: <declaration>
> Declaration in TLA+: <declaration-in-tla>
> Format: <format>
> Code the rule depends on: <code>

然后是指示：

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

主导者把围栏中的文件原样保存为 `<name>.tla`，项目要求的文件头注释行加在它的 `---- MODULE <name> ----` 那一行之下。
Drafter 列出的各点是给主导者看的：如果两个 Drafter 的选择不同，`spex verify` 会打印出一个把它们的转译区分开的序列。

## 改正转译的形式

发给其转译无法被 `spex verify` 检查，或者其模型没有尽头的那个 Drafter。
如果宿主允许，就让同一个 Drafter 继续；否则给一个全新的 Drafter 发送第一个提示词，并加上这两段引用。
对于没有尽头的模型，`<cause>` 是说明 TLC 被停止的那一行，其后加上格式中的这句话：`The model must reach finitely many states at the declared values, or TLC does not end and is stopped at the time limit.`

> Your translation, saved as <name>.tla: <translation>
> Cause: <cause>

```markdown
The translation quoted above cannot be checked, for the cause quoted.
A place in the cause is a line and a column of the file as it was saved; a sequence under it is the events after which the cause was met.
Correct the file's form so that it says what you meant, and change nothing else.
Work from the cause alone: do not read another file of the project or another translation.
Reply with the whole TLA+ file in one fenced block.
```

主导者不向 Drafter 提供对这个原因的任何解读，也不提出自己的任何建议。
