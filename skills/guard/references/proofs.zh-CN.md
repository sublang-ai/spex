<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=a983adfe0fb3cf6fb4fd2a0532d027e5cdc2942dd11c7febcb3509887ed3e21f own=a49093c162c8f9eccc7629a80d51a7d95b67b3febf3a7a5634905cd3a981fb6f -->
> 本文件是 `proofs.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# 让证明被写出来

技能[步骤 6](../SKILL.zh-CN.md#步骤-6让证明被写出来然后收尾) 中有关证明的部分。

让代理按任意顺序编写每个缺少的证明文件 `guards/<guard>/proofs/<name>_proofs.tla`。
证明文件证明 Spex 为它的转译生成的**陈述**：`KeepsRule`，即在模型到达的每个状态下，在规则适用的每个合法事件上，规则对模型的效果成立；对于按名字顺序除第一份之外的每份转译，还有 `Agrees`，即它给出与第一份相同的四个回答。
告诉每个 Prover 它的转译按名字顺序是否排在第一。对第一份，只要求用 `RuleProved` 证明 `KeepsRule`。对其余每一份，要求证明 `RuleProved` 和 `AgreementProved`，并指明 `Agrees` 要与之比较的第一份转译的名字。
这些陈述只依赖 TLA+ 形式的声明对其集合所作的假定，所以证明的内容对任意值都成立。
证明文件的形式和这些陈述见交给每个 Prover 的 [proof-form.zh-CN.md](proof-form.zh-CN.md)。

1. 用项目之外的新文件夹或空文件夹运行一次 `spex guard bundle --provers <guard> <folder>`。之后 `<folder>/statements/` 中就有 `Declaration.tla`、每份转译和各自的 `SpexStatements_<name>.tla`，这次运行还会指出按名字顺序的第一份转译。即使没有证明文件、Java 或 TLAPM，无论检查记录中有什么，都能取得这些文件。不要为了取得陈述而创建占位文件或覆盖已有的证明。
2. 对每个缺少的证明文件，从同一个文件夹取材，填好 [prover-prompt.zh-CN.md](prover-prompt.zh-CN.md) 中的提示词，发给 Prover。多个 Prover 可以并行工作。如果 Prover 没有给出证明而是报告了问题，按下文处理。把收到的证明文件原样保存，项目要求的文件头加在它的 `---- MODULE <name>_proofs ----` 那一行之下。
3. 如果证明没有变化，就阅读步骤 5 最后一次运行的 `Proofs:` 行；若显示 `Not run again:`，即使没有 TLAPM 也进入[收尾](../SKILL.zh-CN.md#收尾)。
   添加或更正证明后，运行 `spex verify <guard>`，并阅读它的 `Proofs:` 行。
   Spex 按名字顺序检查文件，遇到第一个失败就停止。

实际检查证明需要 TLAPM。如果运行报告没有证明系统，按[前提条件](../SKILL.zh-CN.md#前提条件)所述提议安装它，再次运行；或者报告证明尚未检查，停在这里，等证明系统可用后再继续。

`Proofs: accepted — the proof system <v> proved, for any values, …` 表示每个证明文件都被接受。
`Proofs: not accepted — <reason>` 说明 Spex 为何无法检查证明，或指出第一个未被接受的证明文件及其原因。
若找不到可用的证明系统，按[证明系统说明](results.zh-CN.md#证明为什么不被接受)在同一主机上检查可执行文件。
如果原因与文件的形式有关，就把它转给该文件的 Prover 去改正。
如果证明系统无法证明某一步，就把原因转给 Prover。报告没有诊断失败的原因。

若原先通过的证明步骤失败，区分报告中的超时与未能证明的步骤。仅凭其中任何一种现象都不能断定原因是机器负载。保存报告、工具版本以及保留下来的 `proofs-<n>/prove/<n>_proofs.tlapm`（如有）。
建议在正常负载下保持输入不变，用 `spex verify --full --output <fresh-folder> <guard>` 重新检查一次，指定项目外的新文件夹。
`Not run again:` 表示复用了记录。报告两次结果及失败步骤的变化。不要一直重试直到通过。

若 `proofs-<n>/prove/<n>_proofs.tlapm` 或 Prover 的运行中出现 `Expr.Anon: Recursive`，先查明哪个文件无法载入。
在 `statements/` 的临时副本中，用 TLAPM 单独载入每份可疑的转译，所用的小模块只扩展那份转译并证明 `THEOREM TestLoad == TRUE OBVIOUS`。
若单独载入某份转译就触发错误，只把它的载入错误转给其 Drafter 修正形式。保留原意和完整的输入范围。
回到步骤 4 进行比较，按步骤 5 再次检查代码，并让代理重写受影响的证明。绝不为通过证明而更改转译。
若仅证明文件触发错误，发给其 Prover。若来源不明，报告失败，保持转译不变。

- 即使 TLC 的检查通过，也要在失败的证明义务处检查是否有给出不同结果的 `CASE` 分支重叠。如果转译依赖分支优先级，报告这些分支和输入，按步骤 4 找出误读的证据，并遵守步骤 3 重新起草的次数限制。
- 如果陈述在 TLC 没有搜索的值上为假，依据 Prover 给出的状态和事件，为它指出的集合声明更多的值，按该集合的顺序列出。回到步骤 4，让 TLC 搜索得更远，然后按步骤 5 再次检查代码。
- 如果证明缺了一步，让 Prover 补完整。

增加已声明的值不会改变 TLA+ 形式的声明，所以转译不必因此重新起草。
绝不要为了让证明通过而改变陈述、假定或转译，也绝不要为此减少已声明的值。

证明被接受后，进入[收尾](../SKILL.zh-CN.md#收尾)。
