<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=ff835d81788b4ebafeb9d00e3cc77205162e6731d3075dd0634799eb98d028bd own=aec5ded946814a71df94e6c94443ebfe2896d7b9af8637b8bbc969430b5feb7c -->
> 本文件是 `in-step.md` 的简体中文译本，供人阅读。代理使用的是原文件。

# 让守卫跟上变更

技能中[让守卫跟上变更](../SKILL.zh-CN.md#让守卫跟上变更)的具体做法。

`spex verify` 把每个守卫与它的检查记录 `guards/<guard>/checked.json` 相比较，找出自守卫上次被检查以来，改变的是它的代码、它的模型、两者，还是都没有。
如果代码改变了而模型没有，并且给了 `spex verify --revise`，`spex verify` 就先运行变量 `SPEX_AGENT` 指名的代理命令，并给它一段文字，指名守卫和它的规则，要求执行技能的这一部分。`SPEX_AGENT` 只指名命令：不加 `--revise` 时，不会调用任何代理。
用户也可以要求这样做。

若是 `spex verify` 启动了你，即使缺少某项功能也不要切换构建。若它没有 `spex guard bundle` 或 `spex guard read`，遵守下文的限制，提交已修订的内容并报告哪些工作尚待兼容的 CLI。
涉及共用文件时，按步骤 1 只读检查，报告其他受影响的守卫。只验证自己的守卫。

阅读变更后的代码，然后修订变更所要求的东西，仅此而已：

- 你可以修订声明、守卫文件中的用例各步、各份转译、证明、模块、探针和项目的测试。
- 如果模型必须改变，由全新的独立 Drafter 按步骤 3 重新起草各份转译，按步骤 5 检查代码，再按步骤 6 重新编写证明。
- 不改任何条目、任何规则所依赖代码的任何文件，也不改任何批准记录，无论是这个守卫的还是别的守卫的：`spex verify` 会在你之后发现每一处这样的改动，守卫于是不通过。
- 不改这个守卫中补丁仍能应用的留存缺陷。某个缺陷不再能应用时，用一个仍再现它所再现的每个禁止用例的缺陷替换它。没有缺陷再现某个禁止用例时，例如修复之后代码自身不再触发它，就添加一个。不改别的守卫的任何留存缺陷，不论它的补丁能否应用。
- 不改别的守卫的检查记录。
- 不从声明的 `sinks` 中删去任何汇点。只有当某个文件是汇点的测试时，才把它列入 `apart`，并在绑定的审查说明中写明原因，一并提交。
- 如果变更后的代码可能做出规则禁止的事，仍要修订模型，让它说出代码所做的事。既不改代码，也不改规则或用例，也不为了遵守规则而扭曲任何转译：把模型上或代码上的发现连同它的序列留给用户。规则仍被破坏时，不要让代理编写证明。
- 运行 `spex verify <guard>`，然后在项目中用 Git 提交你修订的东西，连同它留下的检查记录 `guards/<guard>/checked.json`。
  先检查 `spex verify --help` 是否列出 `--revise`；如果没有，报告 `spex --version` 的输出并停止。运行时不加 `--revise`，这样就不会调用代理，即使是用户请你让守卫跟上变更，也要这样做。
- 如果某个问题需要用户回答而没有人回答（例如是 `spex verify` 启动了你），不要猜测答案，也不要等待：提交你已修订的内容，并在输出中说明还有什么留给用户。

命令结束时，`spex verify` 检查它改了什么、是否提交了，然后按修订后的样子检查守卫。
守卫在那次运行中不通过：它的区块以 `Does not pass — brought in step: run again on the committed revision` 结束。
如果这次运行适合发布，即代理修订的每个文件都已提交、没有留下其他未提交的改动、没有代理改了它不得改的东西、也没有代理的命令失败，运行就以 `Guards were brought in step: run again on the committed revision.` 结束并以 `3` 退出；之后在那个提交上、不加 `--revise` 的一次运行会检查它。
否则，运行在 `Not fit to publish:` 之下指出哪里不适合，并以 `1` 退出：不要发布代理的提交。
不加 `--revise` 时，守卫按现状检查，并带有 `Not brought in step: --revise is not given.`
[results.zh-CN.md](results.zh-CN.md) 展示了这些行。
