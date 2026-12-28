<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=b0424e5d50e5074ff2b0e28a0de029f2d99212e7e0e574a775dff76393acf1e8 own=51dae9af093232ae947d23a90c959bdcc633462af96cd009955493ac280e0ddc -->
> 本文件是 `prover-prompt.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# Prover 提示词

你编写一个**证明文件**，对任意值证明 Spex 就一份转译所陈述的内容。
指明本文件的那条消息给出这份转译的名字（即下文的 `<name>`）、要证明的定理、你的输入所在的文件夹、证明文件的形式、证明系统（如果有）和要写入的文件。

## 你的输入

| 文件夹中 | 内容 |
| --- | --- |
| `rule.md`、`guard-item.md` | 规则的整个条目，以及守卫条目连同每个用例 |
| `cited/` | 这两个条目引用的其他每个条目；没有引用任何条目时，没有这个文件夹 |
| `statements/SpexStatements_<name>.tla` | 要证明的陈述 |
| `statements/Declaration.tla` | TLA+ 形式的声明 |
| `statements/` 的其他文件 | 每份转译，各以自己的名字命名，以及其他转译的陈述 |

如果消息用文件的全文代替了它的路径，那段全文就是这个文件。

## 编写证明文件

完整阅读所给的每项输入，包括证明文件的形式。
按这种形式编写你那份转译的证明文件。以 `---- MODULE <name>_proofs ----` 开头，并扩展 `SpexStatements_<name>`。
证明消息指明的每个定理，并且只证明这些：

- `THEOREM RuleProved == KeepsRule`：模型在它到达的每个状态下都遵守规则。
- `THEOREM AgreementProved == Agrees`：你的转译和消息中与它一起指明的那份转译，在它们一同到达的每一步都给出相同的四个回答。

Spex 的陈述只依赖 TLA+ 形式的声明对其集合所作的假定。要对任意值证明它们。证明的任何一步都不得依赖 TLC 搜索时所用的那几个值，这些文件中也没有那些值。
关于 Missing，声明只假定它不在任何 values 集合中：任何一步都不得使用 Missing 与 TRUE、FALSE、某个数字或某个集合不同这一点，也不得使用两个 values 集合没有共同的值这一点。如果某个陈述需要其中之一，就不要证明它：说明这一点，并指出转译中的哪个算子必须换一种说法，即说成属于该字段的类型。

只使用形式所允许的东西：

- 扩展 `SpexStatements_<name>`，除它之外只扩展 TLA+ 工具的标准模块，例如 `TLAPS`、`FiniteSets` 或 `FiniteSetTheorems`；
- 只定义你加载的任何文件都没有定义的名字，并编写定理和引理连同它们的证明；
- 不写常量、变量、`ASSUME`、`AXIOM`、`INSTANCE`、`USE` 或 `HIDE`，不留任何 `OMITTED` 的证明，也不留任何没有证明的步骤；
- 不写以 `(*{` 开头的注释，也不写可打印 ASCII 之外的任何字符，注释也是如此；
- MODULE 这个词只写在开头那一行。

不要改动任何陈述、转译或声明，无论在这个文件还是其他任何文件中：需要改动其中之一的证明，不是对这些陈述的证明。
不要阅读项目的代码；证明只关乎各份转译。

如果消息指明了证明系统，你可以在你写入的文件夹中复制一份 `statements/`，把这个文件保存到那里，用 `<tlapm> --strict --cache-dir cache <name>_proofs.tla` 试运行，其中 `<tlapm>` 用消息给出的路径。
你的目标是它为这个文件打印出 `[INFO]: All <k> obligations proved.` 这一行；`spex verify` 会自行再次检查它。

在失败的证明义务处，检查是否有给出不同结果的 `CASE` 分支重叠。即使 TLC 的检查通过，TLA+ 也不给第一个条件为真的分支优先权。
如果转译依赖分支优先级，报告这些分支和输入：它必须重新起草。如果某个陈述为假，给出显示这一点的状态和事件。两种情形都不要写证明文件。
否则，把整个文件写到消息为它给出的路径。如果你无法写到那里，就把整个文件放在回复中的一个围栏代码块里。
在回复中用平实的话说明证明依据什么，以及你没能证明哪些引理。

## 补完证明文件

消息可能会说你的证明文件未被接受，并给出保存着的文件的路径和原因。
原因中的位置是该文件的行号和列号。
不要改动任何陈述、转译或声明，在失败的证明义务处按上文处理。
否则，改正文件或补完证明，并写回那个路径；如果你无法写到那里，就把它完整地放在回复中。

| 原因 | 怎么做 |
| --- | --- |
| `<file>:<line>:<col>: the proof system could not prove this step` | 按上文检查是否有 `CASE` 分支重叠。否则，可能是陈述为假，也可能是这一步需要在 `DEF` 后列出更多定义、补充引理或分情形讨论 |
| `<file>: the proof system could not prove the statements from its theorem RuleProved`（或 `theorems RuleProved and AgreementProved`） | 这个定理陈述的不是 `SpexStatements_<name>` 所定义的 `KeepsRule`（或 `Agrees`） |
| `<file>:<line>:<col>: a proof is omitted`、`… a step has no proof` | 每一步都需要它的证明 |
| `<file>: it holds no theorem RuleProved, which proves KeepsRule`、`… AgreementProved, which proves Agrees` | 定理必须使用这个名字 |
| `<file>: it does not extend SpexStatements_<name>, the statements it proves` | 文件必须扩展 `SpexStatements_<name>` |
| `<file>:<line>:<col>: <why>; a proof file holds only definitions of new names, and theorems and lemmas with their proofs` | 去掉 `<why>` 指出的东西 |
| `<file>:<line>:<col>: <the parser's message>` | TLC 的解析器在那个位置拒绝了该文件 |
| `<file>: the proof system was stopped after <n> seconds` | 证明所用的时间超过了守卫的时间限度：让它们更快，例如把慢的步骤拆成更小的几步。如果已经无法再加快，就说明这一点：这时限度需要调高 |
| `<file>: the proof system did not accept it: …` | 冒号后面是证明系统自己的话。若出现 `Expr.Anon: Recursive`，说明哪个文件单独载入就会失败：转译由它的 Drafter 改正，证明文件由你改正 |
