<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=d5cbd396901c21186ec487c430b8e8a16b17f63ea9a8803dc703d60c07f41d9f own=32e50c7037f5de0047f6017fb38fff8d8b0f0e7dfc7daed9631b4a7a9254aa50 -->
> 本文件是 `proofs.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# 让证明被写出来

技能[步骤 6](../SKILL.zh-CN.md#步骤-6让证明被写出来然后收尾) 中有关证明的部分。

让代理按任意顺序编写每个缺少的证明文件 `guards/<guard>/proofs/<name>_proofs.tla`。
证明文件证明 Spex 为它的转译生成的**陈述**。它的定理 `RuleProved` 证明 `KeepsRule`，即在模型到达的每个状态下，在规则适用的每个合法事件上，规则对模型的效果成立。对于按名字顺序除第一份之外的每份转译，它的定理 `AgreementProved` 证明 `Agrees`，即它给出与第一份相同的四个回答。
这些陈述只依赖 TLA+ 形式的声明对其集合所作的假定，所以证明的内容对任意值都成立。

1. 用项目之外的新文件夹或空文件夹运行一次 `spex guard bundle --provers <guard> <folder>`。之后 `<folder>/statements/` 中就有 `Declaration.tla`、每份转译和各自的 `SpexStatements_<name>.tla`，这次运行还会指出按名字顺序的第一份转译。即使没有证明文件、Java 或 TLAPM，无论检查记录中有什么，都能取得这些文件。不要为了取得陈述而创建占位文件或覆盖已有的证明。
2. 把 [prover-prompt.md](prover-prompt.zh-CN.md) 和 [proof-form.md](proof-form.zh-CN.md) 复制到项目外单独的一个文件夹中，不要打开它们。再给每个 Prover 新建一个它自己的空文件夹供它写入，同样在项目之外。对每个缺少的证明文件，把下面这条消息发给一个 Prover，不加别的任何东西：

   ```text
   Read <copies>/prover-prompt.md in full and do what it says.
   Your translation: <name>
   Prove: RuleProved
   Your inputs: <folder>
   The form of a proof file: <copies>/proof-form.md
   The proof system: <tlapm>
   Write it to: <its own folder>/<name>_proofs.tla
   ```

   这是给按名字顺序第一份转译的消息。对其他每一份，第三行是 `Prove: RuleProved, and AgreementProved with <first>`，其中指明第一份的名字。`<tlapm>` 是 `SPEX_TLAPM` 中的路径，没有时为 `none`。不要给 Prover 代码，也不要给通向代码的路径。可以由一个 Prover 编写所有证明文件，也可以由多个并行工作。如果 Prover 无法读取项目之外的文件，就在消息中按各自的路径直接给出 `<folder>` 中的每个文件，连同提示词和形式的全文。
3. 把写好的每个文件原样复制到 `guards/<guard>/proofs/<name>_proofs.tla`，项目要求的文件头加在它的 `---- MODULE <name>_proofs ----` 那一行之下。如果 Prover 没有给出证明而是报告了问题，按下文处理。
4. 如果证明没有变化，就阅读步骤 5 最后一次运行的 `Proofs:` 行；若显示 `Not run again:`，即使没有 TLAPM 也进入[收尾](../SKILL.zh-CN.md#收尾)。
   添加或更正证明后，运行 `spex verify <guard>`，并阅读它的 `Proofs:` 行。
   Spex 按名字顺序检查文件，遇到第一个失败就停止。

实际检查证明需要 TLAPM。如果运行报告没有证明系统，按[前提条件](../SKILL.zh-CN.md#前提条件)所述提议安装它，再次运行；或者报告证明尚未检查，停在这里，等证明系统可用后再继续。

`Proofs: accepted — the proof system <v> proved, for any values, …` 表示每个证明文件都被接受。
`Proofs: not accepted — <reason>` 说明 Spex 为何无法检查证明，或指出第一个未被接受的证明文件及其原因。
若找不到可用的证明系统，按[证明系统说明](results.zh-CN.md#证明为什么不被接受)在同一主机上检查可执行文件。
如果 TLC 的解析器因达到时间限度而被停止，该文件中的证明就还没有尝试过。请用户调高守卫文件中的 `limits.seconds`。
如果原因是 `the proof system did not accept it: …`、`TLC's parser ended with status <n>…`、`TLC's parser was ended before it finished…` 或 `what TLC's parser wrote of it cannot be read: …`，出问题的可能是工具而不是文件。先[查清是哪一个](results.zh-CN.md#证明为什么不被接受)，再把原因发给别人；工具出了故障就报告给用户。
如果原因是文件的形式有问题、文件缺少某个证明、证明系统无法证明某一步或某个陈述，或者证明到了时间限度，就把它转给该文件的 Prover。
把保存着的文件复制到它的 Prover 的文件夹中，并把下面几行发给这个 Prover。如果宿主无法让它继续，就给一个全新的 Prover 新建它自己的文件夹，并把这几行加到上面的消息中：

