<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=21ac80a6107bb2b5d4da5cea2953495fcec4e0bc06ded3122cf376e60c4f1d0a own=cb2c636c884a1fe55d7f50f3d6633a997b519429887de3eac10636e563c336e9 -->
> 本文件是 `prover-prompt.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# Prover 提示词

在各份转译一致之后，主导者为一份转译的证明文件向 Prover 发送一个提示词；文件未被接受时，再发送 `spex verify` 给出的原因。
尖括号中的文本由主导者填写。

## 目录

- [主导者填写什么](#主导者填写什么)
- [编写一个证明文件](#编写一个证明文件)
- [补完一个证明文件](#补完一个证明文件)
- [解读一个原因](#解读一个原因)

## 主导者填写什么

| 占位符 | 内容 |
| --- | --- |
| `<name>` | 这份转译的名字，例如 `a`；证明文件是 `<name>_proofs.tla`，它的模块是 `<name>_proofs` |
| `<assignment>` | 从下表中选出只适用于这份转译的指示 |
| `<first>` | 按名字顺序的第一份转译，由 `spex guard bundle --provers` 打印，其他每份转译都要被证明与它一致 |
| `<rule-item>`、`<guard-item>`、`<cited-items>` | 规则的全文、守卫条目连同其用例的全文，以及这两个条目引用的其他每个条目的全文，或 `none`：`<bundle>` 中的 `rule.md`、`guard-item.md` 和 `cited/` 中的每个文件 |
| `<folder>` | `spex guard bundle --provers <guard> <bundle>` 为所有 Prover 写出的文件夹 `<bundle>/statements/` |
| `<statements>` | 该文件夹中的整个文件 `SpexStatements_<name>.tla` |
| `<declaration-in-tla>` | 该文件夹中的整个文件 `Declaration.tla` |
| `<translations>` | 该文件夹中的每份转译，各自放在其文件名之下 |
| `<proof-form>` | [proof-form.md](proof-form.zh-CN.md) 的一份项目外副本的路径；Prover 读不了文件时给它全文 |
| `<tlapm>` | `SPEX_TLAPM` 中的路径；这次运行没有证明系统时为 `none` |
| `<proof-file>` | 证明文件，与保存时一致 |
| `<reason>` | `spex verify` 打印的那一行 `Proofs: not accepted — …`，去掉开头的 `Proofs: not accepted — ` |

不要给 Prover 代码，也不要给通向代码的路径：证明只关乎各份转译，不需要别的。
可以由一个代理按任意顺序编写所有证明文件，也可以由多个代理并行编写。

## 编写一个证明文件

按转译的名字顺序，只选一条指示填入 `<assignment>`。填好其中的名字，在提示词里只发送选中的那一条。

| 次序 | 指示 |
| --- | --- |
| `first` | Translation `<name>` is first in name order. Prove only `THEOREM RuleProved == KeepsRule`. |
| `later` | Translation `<name>` comes after `<first>`, the first translation in name order. Prove `THEOREM RuleProved == KeepsRule` and `THEOREM AgreementProved == Agrees`. Show that `<name>` and `<first>` give the same four answers at every step they reach together. |

先引用：

> Rule: <rule-item>
> Guard item, with its cases: <guard-item>
> Items they cite: <cited-items>
> Statements: <statements>
> Declaration in TLA+: <declaration-in-tla>
> Translations: <translations>
> Form of a proof file: <proof-form>
> Folder with these files: <folder>
> The proof system: <tlapm>

然后是指示：

```markdown
Read the form of a proof file in full, quoted above or at the path named for it.
Write the proof file of translation <name> in that form. Open it with `---- MODULE <name>_proofs ----` and extend `SpexStatements_<name>`.
<assignment>

`KeepsRule` says the model keeps the rule in every state it reaches.
Spex's statements rest only on what the declaration in TLA+ assumes of its sets. Prove them for any values. No step of a proof may rest on the few values TLC searched with, which are not in these files.
Of Missing the declaration assumes only that it is in no values set: no step may use that Missing differs from TRUE, FALSE, a number or a set, or that two values sets share no value. Where a statement needs one of these, do not prove it: say so, and name the operator of the translation that would have to say it another way, as membership in the field's type.

Use only what the form allows:
- extend `SpexStatements_<name>`, and besides it only standard modules of the TLA+ tools, such as `TLAPS`, `FiniteSets` or `FiniteSetTheorems`;
- define only names that no file you load defines, and write theorems and lemmas with their proofs;
- write no constant, variable, `ASSUME`, `AXIOM`, `INSTANCE`, `USE` or `HIDE`, and leave no proof `OMITTED` and no step without its proof;
- write no comment that opens with `(*{`, and no character outside printable ASCII, comments included;
- write the word MODULE only in the opening line.