```text
Your proof file is not accepted. Complete it.
The file as it was saved: <its folder>/<name>_proofs.tla
Reason: <reason>
```

`<reason>` 是那一行去掉开头的 `Proofs: not accepted — `。不要加上你自己的任何解读：报告没有诊断失败的原因。
如果 Prover 无法读取项目之外的文件，第二行就用文件的全文代替它的路径。

若原先通过的证明步骤失败，区分报告中的超时与未能证明的步骤。仅凭其中任何一种现象都不能断定原因是机器负载。保存报告、工具版本以及保留下来的 `proofs-<n>/prove/<n>_proofs.tlapm`（如有）。
建议在正常负载下保持输入不变，用 `spex verify --full --output <fresh-folder> <guard>` 重新检查一次，指定项目外的新文件夹。
`Not run again:` 表示复用了记录。报告两次结果及失败步骤的变化。不要一直重试直到通过。

若 `proofs-<n>/prove/<n>_proofs.tlapm` 或 Prover 的运行中出现 `Expr.Anon: Recursive`，先查明哪个文件无法载入。
在 `statements/` 的临时副本中，用 TLAPM 单独载入每份可疑的转译，所用的小模块只扩展那份转译并证明 `THEOREM TestLoad == TRUE OBVIOUS`。
若单独载入某份转译就触发错误，只把它的载入错误转给其 Drafter，让它[修正形式](settling.zh-CN.md#转译的形式)。保留原意和完整的输入范围。
回到步骤 4 进行比较，按步骤 5 再次检查代码，并让代理重写受影响的证明。绝不为通过证明而更改转译。
若仅证明文件触发错误，发给其 Prover。若来源不明，报告失败，保持转译不变。

- 即使 TLC 的检查通过，也要在失败的证明义务处检查是否有给出不同结果的 `CASE` 分支重叠。如果转译依赖分支优先级，报告这些分支和输入，按步骤 4 找出误读的证据，并遵守步骤 3 重新起草的次数限制。
- 如果陈述在 TLC 没有搜索的值上为假，依据 Prover 给出的状态和事件，为它指出的集合声明更多的值，按该集合的顺序列出。回到步骤 4，让 TLC 搜索得更远，然后按步骤 5 再次检查代码。
- 如果证明缺了一步，让 Prover 补完整。
- 如果证明系统因达到时间限度而被停止，并且 Prover 说它的证明已经无法再加快，就请用户调高守卫文件中的 `limits.seconds`。

增加已声明的值不会改变 TLA+ 形式的声明，所以转译不必因此重新起草。
绝不要为了让证明通过而改变陈述、假定或转译，也绝不要为此减少已声明的值。

证明被接受后，进入[收尾](../SKILL.zh-CN.md#收尾)。