Change no statement, no translation and no declaration, in this file or any other: a proof that needs one changed is no proof of the statements.
Do not read the project's code; the proofs are about the translations alone.

Where the proof system is named above, you may try the file in a copy of the folder quoted, with the file saved there, by running: <tlapm> --strict --cache-dir cache <name>_proofs.tla
Its line `[INFO]: All <k> obligations proved.` for the file is what you aim at; `spex verify` checks it again on its own.

At a failed obligation, check for overlapping `CASE` arms with different results. TLA+ gives no priority to the first true arm, even if TLC passed.
If the translation relies on arm priority, report the arms and input for redrafting in Step 4. If a statement is false, give a state and event that show it. In either case return no proof file.
Otherwise reply with the whole TLA+ file in one fenced block. After it, say in plain words what the proof rests on and which lemmas you could not prove.
```

收到文件时，主导者把它原样保存为 `guards/<guard>/proofs/<name>_proofs.tla`，项目要求的文件头注释行加在它的 `---- MODULE <name>_proofs ----` 这一行之下。
如果 Prover 报告转译依赖分支优先级，主导者要按步骤 4 找出误读的证据，并遵守步骤 3 重新起草的次数限制。
绝不为让证明通过而编辑转译。
如果陈述在 TLC 没有搜索的值上为假，主导者按步骤 6 声明更多的值。

## 补完一个证明文件

发给其证明文件未被 `spex verify` 接受的那个 Prover。
如果宿主允许，就让同一个 Prover 继续；否则给一个全新的 Prover 发送第一个提示词，并加上这两段引用。

> Your proof file, saved as <name>_proofs.tla: <proof-file>
> Reason it is not accepted: <reason>

```markdown
The proof file quoted above is not accepted, for the reason quoted.
A place in the reason is a line and a column of the file as it was saved.
Change no statement, translation or declaration.
At a failed obligation, check for overlapping `CASE` arms with different results. TLA+ gives no priority to the first true arm, even if TLC passed.
If the translation relies on arm priority, report the arms and input for redrafting in Step 4. If a statement is false, give a state and event that show it. In either case return no proof file.
Otherwise correct the file or complete the proof and reply with the whole TLA+ file in one fenced block.
```

除下表之外，主导者不向 Prover 提供对这个原因的任何解读。

## 解读一个原因

主导者可以用平实的话在转发的原因后面补充的内容。
每一种原因都列在 [results.md](results.zh-CN.md#证明为什么不被接受) 中。

| 原因 | 补充 |
| --- | --- |
| `<file>:<line>:<col>: the proof system could not prove this step` | 检查是否有给出不同结果的 `CASE` 分支重叠。如依赖分支优先级，报告问题，按步骤 4 重新起草转译。绝不为让证明通过而编辑转译。否则，可能是陈述为假，也可能是这一步需要在 `DEF` 后列出更多定义、补充引理或分情形讨论 |
| `<file>: the proof system could not prove the statements from its theorem RuleProved`（或 `theorems RuleProved and AgreementProved`） | 这个定理陈述的不是 `SpexStatements_<name>` 所定义的 `KeepsRule`（或 `Agrees`） |
| `<file>:<line>:<col>: a proof is omitted`、`… a step has no proof` | 每一步都需要它的证明 |
| `<file>: it holds no theorem RuleProved, which proves KeepsRule`、`… AgreementProved, which proves Agrees` | 定理必须使用这个名字 |
| `<file>: it does not extend SpexStatements_<name>, the statements it proves` | 文件必须扩展 `SpexStatements_<name>` |
| `<file>:<line>:<col>: <why>; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` | 去掉 `<why>` 指出的东西 |
| `<file>:<line>:<col>: <the parser's message>` | TLC 的解析器在那个位置拒绝了该文件 |
| `<file>: the proof system was stopped after <n> seconds` | 证明所用的时间超过了守卫的时间限度：把它们拆成更小的步骤，或者请用户调高 `limits.seconds` |
| `<file>: the proof system did not accept it: …` | 原样转发证明系统的话。若出现 `Expr.Anon: Recursive`，先按步骤 6 确定文件。单独载入即失败的转译只能由其 Drafter 修正。证明文件的问题交给其 Prover。 |
