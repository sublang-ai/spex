<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=41eba8c67c05cb16dcb299e2da44b0aeb98392705c944dd7afeb9e272d6a2c89 own=900fdf4ebd2a247c37c0800855b66644a5ca397edac01c8980c99a0d51b63f5f -->
> 本文件是 `results.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# 阅读报告

`spex verify` 报告中每一行的含义，以及接下来该做什么。
贯穿全文的规则：绝不为了通过而削弱用例、转译、证明的陈述或声明的值，绝不为迁就代码而改动规则或用例，也绝不为贴合代码而改动转译。

本文件中的每一份报告都是真实输出，来自同一个虚构的守卫：`lock-9`，它守卫的是一把由一个用户持有、其他用户等待的锁，有 `a` 和 `b` 两份转译及它们的证明文件，绑定为 `lock`，由它的模块驱动这把锁。
绑定有探针时，守卫是 `lock-10`：同样的条目和文件，经由项目的测试、在绑定 `lock-tests` 上检查。
[formats.md](formats.zh-CN.md) 给出了它的条目、它的声明、转译 `a`、那两个证明文件，以及有探针的绑定。
区块被截短时，显示的是它连续打印出的若干行。

## 目录

- [一次运行做什么](#一次运行做什么)
- [守卫区块中的各行](#守卫区块中的各行)
- [无法被检查的守卫](#无法被检查的守卫)
- [用例检查为什么失败](#用例检查为什么失败)
- [区分序列](#区分序列)
- [证明为什么不被接受](#证明为什么不被接受)
- [各种结果](#各种结果)
- [Rule broken on the model](#rule-broken-on-the-model)
- [Violated on the code](#violated-on-the-code)
- [Code differs from the model](#code-differs-from-the-model)
- [Case failed](#case-failed)
- [结果为什么是 Inconclusive](#结果为什么是-inconclusive)
- [通过的结果依赖什么](#通过的结果依赖什么)
- [留存缺陷与禁止用例](#留存缺陷与禁止用例)
- [守卫为什么不通过](#守卫为什么不通过)
- [检查记录](#检查记录)
- [跟上变更的守卫](#跟上变更的守卫)
- [保留工具运行过的东西](#保留工具运行过的东西)
- [命令如何结束](#命令如何结束)
- [spex approve 打印什么](#spex-approve-打印什么)
- [spex guard bundle 写出什么](#spex-guard-bundle-写出什么)

## 一次运行做什么

`spex verify` 按名字顺序检查每一个守卫；`spex verify <guard>…` 检查被指名的那些。
名字顺序按码元比较，所以 `environments-100` 排在 `environments-56` 之前。
它不调用语言模型，不随机抽取任何东西，除了每个守卫的检查记录（见[检查记录](#检查记录)）之外也不在项目中写入任何东西：只要代码经由模块和在项目的测试中给出相同的记录，并且这些测试以同样方式结束，相同的文件、证明文件、代码和版本就给出相同的运行，除非某个工具达到时间限制。
只有给了 `--revise`，并且某个守卫的检查记录与它的模型相符、与它的代码不符时，它才为那个守卫调用代理，运行 `SPEX_AGENT` 指名的命令（见[跟上变更的守卫](#跟上变更的守卫)）。
单有 `SPEX_AGENT` 不会要求任何事。
它需要 Java 11 或更高版本，取自 `JAVA_HOME`，否则取路径上的 `java`，还需要它锁定的那一个 TLC，即 TLC 2.19；第一次运行会把它下载到 Spex 主目录，并检查其摘要。
如果 `SPEX_TLC_JAR` 指名了一个 `tla2tools.jar`，就使用那一个。
检查证明需要 TLA+ 证明系统，即 `SPEX_TLAPM` 指向的 `tlapm` 可执行文件。

不用代码，对每个守卫进行：

1. **形式。** 每份转译被单独读取，既按它的文本，也由 TLC 的解析器读取。每份转译的每个错误都会打印出来，在没有错误之前不检查别的。
2. **用例。** TLC 检查每份转译都允许每个允许的用例并禁止每个禁止的用例，并且在每份转译之下，规则都在某个允许用例的某一步适用。
3. **转译之间。** TLC 在已声明的值上把所有转译并排检查：在它们之中任何一份到达的每一步上，它们必须给出同样的四个回答，按这个顺序比较：事件是否合法、模型的效果是什么、规则是否适用、某个效果是否被禁止，最后一项针对每一种已声明的效果。守卫需要两份或更多转译：单独一份没有可比较的对象，这时守卫不通过。
4. **在模型上。** TLC 在已声明的值上检查名字顺序中第一份转译的模型：在模型到达的每个状态下，对每个合法的事件，模型的效果都是一种已声明的效果，并且规则不禁止它。只有在没有状态剩下时 TLC 才结束，所以对这个模型和已声明的值而言，这项检查是完整的。

当 Spex 复用[检查记录](#检查记录)中的模型检查和证明结果时，会跳过上面的第 1 到第 4 项和下面的第 9 项，无需 TLAPM。
TLC 运行一次，列出模型的各步，供代码对照测试。
留存缺陷也取自记录时，它跳过下面的第 8 项。代码本身始终要验证。

在代码的一份副本上（这一步对照模型验证代码），在前四项都成立时进行。第 4 项发现规则在模型上被破坏，或第 2 项有用例失败时，只要用例检查已经做完、各份转译一致或只有一份，并且规则在模型的某一步适用，也会进行：

5. **经由模块**，在绑定有模块时，Spex 引发每个用例的各步。它比较每个写明的效果字段，判断用例是否失败。禁止用例的最后一步除外，这一步由 TLC 判定观察到的效果。然后从全新的起点出发，经由最短序列到达相应状态，把模型的每一步各引发一次。
6. **经由探针**，在绑定有探针时：在副本中运行项目的测试，`SPEX_RECORDS` 指名一个空文件夹，测试写下的行被读成序列，每个序列判为完整或不完整。只有探针时，Spex 在测试序列的开头寻找每个允许的用例，并比较它写明的效果字段。两者并用时，由模块覆盖允许用例。即使有模块，Spex 也在测试序列的开头寻找禁止用例。对项目自身的代码，这只用于指明违规。没有相应的开头或字段不符都不会增添失败项。
7. **记录。** TLC 让每个序列（模块的和测试的）从模型的起点出发，走过第一份转译的模型，每个序列都不越过它第一条不匹配的记录：一个规则禁止的效果、一个不是模型效果的效果，或者一个模型认为不合法的事件。它之后的记录计为 `not judged`。
8. **留存缺陷。** 在带有每个留存缺陷的副本上再次运行第 5 到 7 项。Spex 把这份副本上的违规与项目自身代码上的违规逐一比对，判断[抓住了哪些缺陷、它们再现了哪些用例](#留存缺陷与禁止用例)。

最后检查证明：

9. **证明。** 前四项成立，并且代码没有破坏规则、没有与模型不同、也没有用例失败时，如果没有可用的证明系统，Spex 会报告原因。否则，它按名字顺序检查每份转译的证明文件，以确认每个模型都遵守规则，并且其他每份转译都与第一份一致，对任意值都如此。第一个未被接受的证明文件会结束这项检查，并给出它的原因。给出 `--full`，或 `--revise` 让守卫跟上变更而检查记录原本就含有这个模型时，无论代码做了什么，它都检查证明。

**一步**是一个事件及其参数和一个效果：在用例中写明，由模型给出，由规则评判，在代码上被观察到。
**模型的一步**是模型的一个状态下的一个合法事件。
一条**记录**是代码完成的一个事件，带着它的参数和代码给出的效果，由模块返回或由探针写下；一个记录**序列**从一个全新的起点开始。
一份转译**允许**一个允许的用例，是指每一步都合法，它的模型给出这一步写明的每个效果字段，并且没有哪一步被禁止。
它**禁止**一个禁止的用例，是指最后一步之前的各步都是如此，而在最后一步规则适用，有某种已声明的效果与写明的字段一致，并且每一种这样的效果都被禁止。
事件**合法**，是指这个事件在这个状态下根本可能发生，正如没有扣费就不可能退款。
不合法的事件不是模型的一步；它绝不算违反。如果用例写明了这样的事件，Spex 仍可能在代码上引发它，它的记录是与模型的差异。

这是那个虚构守卫一次通过的运行的报告：

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, copied files sha256 c73ec52bafd3
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Passes

1 of 1 guards pass.
```

它的修订行显示 `no Git revision`，因为这个虚构的项目不是 Git 仓库。
它的 `Check record:` 一行说明这次运行写入了守卫的检查记录，留给用户提交（见[检查记录](#检查记录)）。
`451dd89` 是这台机器上的 `tlapm` 打印的版本；别的构建会打印它自己的版本。
用例之下那一行计数说明 TLC 对每条记录的发现：模块的 55 个序列（模型的每一步一个，每个用例一个，禁止用例也在其中）含有 156 条记录。

`lock-10` 一次通过的运行，它的绑定只有探针：

```text
Protect critical behavior on every change

lock-10 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Approval: approved
  Check record: written, commit guards/lock-10/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
  Result: Rule proved, code validated
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice
             the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole
             the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, copied files sha256 1f9160a8350d
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at record 2 of the sequence "a second taker waits" (17542.jsonl, seq "1")
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: "a second taker waits" (17542.jsonl, seq "1")
  Passes

1 of 1 guards pass.
```

测试写下了 3 个序列，每个测试一个，到达了模型 52 步中的 8 步：这一行说明测试到达模型的多少部分，而对没有测试做过的运行什么也不说。
`17542.jsonl` 是测试进程的文件，以它的进程号命名，每次运行都不同。
在留存缺陷的副本上，允许用例“a second taker waits”的测试以禁止用例的两次取锁开头，而代码准许了第二次：那个序列再现了禁止用例。
绑定同时有模块和探针时，第一行是模块的，测试的那一行位于用例那一行之下，计数涵盖全部记录：

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    the project's tests ran with the probes on: 3 sequences of records, each whole
    165 records in 58 sequences: 165 matched, 0 not judged; the rule applied at 79; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

`lock-9` 在没有证明系统时的运行，从它的 `Proofs:` 一行到结尾：

```text
  Proofs: not accepted — no proof system: set SPEX_TLAPM to a tlapm executable
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Inconclusive
    the proofs were not accepted: no proof system: set SPEX_TLAPM to a tlapm executable
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), no proof system, Java 21.0.13.1
    no Git revision, copied files sha256 c73ec52bafd3
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
```

## 守卫区块中的各行

| 行 | 含义 | 接下来做什么 |
| --- | --- | --- |
| `<guard> — checks the rule <item>:` | 守卫和规则，即它的守卫条目引用的那个行为条目 | 无 |
| 它下面的各行 | 规则的语句，每个链接都打印成它的文字，所以引用显示为 `[lock-4]` | 无 |
| `Revised by the agent:`、`Brought in step: nothing revised.`、`Not brought in step: --revise is not given.`、`Not brought in step again: the change already revises the guard.` | 对于代码与检查记录所存不符的守卫 | 见[跟上变更的守卫](#跟上变更的守卫) |
| `Cannot be checked — <cause>` | 有东西无法加载或无法读取，这个守卫的其他检查都没有运行。区块只有守卫的名字、在代理的命令为它运行过时代理的那些行，以及这些行 | 见[无法被检查的守卫](#无法被检查的守卫) |
| `Approval: approved` | 守卫条目、规则以及两者引用的每个条目，都与批准记录所存的一致 | 无需操作 |
| `Approval: not approved — changed: …; added: …; gone: …` | 所列条目与记录不同 | 与用户一起审查每一处所列的变化。从步骤 3 起重新起草，按步骤 5 检查代码，然后按步骤 6 处理证明和批准 |
| `Approval: not approved — no approval record` | 没有批准记录 | 完成起草，然后按步骤 6 处理 |
| `Approval: not approved — the agent wrote the approval record` | 让守卫跟上变更的代理写了它的批准记录，而这只有用户的同意才能做 | 让守卫跟上变更的代理绝不能批准。把批准留给用户 |
| `Approval: not approved — <path>: <cause>` | 批准记录无法按 `spex approve` 的写法读取，例如合并冲突之后 | 像第一次批准那样审阅守卫，然后询问用户；`spex approve <guard>` 会替换这份记录 |
| `The person reviewing the rule and cases can run spex approve <guard> if they agree.` | 打印在每个 `not approved` 之下，写给用户 | 这不是用户的同意；绝不要因为这一行就运行 `spex approve` |
| `Check record: written, commit guards/<guard>/checked.json` | 这次运行写入了守卫的检查记录，它与原先那里的不同 | 见[检查记录](#检查记录) |
| `Check record: removed, commit the removal of guards/<guard>/checked.json` | 记录存有这次运行没有确立的部分，并且不再存有任何部分 | 见[检查记录](#检查记录) |
| `Check record: <action> — guards/<guard>/checked.json. The previous record covered this model. Review why the proofs were not accepted and rerun spex verify --full <guard> before committing.` | 只剩 `code` 时 `<action>` 是 `written`，没有剩余部分时是 `removed`。Spex 未接受同一模型的证明 | 查看 `Proofs:` 行上的原因。如果没有可用的证明系统，先用 `SPEX_TLAPM` 指定可用的 TLAPM，再重新检查 |
| `Check record: cannot be read — guards/<guard>/checked.json: <cause>` | 记录不是 `spex verify` 写入的形式（例如合并冲突之后），所以这次运行没有从中取用任何东西 | 无需操作：这次运行确立某个部分时会重新写入它。见[检查记录](#检查记录) |
| `Check record: not written — <cause>` | 记录无法写入。结果不因此改变 | 修好原因所指的东西，再运行一次 |
| `Not run again: the model check and the proofs, as the check record holds them.` | 代替从 `Cases, without the code:` 到 `Proofs:` 的四行：模型与记录所存的一致 | 见[检查记录](#检查记录) |
| `Not run again: the kept faults, as the check record holds them.` | 位于版本各行之后，代替 `Kept fault` 各行，以及现有代码没有做出的每个禁止用例的 `Forbidden case` 一行：模型、代码、绑定文件夹、探针和留存缺陷都与记录所存的一致，所以没有试验任何留存缺陷 | 见[检查记录](#检查记录) |
| `Cases, without the code: each of <m> translations allows the <p> permitted cases and forbids the <f> forbidden cases` | 每份转译都允许每个允许的用例并禁止每个禁止的用例。只有一份转译时，这一行以 `the translation allows` 开头 | 无 |
| `Cases, without the code: <n> cases, <m> translations, <k> failures` | 每个失败之后跟着一行 | 见[用例检查为什么失败](#用例检查为什么失败) |
| `Cases, without the code: not checked — TLC was stopped after <n> seconds while it evaluated the cases` | 超时 | 见[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| `Translations against each other: <m> translations, in agreement at every step TLC reached` | 有两份或更多转译时打印：在声明的值下，它们中任何一份所能到达的任何状态里，TLC 都没有找到它们的回答不同的一步 | 无需操作。一致只说明各个 Drafter 对条目和代码的理解相同，不说明理解正确：这要靠用例、用户的批准和对照模型接受验证的代码 |
| `Translations against each other: 1 translation, nothing to compare it with` | 守卫只有一份转译。它仍会被完整地检查和验证，但不通过 | 按步骤 3 检查能否重新起草 |
| `Translations against each other: <m> translations, they differ at step <k> of this sequence` | 后面跟着 TLC 找到的通向不同之处的最短序列，以及它最后一步提出的问题和每份转译的回答 | 见[区分序列](#区分序列) |
| `Translations against each other: <m> translations, not compared — TLC was stopped after <n> seconds` | 超时 | 见[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| `On the model: TLC <v> checked every state the model of translation <name> reaches: <n> states, <n> steps; the rule applied at <n> steps` | TLC 结束时没有状态剩下：在每个状态下，对每个合法的事件，模型的效果都是已声明的效果，并且规则不禁止它 | 规则只在很少几步适用，说明检查得很单薄：与用户一起看看已声明的值 |
| `TLC's own estimate of the chance it missed a state: <x>` | TLC 自己给出的数字，随每一次完整的检查打印：它把两个不同的状态当成同一个的可能性 | 无 |
| `On the model: Rule broken on the model — …` | 说明代码做什么的模型给出了一个规则禁止的效果 | 见 [Rule broken on the model](#rule-broken-on-the-model) |
| `On the model: not checked — TLC was stopped after <n> seconds` | 超时 | 见[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| `Proofs: accepted — the proof system <v> proved, for any values, that each model keeps the rule and <b> agrees with <a>` | 每个证明文件都被接受了：每个模型都遵守规则，并且第一份之后的每份转译都与第一份一致，对任意值都如此。只有一份转译时，这一行以 `that the model keeps the rule` 结尾；转译更多时，以 `and <b>, <c> and <d> agree with <a>` 结尾 | 无 |
| `Proofs: not accepted — <reason>` | Spex 无法检查证明或未接受某个证明文件的原因 | 见[证明为什么不被接受](#证明为什么不被接受) |
| `Proofs: not checked — <why>` | 证明之前的检查没有全部成立，所以没有检查任何证明。`<why>` 是其中第一项未成立的检查。如果是 `the rule is broken on the model` 或 `the check of cases without the code failed`，Spex 仍可能验证代码。`<why>` 还可能是 `the rule is violated on the code`、`the code differs from the model` 或 `a case failed on the code`：代码或模型将要改变，所以这个模型的证明先等一等 | 看这个原因所指的那一行 |
| `On the code: <n> steps tested, each after a shortest sequence from a fresh start: each gave the model's effect` | 模型的每一步都在副本上引发了一次，观察到的效果每次都等于模型的效果。模型只有一步时，这一行是 `1 step tested, after a shortest sequence from a fresh start: it gave the model's effect` | 无 |
| `On the code: <n> steps tested, …: <a> gave the model's effect, <b> an effect the rule forbids, <c> another effect, <d> not reached` | 有些不是这样。如果某一步所在序列中更早的一条记录已经不匹配，这一步就没有被到达。如果 TLC 在判定记录时被停止或内存不足，没能到达那些步，这一行以 `, <e> not judged` 结尾。各项计数加起来等于被测试的步数 | 看结果 |
| `On the code: the project's tests ran with the probes on: <s> sequences of records, each whole` | 绑定只有探针：测试在副本中运行，写下了 `<s>` 个序列，每个都完整。只有一个时为 `1 sequence of records, whole`，有些不完整时为 `<s> sequences of records, <w> whole`，一个也没写时为 `no sequence of records` | 不是每个都完整时，见[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| 用例那一行之下的 `the project's tests ran with the probes on: …` | 绑定同时有模块和探针：措辞与上一行相同 | 同上 |
| `On the code: <m> of <n> steps tested` | 副本的进程没有走完每一步 | 看 `Result:` 之下的原因 |
| `the <p> permitted cases went as their steps state`、`<m> of <p> permitted cases went as their steps state` | 代码经由模块做出了多少个允许的用例。只有在引发了某个用例时才打印这一行，所以绑定在任何事件之前就失败时不打印 | 少于全部时，见 [Case failed](#case-failed) |
| `the <p> permitted cases each opened a sequence and went as their steps state`、`<m> of <p> permitted cases opened a sequence and went as their steps state` | 只有探针时：有多少个允许的用例是测试的某个序列的开头，并在那里按它的各步所述进行 | 少于全部时，见 [Case failed](#case-failed) 和[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| `<r> records in <q> sequences: <a> matched, <b> not judged; the rule applied at <c>; they reached <d> of the model's <e> steps` | TLC 对每条记录（模块的和测试的）的发现：每条都匹配，即在合法事件上的模型效果。`<b>` 计数某个序列被截断之后的记录。规则在 `<c>` 条记录上适用。匹配的记录在声明的值下到达了模型的 `<d>` 步 | 测试到达的步数很少时，告诉用户：测试到达模型的这么多部分，代码在此之外没有接受验证 |
| `<r> records in <q> sequences: <a> matched, <f> gave an effect the rule forbids, <g> not the model's, <b> not judged; …` | 有记录不匹配时打印。`<f>` 是效果被规则禁止的记录，`<g>` 是效果不是模型的效果、或事件被模型认为不合法的记录；四项计数加起来等于 `<r>` | 看结果 |
| `…; <h> matched beyond the declared values` | 出现在两种写法的末尾：有 `<h>` 条匹配的记录位于已声明值之外的值上，所以模型的任何一步都不包含它们 | 无 |
| `<r> records in <q> sequences, as translation <t> judges them: …` | 两种写法之一，出现在另一份转译对某个序列判定不同、在该序列中规则适用的记录数不同或没有判定某个序列时，`On the code: <n> steps tested, …` 一行也在冒号前这样写：计数只是第一份转译的，所以其中的 `<f> gave an effect the rule forbids` 并不是所有转译共同的发现 | 看 `Result:` 下的原因 |
| `On the code: not validated — <why>` | 不涉及代码的检查没有全部成立，所以没有制作副本 | 见原因所指的那一行 |
| `On the code: not validated` | 绑定失败，或在副本的进程启动之前超时：没有模块也没有探针、没有 `files`、副本无法制作，或某个命令失败或被停止 | 见 `Result:` 之下的原因 |
| `Result: <result>` | 守卫的那一个结果，即找到的最靠上的一行 | 见[各种结果](#各种结果) |
| `assumes: …` 及其下各行 | 每个结果所依赖的东西，每行一项：共七项；绑定有探针且某个 `values` 集合带有顺序时为八项；模型检查和证明取自检查记录时再多一项，留存缺陷也取自记录时其后再多一项 | 逐项告诉用户：见[通过的结果依赖什么](#通过的结果依赖什么) |
| `Spex …, Node …, TLC … (the pinned copy), the proof system … (SPEX_TLAPM), Java …` | 这次运行使用的版本。如果 `SPEX_TLC_JAR` 指名的 jar 摘要不同，则是 `not the pinned copy`；如果这次运行没有证明系统，则是 `no proof system` | 对于另一个 jar，告诉用户：这个结果出自一个 Spex 没有锁定的 TLC |
| `its solvers: …` | 证明系统指名的求解器，各带版本，或者 `it names none`。只在这次运行有证明系统时打印 | 无 |
| `revision <commit> [with changes], copied files sha256 <digest>` | 接受验证的代码：Git 提交；某个复制的文件，或其中的链接在项目别处所指向的东西，与该提交不同时带 `with changes`；以及所复制文件的摘要的前 12 个十六进制数字。没有 Git 时，这一行以 `no Git revision` 开头；没有制作副本时，以 `no files copied` 结尾 | 无需操作 |
| `limits: <n> seconds for each run of a tool and each command` | 守卫文件的时间限度 | 无 |
| `Kept fault <name>: caught at step <k> of …`、`caught at record <k> of the sequence <name>` | 下方的序列显示这份副本上第一处项目自身代码中未见的违规，最后一步列出模型的效果和观察到的效果 | 无 |
| `Kept fault <name>: not tried — <reason>`、`not caught — <reason>` | 守卫没有抓住那个缺陷 | 见[留存缺陷与禁止用例](#留存缺陷与禁止用例) |
| `Forbidden case "<label>": the code as it stands does this` | 项目自身的代码产生了禁止的效果。下方列出第一个这样的序列 | 见 [Violated on the code](#violated-on-the-code) |
| `Forbidden case "<label>": reproduced by kept fault <name>`，其下是序列 | 某个留存缺陷让代码做了该用例说绝不能发生的事 | 无需操作 |
| `Forbidden case "<label>": reproduced by no kept fault` | 没有留存缺陷让代码做到这一点 | 见[留存缺陷与禁止用例](#留存缺陷与禁止用例) |
| `Passes` | 守卫通过 | 无 |
| `Does not pass — <reasons>` | 每一个成立的原因 | 见[守卫为什么不通过](#守卫为什么不通过) |

打印出的序列中的一步写作 `<n>. <event> <param>=<value> … -> <field>=<value> …`：事件，它的参数，然后是一个效果。
测试写下的序列命名为 `"<test>" (<file>, seq "<seq>")`，即序列开头所写的测试名；没有测试名时为 `(<file>, seq "<seq>")`；模块引发的序列命名为 `the module, …`。
它是哪一个效果取决于所在位置：在区分序列和模型上是模型的效果，在代码上的序列中是观测到的效果，在 `spex approve` 打印的内容中是写明的效果。
没有效果可显示的一步没有 `->`。
集合打印为 `{a, b}`，缺失值打印为 `none`。
字符串照原样打印；在可能被读成别的东西时，则按 JSON 的写法加引号打印：它为空、含有空格或 `,{}<>=:"` 之一，或者读起来像 `true`、`false`、`none` 或一个数字。
计数为一时，报告写 `case`、`translation`、`failure`、`state`、`step`、`record`、`sequence` 和 `second`。

## 无法被检查的守卫

区块只有守卫的名字、在代理的命令为它运行过时代理的那些行，以及每个原因一行 `Cannot be checked`。
如果 TLC 是在某个位置遇到这个原因的，原因之下会有一条说明和若干步。
无法被检查的守卫不通过，它也不是一个结果：关于条目或代码什么都没有发现。

两份转译各有形式错误，在一次运行中都打印出来：

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:22:28: CHOOSE is not for a translation: choose among values with <Values>First, by the order the binding declares, so no answer rests on TLC's own order
  Cannot be checked — guards/lock-9/translations/b.tla:7:1: Was expecting "==== or more Module body" Encountered "Holder" at line 7, column 1 and token ">>"
```

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:4:1: THEOREM is not for a translation: a translation states no theorem
```

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:32:29: it holds the character U+2014: a translation holds only printable ASCII characters and line ends, which TLC and the proof system read alike
```

一个 TLC 无法求值的表达式，连同到达它的序列：这里是对空集求 `UserFirst`，而它在 TLA+ 形式的声明中的定义用到了 `CHOOSE`：

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla:20:22: Attempted to compute the value of an expression of form CHOOSE x \in S: P, but no element of S satisfied P.
    TLC met it on the model, after this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
```

一个不属于已声明效果的效果：

```text
lock-9
  Cannot be checked — guards/lock-9/translations/a.tla: the model gives leave an effect the declaration does not hold: {holder: none, queue: 5}
    TLC met it on the model, at step 2 of this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
      2. leave who=ann
```

| 原因 | 含义 | 接下来做什么 |
| --- | --- | --- |
| `guards/<guard>/translations/<name>.tla:<line>:<col>: <message>`，或没有行号的同样内容 | 转译的形式：它不能含有的一个词或撇号、一个不是可打印 ASCII 的字符、出现在不该出现之处的 `MODULE` 这个词、缺少的或参数个数不对的算子、TLC 的解析器拒绝的文本、它不能加载的文件、TLC 无法求值的表达式、没有尽头地调用自己的定义，或者声明中没有的效果 | 把整行连同它下面的说明和各步转给该转译的 Drafter，让它仅凭这个原因改正形式。绝不要自己改正转译 |
| `guards/<guard>/translations/<name>.tla: a translation's name is …`、`'<name>' is the name of a file TLC or Spex loads; pick another`、`'<name>' is the name of a proof file; pick another` | 文件的名字 | 给文件改名，并让它的 Drafter 把它的 `---- MODULE <name> ----` 行改成同样的名字 |
| `guards/<guard>/translations: no translation; a guard needs two or more` | 还没有保存任何转译，或者每一份都已移走 | 技能的步骤 3 |
| `guards/<guard>/translations/<name>.tla: TLC was stopped after <n> seconds while it read the file` | 解析这个文件时超时 | 再运行一次；如果重复出现，把它转给 Drafter |
| `guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; …`、`<path>: only <name>_proofs.tla files are kept in this folder` | `proofs/` 中某个不是转译证明文件的文件 | 删除它或给它改名；证明文件以它所证明的转译命名 |
| `guards/<guard>/guard.yaml: <cause>`、`guards/bindings/<binding>/binding.yaml: <cause>`、某个条目或某个补丁 | 某个文件或条目无法加载 | 改正被指出的东西。对于没有对应项的用例、不对应任何用例的项或写了两次的用例，让守卫文件和条目中的标签一致。改动声明的集合或事件（已声明的值除外）就意味着重新起草转译 |
| `guards/bindings/<binding>/binding.yaml: code: '<path>' is not among the files a run copies` | `code` 之下的某个路径不在 `files` 的任何路径之下 | 在 `code` 之下只指名运行所复制的文件 |
| `binding.yaml: sinks: <path> holds '<sink>' outside the code the rule depends on — list it under code, or under apart` | 某个被复制的文件既不是规则所依赖的代码、不是探针、不在 `guards/` 之下，也不在 `apart` 之下，却含有某个汇点的文本，无论在代码、注释、字符串还是非文本的字节中。指名的是按排序的第一个这样的文件，以及它含有的、在 `sinks` 中排在最前的汇点 | 规则依赖该文件时，把它列入 `code`。它是汇点的测试时，把它列入 `apart`，并在绑定的审查说明中写明原因。绝不为了消除这个错误而删去汇点 |
| `binding.yaml: sinks: <path>: <what the system said>` | 搜索汇点时某个被复制的文件无法读取 | 修复系统所指出的问题 |
| `guards/<guard>/faults/<name>.patch: <path> is not among the code the rule depends on` | 某个留存缺陷改动了声明的 `code` 之外的文件 | 留存缺陷只改动规则所依赖的代码：修改补丁；或者，在规则确实依赖那个文件时，把它加进 `code` |
| `<guard item>: the list entry '<line>' starts with <word> and is not written as a case: …` | 守卫条目的某个列表项以 `permitted` 或 `forbidden` 开头（不论大小写），或者以 `允许` 或 `禁止` 开头且后面紧跟的不是汉字，却不是用例的形式，读者会把它当作一个 `spex verify` 并不检查的用例 | 按这一行给出的形式把它写成用例，或者改写它，让它以别的方式开头 |
| `guards/bindings/<binding>/binding.yaml: probes: …`、`tests: …`、`guards/<guard>/faults/<name>.patch: <path> is a probe of the binding; …` | 某个探针没有被复制或不是文件，有 `probes` 而没有 `tests` 或者相反，或者某个留存缺陷改动了探针 | 按这一行所说改正声明；留存缺陷改变的是代码，绝不是探针 |
| `guards/bindings/<binding>/binding.yaml: the declaration in TLA+ does not parse: <message>` | Spex 自己生成的文件被拒绝了 | 把它连同消息报告给用户：这是 Spex 的错误，不是守卫的错误 |
| `TLC finds record <k> of the sequence <name> outside the declaration in TLA+, which Spex read as inside it` | Spex 交给 TLC 的一条记录不在 TLA+ 形式的声明之内 | 报告给用户：这是 Spex 的错误，不是守卫的错误 |
| `an error Spex did not expect: <message>` | Spex 自己检查这一个守卫时出的错误。其他守卫照样被检查 | 连同消息报告给用户：这是 Spex 的错误，不是守卫的错误 |
| `Java was not found: …`、`Java <version> is too old: …` | `spex verify` 运行 TLC，而 TLC 需要 Java 11 或更高版本 | 按[前提条件](prerequisites.zh-CN.md#安装)所述提议安装一个，或把 `JAVA_HOME` 设为一个 |
| `SPEX_TLC_JAR names <value>, which is no file — …` | 这个变量指名的不是文件 | 把它设为一个 `tla2tools.jar`，或取消它 |
| `TLC 2.19 could not be downloaded from <url>: <cause> — …`、`what <url> gave is not TLC 2.19: …`、`TLC 2.19 could not be kept at <path>: …` | 无法取得锁定的 TLC | 请用户下载这一行指名的文件，按这一行给出的值核对它的 sha256，并把 `SPEX_TLC_JAR` 设为它 |
| `Java ended with status <n> before TLC started: <Java's words>`、`Java was ended before TLC started` | Java 运行了，TLC 却没有。如果这一行接着写 `— SPEX_TLC_JAR names <jar>, which is not the pinned tla2tools.jar`，原因很可能就是那个文件 | 把 `SPEX_TLC_JAR` 设为一个 `tla2tools.jar`，或取消它，让 Spex 下载 TLC。否则把 Java 的话展示给用户 |
| `TLC ended with status <n> <doing>`、`TLC was ended <doing>`、`TLC could not start: <cause>` | TLC 的某次运行以 Spex 读不懂的方式结束。如果有 TLC 的话，否则有 Java 的话，它们跟在冒号之后 | 带上 `--output` 再运行一次（见[保留工具运行过的东西](#保留工具运行过的东西)），并把 TLC 自己的输出展示给用户 |
| `TLC's parser could not start: <cause>`、`Java ended before TLC's parser started` | 无法在某个证明文件上运行 TLC 的解析器 | 带上 `--output` 再运行一次，并把 Java 打印的内容展示给用户 |
| `TLC's table of the model's steps cannot be read: <cause>` | TLC 检查了模型，而 Spex 读不了它写下的各步的表；对于 `it is too large, <n> bytes`，是模型的步数太多 | 表太大时，与用户一起声明更少的值。否则带上 `--output` 再运行一次，并展示给用户 |

无法取得的证明系统，以及被 Spex、TLC 的解析器或证明系统拒绝的证明文件，都不会让守卫无法被检查：它的证明只是不被接受（见[证明为什么不被接受](#证明为什么不被接受)）。
原因之下的说明讲的是 TLC 在哪里遇到它：`on the model`、`comparing the translations`、在某个指名的用例中，或 `judging the records of this sequence`，并带有在它之前的序列。
下面没有任何步的说明，例如 `TLC met it on the model`，表示 TLC 没有打印序列。
把说明和序列连同原因一起交给 Drafter：它们说明是哪个状态到达了那个表达式。

## 用例检查为什么失败

即使用例失败或转译不一致，也先处理 [Rule broken on the model](#rule-broken-on-the-model)。
核查用例的各步是否与它的文字相符，不符就改正各步。
再核查转译在失败的那一步对代码和条目的解读是否正确。
如果有误读，把它和已有的证明文件移到项目外的新文件夹中，不交给 Drafter。
如果两者都解读正确，保留它，按下表最后一列处理。

每个失败指出一个用例（用它的类别和带引号的标签）和一份转译：

```text
  Cases, without the code: 3 cases, 2 translations, 1 failure
    forbidden case "a second taker gets the lock", translation b: step 2 is not forbidden: the rule allows granted=true holder=none waiting={} and 31 more
```

| 失败 | 含义 | 转译对两者都解读正确时 |
| --- | --- | --- |
| `step <n> is not legal` | 这份转译认为那个事件在那里不可能发生 | 按模型所述，代码做不到用例所写的事。按[Spex 发现规则被破坏时](../SKILL.zh-CN.md#spex-发现规则被破坏时)处理。如果是禁止用例的最后一步，那个事件在那里根本不可能发生，这个用例什么也说明不了：改为交给用户裁定。Spex 仍可能在代码上引发这一步：在这一步出现 `Code differs from the model`，说明代码确实接受了这个事件，`Legal` 太窄；绑定在这一步失败，说明它无法引发这个事件，把用例交给用户裁定 |
| `at step <n> the model gives <effect>` | 转译的模型给出了与某一步所写不同的效果 | 按模型所述，代码没有做到用例所写的事。同上 |
| `step <n> is forbidden: the model gives <effect>` | 在必须被允许的一步上，这份转译的规则禁止了它自己模型的效果 | 按模型所述，代码做了规则禁止的事。同上。如果规则禁止的正是这一步自己写明的效果，则用例与条目不一致：交给用户裁定 |
| `the rule does not apply at step <n>` | 在禁止用例的最后一步，这份转译的规则不适用 | 用例与规则的条目不一致，改动代码无法解决。交给用户裁定：改动用例，或改写条目 |
| `step <n> is not forbidden: the rule allows <effect> and <k> more` | 这份转译允许了禁止用例说绝不能发生的事：某种与最后一步写明的字段一致的已声明效果 | 先检查这一步是否写明了用例的文字谈到的每个字段：省略的字段代表它的所有值。然后同上：用例与条目不一致 |
| `translation <name>: the rule applies at no step of a permitted case` | 在那份转译之下，没有哪个允许的用例展示规则在起作用 | 与用户一起添加一个规则在其中适用的允许用例 |

绝不要为了让某个用例成立而编辑转译。
列出失败的报告也可能同时打印一个区分序列：先移走每份误读依据的转译及其证明并再次运行，然后再处理它（见[区分序列](#区分序列)）。
如果没有转译留下，检查输入，补齐遗漏（条目要与用户一起改），然后回到步骤 3。

## 区分序列

一个守卫有两份或更多转译时，TLC 把它们并排检查，遍及它们之中任何一份在已声明的值上允许的每一个事件序列。
这项检查结束时就是完整的：`in agreement at every step TLC reached` 表示在它们之中任何一份到达的任何状态下，都没有它们回答不同的一步。
如果它们不同，TLC 找到的通向不同之处的最短序列就是**区分序列**。
它最后一步之前的每一步都是所有转译一致的一步，显示的是模型的效果。
在最后一步之下，是那一步提出的那一个问题和每份转译的回答：

```text
  Translations against each other: 2 translations, they differ at step 3 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob -> granted=false holder=ann waiting={bob}
    3. take who=bob
       is step 3 legal? a: yes, b: no
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: not checked — the translations differ
  On the code: not validated — the translations differ
  Result: Inconclusive
    the translations differ
    assumes: the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model
             the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault
             a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files
             TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII
             the proof system 451dd89 and its solvers are sound: not checked
             the module reports every event truly and in order: checked in part, by each kept fault
             the tests reach the behavior that matters: not checked; the module tries each step of the model once
    Spex 5.0.0, Node 22.23.5, TLC 2.19 (the pinned copy), the proof system 451dd89 (SPEX_TLAPM), Java 21.0.13.1
    its solvers: Isabelle (Isabelle2025), zenon (zenon version 0.8.4 [a268] 2017-11-14), Z3 (Z3 version 5.4.1 - 64 bit - build hashcode 145c0c51570a357cc558ce898ce77573ba9d4fbf), LS4 (unknown)
    no Git revision, no files copied
    limits: 60 seconds for each run of a tool and each command
  Kept fault grants-twice: not tried — the translations differ
  Forbidden case "a second taker gets the lock": reproduced by no kept fault
  Does not pass — the translations differ; the result is Inconclusive; kept fault grants-twice not tried; forbidden case "a second taker gets the lock" reproduced by no kept fault
```

这个序列不在代码上运行。
问题之下的最后一行说的就是这一点，并说明前面各步显示的效果是模型的效果，各份转译在这些效果上一致；对问题的每个回答则是一份转译自己的。
转译在第一步就不同时，那一行只显示 `not run on the code`：

```text
  Translations against each other: 2 translations, they differ at step 1 of this sequence
    1. reset
       is step 1 legal? a: yes, b: no
       not run on the code
```

转译不一致时，除非 TLC 报告 `Rule broken on the model`，否则结果是 `Inconclusive`。Spex 跳过证明检查和代码验证，因此每个留存缺陷都是 `not tried`，也没有禁止用例被再现。
`On the model` 一行仍然会打印，针对的是名字顺序中的第一份转译。

模型说明代码做什么，规则说明规则的条目说什么。
所以关于模型的问题靠阅读代码解决，关于规则的问题由用户解决，除非它取决于代码：

| 问题 | 由谁解决 | 怎样解决 |
| --- | --- | --- |
| `is step <k> legal?` | 代码 | 阅读代码能否处于那个状态、事件能否在那里发生。合法指的是根本能够发生的事，绝不是代码拒绝去做的事 |
| `what does step <k> give?` | 代码 | 阅读代码在那一步给出什么 |
| `does the rule apply at step <k>?` | 两份转译的 `When`、`While` 和 `Shall` 对条目说法相同，而回答因为更早某一步留下的状态而分歧时，由代码解决；否则由用户解决 | 仅限用户裁定时。适用：一个以该步结束的禁止用例。不适用：没有用例能表明它，所以与用户一起改写规则的条目 |
| `is this effect forbidden at step <k>?` | 同上 | 仅限用户裁定时。禁止：一个禁止用例。允许，且是模型的效果：一个允许用例。允许，但不是模型的效果：没有用例能表明它，所以与用户一起改写规则的条目 |

如果问题由代码裁定，就在步骤 2 修正声明。
补上遗漏的事件、输入或文件，或在 `values` 或 `events` 的注释中指出起决定作用的代码分支。
只说去哪里读，绝不说那里的代码做了什么或哪个答案正确。
如有必要，按声明调整用例的各步。
只有用户能裁定条目的含义、改动用例。

对于由用户解决的问题：

1. 用平实的话把它说给用户听，就像用例那样：依次发生了什么，最后一步问的是什么。不要使用任何记号，也不要说哪份转译回答了什么。
2. 问他们，像技能的步骤 1 那样不推荐任何答案，并等待他们的回答。绝不要替他们选。
3. 按下表添加用例或改写条目。

无论由谁裁定，裁定之后都回到步骤 3，检查能否重新起草。
输入中不要夹带你的答案、先前的转译或它们如何作答的说明。
绝不要为了让转译一致而编辑它。
重新起草后，再次运行 `spex verify <guard>`。

用例不必重复打印出的序列：它可以写任何提出同一个问题的各步。
加入了用例时，它也会自行区分各份转译：与答案相矛盾的那一份会在用例检查中失败，失败的说法见上文。

**`is step <k> legal?`**

```text
  Translations against each other: 2 translations, they differ at step 3 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob -> granted=false holder=ann waiting={bob}
    3. take who=bob
       is step 3 legal? a: yes, b: no
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

bob 已经在等待 ann 持有的锁。bob 能再次请求它吗？
阅读代码：代码中没有任何东西阻止正在等待的用户再次调用 `take`，所以这个事件能够发生，是合法的，不论代码随后怎样处理它。
代码在那里给出的，就是事件的效果。
如果代码绝不可能处于那个状态，或者事件绝不可能在那里发生，它就不合法。

**`what does step <k> give?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. leave who=ann
       what does step 2 give?
         a: holder=none queue=0
         b: holder=ann queue=0
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

每份转译的模型给出了不同的效果。
阅读代码：ann 持有锁，没有人等待；ann 离开。这时谁持有锁？
如果 Drafter 漏看了队列为空时的分支，在 `events` 中 `leave` 的注释里写 `# 请读 leave 中队列为空的分支。`。
只说去哪里读，绝不说那里的代码做了什么或哪个答案正确。
保留用户编写的用例不变。

**`does the rule apply at step <k>?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. reset
       does the rule apply at step 2? a: no, b: yes
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

比较两份转译的 `When`、`While` 和 `Shall`。
如果它们对条目说法相同，而回答之所以分歧，是因为在更早的某一步一个模型保存了与另一个不同的状态，那么由代码解决：阅读它保存了什么。
否则问用户，规则对那一步是否有话要说：“ann 持有锁，而锁被重新创建。关于被持有的锁的那条规则，是否说了那时必须看到什么？”

- 有：问在那里绝不能看到什么，并添加一个以那一步和那个效果结尾的禁止用例。回答 `no` 的转译会以 `the rule does not apply at step <k>` 在它上面失败。
- 没有：没有用例能展示它，因为规则在那里适用的转译仍可能允许这一步给出的效果。改写规则的条目，让它说明它在哪里不再适用。一个以那一步结尾的允许用例仍能向读者展示规则在哪里止步，就像 formats.md 中那个示例守卫的最后两个用例那样。

**`is this effect forbidden at step <k>?`**

```text
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       is this effect forbidden at step 2? granted=false holder=ann waiting={ann, bob}
         a: no, b: yes
       the model gives granted=false holder=ann waiting={bob}
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

各份转译在这一步给出什么以及规则是否适用上是一致的，不同之处在于规则可能禁止的某一种已声明的效果。
各个回答之下的那一行说的是模型在那一步给出什么。
这里被问到的效果是模型从不给出的：ann 既持有着锁又在等待它。
如果被问到的效果就是模型自己的效果，那一行写作 `the model gives this effect`。
如果两份规则对条目说法相同，按上面的办法由代码解决；否则问它是否可以被看到：“ann 持有锁，bob 请求它。bob 被拒绝，锁仍归 ann，而 ann 和 bob 都被报告为在等待。这是否绝不能被看到？”

| 回答 | 做什么 |
| --- | --- |
| 禁止 | 添加一个以那一步和那个效果结尾的禁止用例。回答 `no` 的转译会以 `step <k> is not forbidden` 在它上面失败 |
| 允许，而且报告写的是 `the model gives this effect` | 添加一个以那一步和那个效果结尾的允许用例。回答 `yes` 的转译会以 `step <k> is forbidden` 在它上面失败 |
| 允许，而报告指出另一个效果是模型的效果 | 没有用例能裁定它：写明这个效果的允许用例，在每份转译下都会因模型的效果而失败，无论转译怎样解读规则。与用户一起改写规则的条目，说明它不加约束的东西。如果用户说代码应当给出这个效果，再把它加为一个允许用例：在代码给出该效果之前它会失败 |

**失败旁边的序列**

在用例检查上失败的转译仍会与其他转译比较，所以一份报告里可能既有失败又有区分序列。
这里 `b` 的规则允许任何效果：

```text
  Cases, without the code: 3 cases, 2 translations, 1 failure
    forbidden case "a second taker gets the lock", translation b: step 2 is not forbidden: the rule allows granted=true holder=none waiting={} and 31 more
  Translations against each other: 2 translations, they differ at step 2 of this sequence
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       is this effect forbidden at step 2? granted=false holder=none waiting={}
         a: yes, b: no
       the model gives granted=false holder=ann waiting={bob}
       not run on the code: the effects of the earlier steps are the model's, on which the translations agree
```

先按[用例失败时的指引](#用例检查为什么失败)处理，再裁定区分序列。
绝不要为了让转译一致而编辑它，也绝不要在没有失败指出它的情况下单独移走某一份。
如果没有转译留下，按上文用例失败时的做法检查输入。

## 证明为什么不被接受

只有前面不用代码的检查都通过，并且代码没有破坏规则、没有与模型不同、也没有用例失败，Spex 才进入证明检查。给出 `--full`，或 `--revise` 让守卫跟上变更而检查记录原本就含有这个模型时，无论代码做了什么都会进入。
如果没有可用的证明系统，Spex 会报告原因，此时还未检查任何证明文件。
否则，它按名字顺序检查各个证明文件，遇到第一个无法接受的文件就停止。
在这两种情况下，Spex 都会在 `Proofs: not accepted — ` 之后打印原因，并在 `Result:` 之下再打印一次，即使结果由优先级更高的发现决定也一样。

```text
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:10:21: the proof system could not prove this step
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Inconclusive
    the proofs were not accepted: guards/lock-9/proofs/a_proofs.tla:10:21: the proof system could not prove this step
```

未被接受的证明使结果成为 `Inconclusive`，除非在代码上发现了更靠上的结果；守卫也不通过。
代码照样已经过验证。
失败的证明不打印任何序列。可能是陈述在 TLC 没有搜索的值上为假，也可能是证明缺了一步。
还要在失败的证明义务处检查是否有给出不同结果的 `CASE` 分支重叠。即使 TLC 的检查通过，证明也可能依赖第一个条件为真的分支具有优先权，而 TLA+ 并不保证这一点。
绝不为让证明通过而编辑转译。

| 原因，`<p>` 是该证明文件 | 含义 | 接下来做什么 |
| --- | --- | --- |
| `no proof system: set SPEX_TLAPM to a tlapm executable` | 这个守卫需要实际检查证明，而这次运行没有证明系统 | 按[前提条件](prerequisites.zh-CN.md#安装)所述提议安装证明系统，并带上指名其 `tlapm` 的 `SPEX_TLAPM` |
| `SPEX_TLAPM names <value>, which is no file — …`、`SPEX_TLAPM (<value>) does not run as tlapm: … — …`、`SPEX_TLAPM (<value>) names <folder> as its standard modules, which is no folder — …` | `SPEX_TLAPM` 指名的不是一个能工作的 `tlapm` | 核对路径，在相同的环境中分别用 `--version` 和 `--where` 运行该可执行文件。有些版本启动时会运行 `ps`。如果某条必要的命令被禁止，请用户提供允许运行它的主机 |
| `<p>: not found — every translation needs its proofs` | 某份转译没有证明文件，这在步骤 5 中是预料之中的 | 技能的步骤 6 |
| `<p>:<line>:<col>: the proof system could not prove this step`，或不带位置的同样一行 | 证明系统没有证明那个位置上的这一步 | 把原因转告 Prover。如果转译依赖分支优先级，报告这些分支和输入。按步骤 4 核实证据，并遵守步骤 3 重新起草的次数限制。如果陈述为假，声明更多的值并回到步骤 4。否则让 Prover 补完整证明 |
| `<p>: the proof system could not prove the statements from its theorem RuleProved`，或 `theorems RuleProved and AgreementProved` | 这些定理陈述的不是那些陈述所陈述的内容 | 把它转给 Prover |
| `<p>:<line>:<col>: a proof is omitted`、`<p>:<line>:<col>: a step has no proof` | 漏掉了一个证明 | 把它转给 Prover |
| `<p>: it holds no theorem RuleProved, which proves KeepsRule`、`<p>: it holds no theorem AgreementProved, which proves Agrees` | 缺少一个定理，或者它用了别的名字 | 把它转给 Prover |
| `<p>: it does not extend SpexStatements_<n>, the statements it proves` | 这个文件没有加载它的陈述 | 把它转给 Prover |
| `<p>:<line>:<col>: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs`，以及 `it declares a constant`、`it declares a name it does not define`、`it instantiates a module`、`it holds a USE or a HIDE` 之后的同样说法 | 文件里有证明文件不允许有的东西 | 转告 Prover：除了 TLA+ 形式的声明所假定的，不能再假定任何东西 |
| `<p>:<line>:<col>: it holds the character U+<hex>: …`、`<p>:<line>:<col>: a comment opened by (*{ …`、`<p>: the word MODULE stands once in the file, …` | 这个文件的文本不是证明文件的形式 | 把它转给 Prover |
| `<p>:<line>:<col>: <the parser's message>`、`<p>: <the parser's message>`、`<p>: in the module <Module>: <the parser's message>` | TLC 的解析器拒绝了这个文件 | 把它转给 Prover |
| `<p>: TLC's parser was stopped after <n> seconds …`、`<p>: the proof system was stopped after <n> seconds` | 超时 | 让 Prover 把证明拆成更小的步骤，或者与用户一起调高 `limits.seconds` |
| `the proof system could not start: <cause>`、`<p>: the proof system did not accept it: …` | 证明系统没有运行或没有证明全部证明义务 | 带上 `--output` 再次运行。阅读 `proofs-<n>/prove` 中的 `<n>_proofs.tlapm`。若出现 `Expr.Anon: Recursive`，按步骤 6 确定文件。单独载入即失败的转译交由其 Drafter 修正形式。证明文件交给其 Prover。工具故障报告给用户。 |

其中一些打印出来的样子：

```text
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: not found — every translation needs its proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:10:21: a proof is omitted
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:6:39: a step has no proof
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla: the proof system could not prove the statements from its theorem RuleProved
  Proofs: not accepted — guards/lock-9/proofs/b_proofs.tla: it holds no theorem AgreementProved, which proves Agrees
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:4:1: it states an assumption or an axiom; a proof file holds only definitions of new names, and theorems and lemmas with their proofs
  Proofs: not accepted — guards/lock-9/proofs/a_proofs.tla:4:7: it holds the character U+00E9: a proof file holds only printable ASCII characters and line ends, which TLC and the proof system read alike
```

绝不要靠改变陈述、假定、转译或声明来让证明通过，也绝不要为此减少已声明的值。

## 各种结果

一个守卫得到一个结果：一次运行在这张表中找到的最靠上的一行。

| 结果 | 它确立了什么 |
| --- | --- |
| `Violated on the code` | 代码做了规则禁止的事 |
| `Code differs from the model` | 代码给出了一个模型不给出、规则也不禁止的效果，或者做了一个模型认为在那里不合法的事件 |
| `Rule broken on the model` | TLC 找到了一个序列，在它之后，说明代码所做之事的模型给出了一个规则禁止的效果，而代码没有显示它是否也这样做 |
| `Case failed` | 某个用例在代码上没有按它的各步所写进行 |
| `Inconclusive` | 检查无法得出结论，例如时间用完、某个用例在不涉及代码时不成立、转译不同、规则在任何一步都不适用、证明未被接受、某个序列没有重复或不完整、某个允许用例没有被看到、测试失败、绑定失败，或者某个代理改动了它不能改动的东西或它的命令失败 |
| `Rule proved, code validated` | TLC 检查了模型到达的每个状态，对声明的值是完整的，而模型从不给出规则禁止的效果。证明系统对任何值证明了：每个模型都遵守规则，并且其他每份转译都与第一份一致。在代码上，经由模块把模型的每一步都引发了一次，或者测试写下的每个序列都完整；每条记录都是模型的；每个允许用例的各步，以及模块引发的每个禁止用例在最后一步之前的各步，都按写明的内容进行 |

用这些措辞报告结果，并带上它所依赖的假定。
`Rule proved, code validated` 并不是关于代码的证明：在没有测试做过的运行中，代码仍可能违反规则。
绝不要把代码或守卫称作 verified、valid 或 proved。

## Rule broken on the model

从 `On the model:` 行到结果：

```text
  On the model: Rule broken on the model — TLC 2.19 found it at step 2 of this sequence, in the model of translation a
    1. take who=bob -> granted=true holder=bob waiting={}
    2. take who=cy
       the model gives granted=true holder=bob waiting={cy}
       forbidden by the rule
  Proofs: not checked — the rule is broken on the model
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 42 gave the model's effect, 2 an effect the rule forbids, 0 another effect, 8 not reached
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 138 matched, 10 gave an effect the rule forbids, 0 not the model's, 8 not judged; the rule applied at 72; they reached 42 of the model's 52 steps
    Violated on the code — found at step 2 of this sequence
      1. take who=bob -> granted=true holder=bob waiting={}
      2. take who=cy
         the model gives granted=true holder=bob waiting={cy}
         the code gave   granted=true holder=bob waiting={cy}
         forbidden by the rule
  Result: Violated on the code
```

在名字顺序中第一份转译的模型里，TLC 到达了这样一步：模型的效果是规则禁止的。
不检查任何证明，但 Spex 照样运行代码，结果由代码的行为决定：

| 结果 | 代码 | 做法 |
| --- | --- | --- |
| `Violated on the code` | 也破坏了规则，如上例 | [Violated on the code](#violated-on-the-code) |
| `Code differs from the model` | 做了与模型所给不同的事 | [Code differs from the model](#code-differs-from-the-model)：模型误读了代码 |
| `Rule broken on the model` | 没有接受验证，或者没有记录显示它在那里做什么 | 继续往下读 |

如果绑定尚待编写、转译之间不一致或没有比较、用例检查被停止，或者 TLC 在列出模型的各步时被停止，代码就不接受验证。
把每一步与代码对照，把规则运算符与规则的条目对照，核查模型对依据的解读是否正确：

| 模型 | 做法 |
| --- | --- |
| 误读了代码 | 指出与模型矛盾的代码在哪个文件的哪几行，说明代码在那一步做了什么。回到步骤 2 检查声明有无遗漏 |
| 其规则运算符误读了条目 | 引用条目中与 `When`、`While` 或 `Shall` 矛盾的原文，说明运算符与原文有何出入。条目保持不变 |
| 两者都解读正确 | 该转译成立。按[Spex 发现规则被破坏时](../SKILL.zh-CN.md#spex-发现规则被破坏时)完成守卫并报告发现 |

绝不要靠改动规则的条目或用例来解决它，也绝不要编辑转译让它消失。

无论是哪种[误读](../SKILL.zh-CN.md#误读)，都不要把你的解读交给 Drafter。
这个守卫的所有发现都受步骤 3 同一个次数限制约束。
只要输入不变，无论出于什么原因，全部转译最多重新起草一次。
如果还需要重新起草，保留草稿，向用户报告发现、相关序列（如有）以及你对代码或条目的解读，然后停止起草。

## Violated on the code

从 `On the code:` 行到结果：

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 10 gave the model's effect, 6 an effect the rule forbids, 0 another effect, 36 not reached
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 61 matched, 45 gave an effect the rule forbids, 0 not the model's, 50 not judged; the rule applied at 45; they reached 10 of the model's 52 steps
    Violated on the code — found at step 2 of the permitted case "a second taker waits"
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob
         the model gives granted=false holder=ann waiting={bob}
         the code gave   granted=true holder=ann waiting={bob}
         forbidden by the rule
    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true
  Result: Violated on the code
```

在副本上，有一步给出了规则禁止的效果。
报告打印出这个序列及观察到的各个效果，在它的最后一步打印模型的效果和代码的效果，以及 `forbidden by the rule`。
它是在模型的某一步（`of this sequence`）或某个用例的某一步上发现的。
`On the code:` 下只打印第一次违规。计数包括其余违规。
即使第一次违规出现在允许用例中，报告也会按守卫条目中的顺序列出项目自身代码实际触发的每个禁止用例。

```text
  Forbidden case "a second taker gets the lock": the code as it stands does this
    the module, the forbidden case "a second taker gets the lock"
```

探针也能发现违规。这里的违规出现在测试序列的第二条记录上。

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    1 of 2 permitted cases opened a sequence and went as their steps state
    9 records in 3 sequences: 7 matched, 1 gave an effect the rule forbids, 0 not the model's, 1 not judged; the rule applied at 4; they reached 5 of the model's 52 steps
    Violated on the code — found at record 2 of the sequence "TestGrantGap" (4711.jsonl, seq "3")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob
         the model gives granted=false holder=ann waiting={bob}
         the code gave   granted=true holder=ann waiting={bob}
         forbidden by the rule
    Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestGrantGap" (4711.jsonl, seq "3")
  Result: Violated on the code
    a sequence of records is not whole: "TestGrantGap" (4711.jsonl, seq "3"): place 3 is missing
```

它之前的记录连同代码给出的效果一起打印，更多时打印最近的 20 条，它之后的记录为 `not judged`。
如果另一份判定了该序列的转译在那条记录上给出另一个效果，`the model gives` 写作 `the model of translation <t> gives`。

代码在那个序列上破坏了规则。
用平实的话把这个序列展示给用户。
核查模块或探针是否如实报告了代码的行为。
起草时，按[Spex 发现规则被破坏时](../SKILL.zh-CN.md#spex-发现规则被破坏时)完成守卫并提请批准。代码不再这样做，且每个禁止用例都有留存缺陷之后，它才能通过。
让守卫跟上变更时，不改动任何条目，也不改动任何规则所依赖的代码文件。
不要为了让它消失而改动任何转译、用例或已声明的值。

## Code differs from the model

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 49 gave the model's effect, 0 an effect the rule forbids, 3 another effect, 0 not reached
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 152 matched, 0 gave an effect the rule forbids, 4 not the model's, 0 not judged; the rule applied at 76; they reached 49 of the model's 52 steps
    Code differs from the model — found at step 4 of this sequence
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=bob -> granted=false holder=ann waiting={bob}
      3. take who=cy -> granted=false holder=ann waiting={bob, cy}
      4. leave who=ann
         the model gives holder=bob queue=1
         the code gave   holder=cy queue=1
         not forbidden by the rule
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy
  Result: Code differs from the model
```

代码给出了一个模型不给出、规则也不禁止的效果。
没有看到规则被破坏，而检查无法从那里继续：那个序列之后的每一步都会从一个模型没有描述的状态出发。
所以守卫不通过。

先检查模块，或检查探针和测试。
错误地报告效果的绑定也会给出同样的一行。
如果模型误读了代码，即使每份转译都一致，也要按步骤 4 找出[证据](../SKILL.zh-CN.md#误读)，并遵守步骤 3 重新起草的次数限制。
如果某个用例写的是代码不做的事，就像这里，把它给用户看：要么用例错了，要么代码错了，而只有用户能改动用例。
绝不要为贴合代码而改动转译。

在测试的某条记录上，同样的措辞跟在 `found at record <k> of the sequence <name>` 之后。
如果模型认为那里的事件不合法，会有一行说明这一点，代替模型的效果，之后不再有关于规则的一行：

```text
  On the code: the project's tests ran with the probes on: 4 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    11 records in 4 sequences: 10 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
    Code differs from the model — found at record 2 of the sequence "the holder takes again" (5361.jsonl, seq "4")
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=ann
         the model does not find the event legal here
         the code gave   granted=false holder=ann waiting={ann}
  Result: Code differs from the model
```

持有者再次取了锁，模型说这不可能发生，而代码做了。
不合法的事件绝不算违反：规则在那里什么也没说。
先检查探针和测试：不以全新方式、在模型的起始状态下启动代码的测试，会在它的第一条记录上给出这一行。
否则就是模型的 `Legal` 太窄。
按上文处理意外效果的做法进行同样的检查。

## Case failed

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    1 of 2 permitted cases went as their steps state
    156 records in 55 sequences: 155 matched, 0 gave an effect the rule forbids, 1 not the model's, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
    Case failed — case "the first waiting user is next", step 4, field holder: stated bob, observed cy
  Result: Case failed
```

某个用例在代码上没有按它的各步所写进行：某个写明的效果字段不是代码给出的那样。
这里模型的每一步都给出了模型的效果，各自从它的那一个最短序列出发，而这个用例经由另一个序列到达了模型的同一个状态：代码不会忘记用户到来的顺序，而模型会忘记。
那一步的记录不是模型的效果，也被这样计数，但它是一个失败的用例，而不是与模型的不同：某条记录在它的用例写明的字段上不同时，结果是 `Case failed`；如果模型还认为它的事件不合法，结果是 `Code differs from the model`；如果它的效果同时也是规则禁止的，结果就是 `Violated on the code`。

只有探针时，会在以该用例的各步开头的每个测试序列中寻找这个用例，而这一行会指出那个序列，例如上面的 `Case failed — case "a second taker waits", step 2, field granted: stated false, observed true, in the sequence "TestGrantGap" (4711.jsonl, seq "3")`。

先检查模块，或检查探针和测试。
事件是否按所述发生，绑定是否如实报告了代码所做的事？
那里的错误由你来改正。
否则向用户展示差异。除非用户改动用例，否则用例不变；在两者之一改动之前，守卫不会通过。
没有他们的同意，绝不要为了与代码一致而改动用例的文字或它写明的效果。

如果 `Cases, without the code` 一行也列出了这个用例，就把那里写的模型在同一步给出的值与观察到的值相比。如果两者相同，并且记录一行没有把任何记录计为 `not the model's`，说明模型正确解读了代码，不占用重新起草的次数，失败的用例就是这次的发现。如果两者不同，或那一行没有给出该步的值，或那条记录不是模型的效果，说明模型在那里误读了代码。
如果模型也误读了代码，按步骤 4 找出[证据](../SKILL.zh-CN.md#误读)，并遵守步骤 3 重新起草的次数限制。
在队列示例中，引用保留到达顺序的代码行，与模型保存的状态对照。
如果声明已经提供了 Drafter 看出到达顺序所需的全部信息，就保留声明不变。
如果 Drafter 已经用这些输入重新起草过一次来解决另一个问题，就保留草稿，停止起草。
向用户展示用例的步骤、有差异的字段（`holder`）、写明的值和观察到的值（`bob` 和 `cy`），以及你对代码的解读。

## 结果为什么是 Inconclusive

原因打印在 `Result: Inconclusive` 之下；找到了更靠上的结果时，也打印在它之下：记录给出的违反、不同或失败的用例照样成立，原因打印在它之下。

| 打印出的原因 | 含义 | 接下来做什么 |
| --- | --- | --- |
| `the agent changed code the rule depends on: <path>`、`the agent changed a kept fault that still applied: <path>`、`the agent changed another guard's kept fault: <path>`、`the agent changed another guard's check record: <path>`、`the agent's command …` | 让守卫跟上变更的代理做了它不能做的事，或者它的命令失败 | 见[跟上变更的守卫](#跟上变更的守卫) |
| `the check of cases without the code failed` | `Cases, without the code` 一行之下列出了失败 | 见[用例检查为什么失败](#用例检查为什么失败) |
| `the translations differ` | 打印出了一个区分序列，没有哪份转译来评判代码 | 见[区分序列](#区分序列) |
| `the translations were not compared: TLC was stopped after <n> seconds` | 比较它们花的时间超过了限度 | 声明更少的值；如果这次比较确实有理由很大，就调高 `limits.seconds`。如果某份转译的模型到达的状态没有尽头，把这一点转给它的 Drafter |
| `a timeout: TLC was stopped after <n> seconds while it evaluated the cases`、`… while it checked the model`、`… while it listed the model's steps`、`… while it judged the records` | 某次 TLC 运行超过了时间限制。如果是评判记录的那次运行，它和其后各次运行的记录都不被评判，计数把它们记为 `not judged` | 对模型而言：随每个事件增长的状态（如计数或日志）会给出一个没有尽头的模型。把它转告第一份转译的 Drafter；不要为此提高时间限制。否则，声明更少的值，或提高 `limits.seconds` |
| `a timeout: not done after <n> seconds` | 某条命令或副本的进程在 `limits.seconds` 时被停止，它启动的、Spex 能找到的每个进程也随之停止：它进程组里的进程，以及在 Linux 上开启了自己的会话、但环境中仍带有副本文件夹的进程 | 在命令、模块或代码中找出什么很慢或永不返回。只有在代码确实有理由很慢时才调高 `seconds` |
| `TLC ran out of memory while it judged the records` | TLC 对记录的某次运行需要的内存超过了 Java 给它的，例如一个有一百万条记录的序列 | 让测试写下更短的序列，或者与用户一起给 Java 更多内存 |
| `the rule applied at no step of the model` | TLC 把模型检查到了尽头，而规则在任何状态下都不适用 | 声明的值或事件到达不了规则所说的东西。对照代码检查声明；改动它的集合或事件就意味着重新起草转译 |
| `a failing binding: <cause>` | 绑定既缺少模块也缺少探针（`no binding.mjs and no tests`），或缺少 `files`（`the declaration names no files`）；副本无法制作，例如 `the project's files changed while the guard was checked[: <path>]` 或 `<path> leads out of the project`；某个命令或测试命令无法启动；某个命令以非零状态结束；模块无法加载或缺少某个导出；某个函数抛出异常；返回的值不是声明的效果；副本的进程在每个序列都被引发之前就结束了；探针写了一条被拒绝的行；记录文件夹中有一项不是 `<name>.jsonl` 文件；`the folder of records could not be read: <cause>`；或者测试没有写下任何序列。原因中指出的副本内路径相对于副本。绑定文件夹中的某个文件或某个探针在守卫加载之后被改动、新增或消失，或者复制的文件在制作某个留存缺陷的副本之前改变了，就是项目的文件改变了。路径经由一个离开项目的链接时，就是它通向项目之外。测试删除了 `SPEX_RECORDS` 所指的文件夹，或使其中某个文件无法读取，并且它们的行一条也没有被读到时，就是记录文件夹无法读取 | 步骤 5 之前，`no binding.mjs and no tests` 是预料之中的。项目的文件改变时，等没有东西在编辑项目时再次运行。路径通向项目之外时，把文件放在项目里。记录文件夹无法读取时，修好测试。否则修正模块、探针、`files`、`commands` 或 `tests`。原因指出某个值不在其声明的类型中时，声明对代码返回的东西可能太窄：改动它的集合或事件就意味着重新起草转译 |
| `a project file loaded from outside the copy: <path>` | 模块或它加载的代码访问了 `files` 没有列出的项目文件。这只在副本进程的主线程中看得到 | 把它加进 `files` |
| `a sequence did not repeat: caused again, its last step gave another effect` | 经由模块，从全新起点开始的同样事件给出了两个效果；两个都会打印出来，分别为 `first` 和 `again`。TLC 会评判这两条记录，所以它上面的结果往往是 `Code differs from the model` | 找出模块或代码在一个序列到下一个序列之间保存了什么，或者什么取决于时钟、随机数或某个列表的顺序。修正模块；如果那是代码自身的行为，就把它的原因做成一个事件，或者告诉用户这个行为无法这样验证 |
| `the proofs were not accepted: <reason>` | 没有可用的证明系统，或 Spex 未接受某个证明文件 | 见[证明为什么不被接受](#证明为什么不被接受) |
| `the tests ended with status <n>[: <cause>]`、`the tests were ended before they finished[: <cause>]` | 测试命令失败了，或者被一个信号结束，`<cause>` 是它标准错误的最后一行。它的记录照样被判定 | 项目的某个测试失败了：展示给用户。即使每条记录都匹配，结果仍是 `Inconclusive` |
| `the tests left processes running when they ended` | 测试命令结束时（无论状态如何），它启动的某个进程仍在运行。Spex 在读取记录行之前停止了该进程，所以它还没写的内容都缺失了。Spex 只能看到测试命令进程组里的这类进程，或在 Linux 上环境中带有副本文件夹的进程；在 macOS 上开启了自己会话的进程，以及在 Windows 上的任何这类进程，都看不到 | 找出启动了进程却不等它结束的测试或测试框架，例如服务器、工作进程或监视进程，让它在测试结束前等待该进程结束或将其停止 |
| `a timeout: the tests were not done after <n> seconds` | 测试命令在 `limits.seconds` 时被停止，它启动的一切也随之停止。到那时写下的行都被判定了 | 找出永不结束的那个测试；只有在测试套件确实有理由很慢时才调高 `seconds` |
| `a sequence of records is not whole: <name>: <why>[, and <n> more]` | 测试写下的某个序列缺了一行或多了一行，所以缺口之后的记录没有被判定。`<why>` 是第一个成立的：`it has no start`、`its start is written twice`、`place 0 is written twice`、`its start cannot be read`、`place <k> is missing`、`place <k> is written twice`、`place <k> cannot be read`、`place <k> is a second start`、`a line stands after its end`、`it has no end` | 修补探针：每个序列的位置从开始行的 0 数起，每条记录加一，结束行比最后一条记录多一。没有结束行的序列，往往是测试在收尾之前就停了，或者进程在写入时结束了 |
| `a permitted case was not seen on the code: "<label>"` | 只有探针时，测试中没有哪个序列以该用例的各步开头 | 指名或编写那个让代码全新开始、并以该用例开头的测试 |
| `the rule applied at no record` | TLC 判定了每条记录，规则在任何一条上都不适用 | 测试到不了规则所说的情形：编写一个到得了的测试 |
| `the translations judge a sequence of records differently: <name>: <a>: <answer>; <b>: <answer>[, and <n> more]` | 这次运行没有从检查记录中取用已被接受的证明，所以它评判记录时，各份转译只在声明的值下比较过，而记录中有不在其中的值。于是每份转译都评判了这些记录，并对序列 `<name>` 说法不同，每份转译的 `<answer>` 是 `every record matched`、`record <k> forbidden by the rule`、`record <k> not the model's` 或 `record <k> not legal` 之一。不从那个序列得出违反或与模型的差异，也没有留存缺陷因它而被抓住。这一行之下打印该序列，直到各份转译分歧的那条记录，附上代码在那里给出的效果和每份转译的回答 | 可以声明范围外的那个值，让 TLC 在该值下进行比较。按[区分序列](#区分序列)中的做法处理 |
| `a timeout: TLC was stopped after <n> second[s] while it judged the records under translation <name>` | 在每份转译都判定记录的情况下（如上一行），转译 `<name>` 的某次运行花的时间超过了限度。对于那次运行没有判定的序列，第一份转译在其中找到的东西不被采用 | 与第一份转译的运行一样：声明更少的值，或调高 `limits.seconds` |
| `TLC ran out of memory while it judged the records under translation <name>` | 同上，只是转译 `<name>` 的某次运行需要的内存超过了 Java 给它的 | 与第一份转译的运行一样：让测试写下更短的序列，或者与用户一起给 Java 更多内存 |

一个失败的绑定：

```text
  On the code: 0 of 52 steps tested
    1 of 2 permitted cases went as their steps state
    4 records in 2 sequences: 4 matched, 0 not judged; the rule applied at 2; they reached 2 of the model's 52 steps
  Result: Inconclusive
    a failing binding: leave threw: the queue is full
```

一个经由模块没有重现的序列：

```text
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: 26 gave the model's effect, 0 an effect the rule forbids, 0 another effect, 26 not reached
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 66 matched, 0 gave an effect the rule forbids, 26 not the model's, 64 not judged; the rule applied at 26; they reached 27 of the model's 52 steps
    Code differs from the model — found at step 1 of this sequence
      1. take who=bob
         the model gives granted=true holder=bob waiting={}
         the code gave   granted=true holder=bob waiting={bob}
         not forbidden by the rule
  Result: Code differs from the model
    a sequence did not repeat: caused again, its last step gave another effect
      1. take who=bob
         first  granted=true holder=bob waiting={}
         again  granted=true holder=bob waiting={bob}
```

守卫的证明已被接受、但还没有模块时，从 `Proofs:` 一行到结果的第一个原因：

```text
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: not validated
  Result: Inconclusive
    a failing binding: no binding.mjs and no tests
```

那个区块以 `Does not pass — not approved; the result is Inconclusive; no kept fault; forbidden case "a second taker gets the lock" reproduced by no kept fault` 结束，这在步骤 5 和批准之前是预料之中的。

不完整的序列：探针跳过了第三个序列的第 3 个位置，所以缺口之后的记录没有被评判，就像上面探针的违反中那样：`a sequence of records is not whole: "TestGrantGap" (4711.jsonl, seq "3"): place 3 is missing`。

被拒绝的行：探针在它的文件第 13 行写了一个 `take`，其用户是 `"bob "`，结尾带一个空格。
被拒绝的行从它的位置起破坏它所在的序列，不影响其他序列：

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, 2 whole
    the 2 permitted cases each opened a sequence and went as their steps state
    8 records in 3 sequences: 7 matched, 1 not judged; the rule applied at 3; they reached 5 of the model's 52 steps
  Result: Inconclusive
    a failing binding: a probe wrote what is no line of the binding: 4711.jsonl:13: event take: params: who: "bob " cannot be a value (printable ASCII, no space at either end)
    a sequence of records is not whole: "TestBad" (4711.jsonl, seq "3"): place 2 cannot be read
```

每个没有序列或位置的行、每个被拒绝的行，都算作绑定失败，以它的文件和行号连同出错之处报告，例如：

| 原因，跟在 `<file>:<line>: ` 之后 | 含义 |
| --- | --- |
| `the line is cut short: it has no line end` | 文件最后的文字没有 LF，例如进程在写入时结束了 |
| `it is no JSON`、`it is no JSON object` | 这一行不是一个 JSON 对象 |
| `"spex" must be "start", "record" or "end", found <data>`、`"seq" must be …`、`"n" must be a whole number from 0, found <data>` | 这一行没有序列或没有位置 |
| `unknown key "<key>"`、`"test" must be a string, found <data>` | 一个这一类行不接受的键 |
| `the binding declares no event <data>` | 一个声明中没有的事件 |
| `event <event>: params: '<name>' is not declared`、`event <event>: effect: no value for '<name>'` | 多了一个参数或字段，或者缺了一个 |
| `event <event>: effect: <field>: expected <type>, found <data>`、`… a value repeats in <data>` | 一个超出其类型的值，或者一个有重复值的集合 |
| `event <event>: params: <field>: <the string> cannot be a value (printable ASCII, no space at either end)` | 一个不能作为值的字符串 |
| `event <event>: params: <field>: '<value>' is a declared value of values <other>; a value belongs to one set` | 一个属于另一个集合的值 |

有几行被拒绝时，打印第一行并带上其余的数目，`, and <n> more lines`。

没有序列以其开头的允许用例：测试运行的唯一一个测试，并不以该用例的两次取锁开头：

```text
  On the code: the project's tests ran with the probes on: 1 sequence of records, whole
    0 of 2 permitted cases opened a sequence and went as their steps state
    3 records in 1 sequence: 3 matched, 0 not judged; the rule applied at 0; they reached 3 of the model's 52 steps
  Result: Inconclusive
    a permitted case was not seen on the code: "a second taker waits"
```

测试以另一个状态结束：项目的某个测试失败了，尽管每条记录都匹配：

```text
  On the code: the project's tests ran with the probes on: 3 sequences of records, each whole
    the 2 permitted cases each opened a sequence and went as their steps state
    9 records in 3 sequences: 9 matched, 0 not judged; the rule applied at 3; they reached 8 of the model's 52 steps
  Result: Inconclusive
    the tests ended with status 1
```

各份转译对一个记录序列的判定不同：用户 `zed` 不是已声明的值，在它们开始分歧的那条记录上，`a` 认为代码的效果被规则禁止，而 `b` 只认为它不是模型的效果：

```text
  Result: Inconclusive
    the translations judge a sequence of records differently: "TestFourth" (4711.jsonl, seq "3"): a: record 2 forbidden by the rule; b: record 2 not the model's
      1. take who=ann -> granted=true holder=ann waiting={}
      2. take who=zed
         the code gave   granted=true holder=ann waiting={zed}
         a: forbidden by the rule, its model giving granted=false holder=ann waiting={zed}
         b: not the model's, its model giving granted=false holder=ann waiting={zed}
    the proofs were not accepted: guards/lock-10/proofs/b_proofs.tla:33:9: the proof system could not prove this step
```

## 通过的结果依赖什么

`Rule proved, code validated` 是三件事，要说清楚哪件是哪件：

- **模型是被检查的。** TLC，一个别人信任的模型检查器，检查了模型到达的每个状态，在已声明的值上对这个模型而言是完整的：模型从不给出规则禁止的效果。
- **规则被证明。** 证明系统对声明的假定所允许的任何值证明了：每份转译的模型都遵守规则，并且其他每份转译都与第一份一致。
- **代码接受了验证。** 经由模块，在声明的值下，模型的每一步都在副本上被引发了一次，每次都从全新起点、经过一条最短序列；经由探针，项目的测试运行了，它们写下的每个序列都完整。TLC 让每条记录都走过模型，每条都是模型的。这是测试：模块不遗漏模型的任何一步，测试到达计数那一行所说的部分，而在没有测试做过的运行中，代码仍可能违反规则。

报告的各行 `assumes:` 说明每个结果都把什么当作理所当然，各自带有它是如何被把住的，每一项都必须让用户听到：

| 假定 | 含义 |
| --- | --- |
| `the translations say what the rule's item says and what the code does: checked by the cases, by their agreement, by a person's approval of the cases and by the code validated against the model` | 转译是依据条目和代码读出来的；用例、分开起草的转译之间的一致、批准以及代码的记录，把它们与这两者联系起来。如果是一个代理起草了全部转译，每份都在第一行说明这一点，那么它们的一致所能表明的就更少 |
| `the declaration says what the rule is about, its sets as it states them: checked in part, by each kept fault` | 每份转译都写在同一份声明之上，所以没有一份能表明它遗漏了什么：它缺少的事件或集合不会被检查。一个违反规则并被抓住的留存缺陷，表明声明能到达那次违反 |
| `a proof rests on nothing beyond the declaration's assumptions: checked by Spex's own reading of the proof files` | 证明文件不作任何假定，只含有证明文件可以含有的东西 |
| `TLC and the proof system read a file alike: not checked; a translation and a proof file hold only printable ASCII` | 认为这两个工具以同样的方式读取同样的文本 |
| `the proof system <v> and its solvers are sound: not checked` | 证明系统采纳它的求解器的回答，而不再检查它们。如果这次运行没有证明系统，这一行写作 `the proof system and its solvers` |
| `values outside the declared ones are given to TLC in the declared order: by Spex's own sort, of which TLC checks only that no value stands twice` | 只在绑定有探针并且有一个带顺序的 `values` 集合时打印：探针的一行可能含有声明没有列出的值，由 Spex 而不是 TLC 算出它在顺序中的位置 |
| `the module reports every event truly and in order: checked in part, by each kept fault` | 模块按声明引发每个事件，并报告代码实际做的事 |
| `the probes report every event truly and in order: checked in part, by each kept fault and by each sequence being whole` | 只有探针时：每个探针都写下代码完成的每个事件，以及代码实际做的事。没有探针写下的事件不会留下缺口。同时有模块时，这一行写作 `the module and the probes report …` |
| `the tests reach the behavior that matters: not checked; the module tries each step of the model once` | 在代码上只尝试了已声明的事件，只用了已声明的值，模型的每一步都只从一个序列出发 |
| `the tests reach the behavior that matters: not checked; the result says how much of the model the records reached, and not that the code met a forbidden case's steps` | 只有探针时：运行什么由项目的测试选择，计数那一行说明它们到达了模型的多少步 |
| `the check record is true of this model: not checked` | 模型检查和证明取自检查记录时：它们在这个模型上成立这一点不再检查。完整运行 `spex verify --full` 不依赖任何记录 |
| `the check record is true of these kept faults: not checked` | 留存缺陷取自检查记录时，作为最后一项：第二行和第六行所说每个留存缺陷检查了什么，是写下这份记录的那些运行所发现的。检查记录各项摘要之外的测试或辅助文件也能改变留存缺陷的结果：改动它们之后，运行 `spex verify --full` |

守卫通过时，留存缺陷表明：同样的检查在带有已知缺陷的代码上能看到规则被违反，并且每个禁止用例都能在代码上发生。

## 留存缺陷与禁止用例

在带有留存缺陷的副本上，第一处在项目自身代码的所有序列中都未见的违规才算抓住了这个缺陷。
无论哪份副本，TLC 都必须在判定该序列的每份转译下对这条记录给出 `"forbidden"`。
从全新的起点逐条比较，直到违规的那条记录（含）。每条记录的事件、参数和观察到的效果都相同，才算同一次违规。
按各自的类型比较值，因此集合成员的顺序无关紧要。忽略序列的名字、来源和违规之后的记录。
仅仅不同于模型、用例失败或测试失败都不能抓住它。
没有为它建立副本时，它是 `not tried`，否则是 `not caught`。
无论哪一种，守卫都不会通过。
保留每个缺陷自己的结果和原因。
如果未改动代码的副本也无法构建或导入某个模块，先解决这个问题，再调查各个缺陷。
只修正声明中的 `files`、`commands` 或 `tests`，或修正绑定的模块，然后再次运行。
若问题出在项目自身的代码或构建配置中，就报告给用户。
只有用户在本次对话中要求修复这个问题，才能单独修复。
绝不使用命令或模块改写复制来的项目输入文件或撤销留存缺陷。
绝不为了修复共用的问题而改写补丁。

在每份副本上，Spex 都在模块为每个禁止用例引发的序列中，以及以该用例各步开头的每个测试序列中寻找这个用例。
每一步都要与该步写明的所有字段相符，最后一步也一样，而且 TLC 必须在这一步判定违规。
如果项目自身的代码做到了这一点，报告就列出第一个这样的序列。即使在别处抓住了某个缺陷，这个用例也不算由任何缺陷再现。
结果已足以判定守卫不通过，`Does not pass` 不再为该用例单列原因。
否则，只有通过项目自身代码上未见的违规，缺陷才算**再现**了该用例。报告为每个这样的缺陷列出第一个能说明这一点的序列。

一个被抓住的缺陷和一个没被抓住的缺陷，来自同时带有两者的一次运行：

```text
  Kept fault grants-twice: caught at step 2 of the permitted case "a second taker waits"
    1. take who=ann -> granted=true holder=ann waiting={}
    2. take who=bob
       the model gives granted=false holder=ann waiting={bob}
       the code gave   granted=true holder=ann waiting={bob}
       forbidden by the rule
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 52 steps tested; 3 did not give the model's effect
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — kept fault last-waiting not caught
```

`lock-10` 带着留存缺陷 `last-waiting` 而不是 `grants-twice`：

```text
  Kept fault last-waiting: not caught — the code gave no effect the rule forbids in 9 records judged; 1 not matched; the tests ended with status 1
  Forbidden case "a second taker gets the lock": reproduced by no kept fault
  Does not pass — kept fault last-waiting not caught; forbidden case "a second taker gets the lock" reproduced by no kept fault
```

这个缺陷也让项目自己的测试失败了：状态被列出，但它抓不住这个缺陷。
没有剩下准许第二个取锁者的缺陷时，也就没有缺陷再现这个禁止用例。

如果测试在调用期间触发了违反，保留这个缺陷，再看一遍证据。检查效果是在哪里被记录的，以及更早的不匹配是否让 TLC 在评判那条记录之前就停了下来。只读取恢复后的状态会漏掉暂时的违反，即使每条记录都匹配。

如果测试触发了缺陷却没有引发违规，且原始副本和带缺陷的副本得出了规则允许的同一结果，就比较两者的原因。
如果探针只记录结果，就查看代码自身的诊断信息。

以 Spex 检查自身验证工具的守卫为例，两个副本可能都拒绝发布。
原始副本发现代理改动了受保护的代码，于是停止检查该守卫，并以此为由拒绝发布。
在带缺陷的副本上，补丁删掉了这两个判断共用的检查，于是验证工具继续运行，并写入新的检查记录。
仅凭这份记录尚未提交这一点，就足以阻止发布。
要检验是否允许发布的判断，就只在该判断用到这项共用检查的地方植入缺陷。
保留提前停止的逻辑、对未提交文件的检查和原有探针。

有时两项检查各自都足以保证规则成立。
如果只有组合改动才能暴露被禁止的效果，就在副本上植入这些改动，把它们合为一个留存缺陷。
在补丁说明中解释每处改动为何必要（步骤 5 第 7 项）。
绝不在项目本身禁用检查。植入缺陷时保持探针不变。

| `Kept fault <name>:` 之后打印的内容 | 含义 | 接下来做什么 |
| --- | --- | --- |
| `not tried — the check of cases without the code failed`、`the translations differ`、`the translations were not compared`、`the model was not checked`、`the rule applies at no step of the model` 或 `TLC was stopped after <n> seconds while it listed the model's steps` | 不涉及代码的检查没有全部成立，所以没有制作副本 | 见原因所指的那一行 |
| `not tried — the binding failed: <cause>` | 在副本建好之前绑定就失败了：它没有模块也没有探针（如步骤 5 之前），它的声明没有指名 `files`，或者副本（缺陷的副本，或项目代码的副本，没有后者就不尝试任何留存缺陷）无法制作 | 步骤 5 之前，无需操作。否则修正原因所指的东西 |
| `not caught — every violation on this copy was also found on the code as it stands` | TLC 发现了违规，但每一次都在没有植入缺陷时出现过。下方不列序列 | 保留该缺陷。代码现状已经以同样的方式破坏了规则，所以这次运行无法表明守卫能抓住它。代码改动后会再次试验它 |
| `not caught — the code gave no effect the rule forbids in <n> steps tested`，有些步不同时还带有 `; <k> did not give the model's effect`；有探针时为 `… in <n> records judged`，成立时还带有 `; <m> not matched`、`; the tests ended with status <s>` 和 `; the tests left processes running when they ended` | 带着这个留存缺陷，被判定的记录都没有给出规则禁止的效果 | 如果测试没有触发缺陷，就让测试走到能触发缺陷的路径。使用模块时，可以声明缺少的值，与用户一起为最短路径没有覆盖的事件序列添加一个允许用例，或改选模块能触发且检验同一观测点的缺陷。原缺陷用来暴露暂时违规时，替代它的缺陷仍须在返回前恢复预期状态。如果测试已经触发违规，就在违规发生时记录其效果。如果测试触发了缺陷却没有引发违规，且两个副本得出了规则允许的同一结果，就按上文所述比较原因。如果缺陷导致了不同的结果，但规则仍允许这个结果，就另选一个会破坏规则的缺陷 |
| `not caught — the patch does not apply: <cause>` | 它指名的某个文件没有被复制或不是文本，或者某个改动块在哪里都不匹配：代码已经移动了 | 在今天的代码上写一个替代者，再现同样的禁止用例。在让守卫跟上变更时，只有补丁不再能应用的缺陷才可以被替换 |
| `not caught — the patch changes nothing` | 打上补丁之后，每个被复制的文件都与原来一样 | 写一个能改变代码所做之事的补丁 |
| `not caught — the binding failed: <cause>` | 带着这个留存缺陷，某条命令或模块失败了 | 如果原因指出某个值超出了它声明的类型，说明声明对出错的代码返回的东西来说太窄了：放宽它，并重新起草转译。若只有这个缺陷导致失败，选一个让代码仍能构建和运行、只改变它做什么的留存缺陷 |
| `not caught — a timeout: not done after <n> seconds`、`a timeout: the tests were not done after <n> seconds`、`TLC was stopped after <n> seconds while it judged the records`、`TLC ran out of memory while it judged the records` | 带着这个留存缺陷，某条命令、副本的进程、测试命令或 TLC 被停止了 | 选一个不会让代码挂起的留存缺陷 |
| `not caught — a project file was loaded from outside the copy: <path>` | 带着这个留存缺陷，模块访问了 `files` 没有列出的项目文件 | 把它加进 `files` |
| `not caught — the translations judge a sequence of records differently: …`、`TLC was stopped after <n> second[s] while it judged the records under translation <name>`、`TLC ran out of memory while it judged the records under translation <name>` | 带着这个留存缺陷，并非每份判定了记录的转译都找到了被禁止的效果：它们对某个序列的判定不同，或者另一份转译的运行在判定它之前被停止了。它们判定不同的序列打印在这一行之下，与 `Result:` 下的一样 | 见[结果为什么是 Inconclusive](#结果为什么是-inconclusive)下的同样原因 |

对于 `Forbidden case "<label>": reproduced by no kept fault`：

- 如果每个留存缺陷都是 `not tried`，先解决让它们没有被尝试的原因。
- 否则，写一个让代码做该用例说绝不能发生之事的留存缺陷，或者修好本应做到这一点的那个。有模块时，模块会在每个缺陷的副本上引发该用例；只有探针时，必须有一个测试在缺陷的副本上以该用例的各步开头。
- 仅在带有该缺陷的副本上出现的违规可能在别处抓住这个缺陷，却没有再现这个用例。

指名声明的 `code` 之外的路径或探针的补丁，或者不是所允许那种统一 diff 的补丁，不属于这些情况：守卫 `Cannot be checked`（见 [formats.md](formats.zh-CN.md)）。

## 守卫为什么不通过

| 原因 | 接下来做什么 |
| --- | --- |
| `not approved` | 见 `Approval` 一行 |
| `the check of cases without the code failed` | 见[用例检查为什么失败](#用例检查为什么失败) |
| `only one translation` | 守卫只有在两份或更多转译一致时才通过。按步骤 3 检查能否重新起草 |
| `the translations differ`、`the translations were not compared` | 见[区分序列](#区分序列)和[结果为什么是 Inconclusive](#结果为什么是-inconclusive) |
| `the result is <result>` | 见[各种结果](#各种结果)；对于带有 `the proofs were not accepted` 的 `Inconclusive`，见[证明为什么不被接受](#证明为什么不被接受) |
| `no kept fault` | 步骤 5：守卫的每个禁止用例都需要一个留存缺陷 |
| `kept fault <name> not caught`、`kept fault <name> not tried` | 见[留存缺陷与禁止用例](#留存缺陷与禁止用例) |
| `forbidden case "<label>" reproduced by no kept fault` | 同上 |
| `the agent changed what a person approves: <path>` | 见[跟上变更的守卫](#跟上变更的守卫) |
| `brought in step: run again on the committed revision`、`brought in step, not committed: <path>` | 同上 |

只有以下各项都成立时，守卫才通过：

- 批准是当前的；
- 每份转译都允许每个允许的用例并禁止每个禁止的用例；
- 它有两份或更多转译，并且它们一致；
- 结果是 `Rule proved, code validated`，这需要证明被接受；
- 它至少有一个留存缺陷，并且每一个都被抓住；
- 项目自身代码没有触发的每个禁止用例都由留存缺陷再现；
- 在这次运行中没有代理改动过任何文件。

留存缺陷取自检查记录时，由记录提供每个缺陷都被抓住、它们再现了每个禁止用例这两点；留存缺陷的数目仍按守卫现在的样子计算。

## 检查记录

检查完一个守卫之后，`spex verify` 写入守卫的**检查记录** `guards/<guard>/checked.json`：工具对这个守卫确立了什么，按它们读过的内容记录（见 [formats.zh-CN.md](formats.zh-CN.md#检查记录)）。
如果记录行提示重新验证，请按提示操作后再把记录与变更一起提交。
它有三个部分，每一部分只在被确立时才出现：

- `model`，守卫**模型**的摘要：它的守卫条目、规则以及两者引用的每个条目的文字，它的守卫文件，它的绑定的 `binding.yaml`，以及它的转译和证明，连同 Spex、TLC 和证明系统的版本。在每份转译下各用例都成立、各转译一致、TLC 检查了模型并发现规则得到遵守且在某一步适用、证明被接受时写入。
- `code`，守卫**代码**的摘要：声明的 `code` 所指的文件，否则是 `files` 中每一个不是探针的文件。守卫通过时写入。
- `faults`，留存缺陷各项**输入**的摘要：`model` 和 `code` 的摘要、绑定文件夹中的每个文件、每个探针和每个留存缺陷。在这次运行试验了每个留存缺陷并都抓住、再现了每个禁止用例、且重新写入 `code` 部分时写入；留存缺陷取自记录时保留；其他情况下去掉。

下一次运行把记录与守卫的现状相比较。
可读记录的 `model` 部分存有当前模型的摘要时，模型就与记录相符。记录中的 Spex、TLC 和证明系统版本不影响复用。
记录的 `faults` 部分存有留存缺陷各项输入的摘要时，留存缺陷就与记录相符；模型或代码不符时，它不可能相符。

| 检查记录 | 运行什么 |
| --- | --- |
| 与模型相符，与代码相符或没有 `code` 部分，并且与留存缺陷相符 | 验证代码；形式、用例、转译之间的比较、模型、证明和留存缺陷都取自记录 |
| 与模型相符，与代码相符或没有 `code` 部分，但与留存缺陷不符 | 除形式、用例、转译之间的比较、模型和证明的检查之外的每一项检查，那些取自记录 |
| 与模型相符，与代码不符 | 给了 `--revise` 时，先让守卫跟上变更（见[跟上变更的守卫](#跟上变更的守卫)），然后运行每一项检查；没给时，同上一行，区块写着 `Not brought in step: --revise is not given.` |
| 与模型不符，并且存有一个不同的 `code` 部分 | 每一项检查，不调用代理；区块写着 `Not brought in step again: the change already revises the guard.` |
| 与模型不符；缺失；无法读取 | 每一项检查 |

记录提交之后什么都没有改变时，从守卫的 `Approval:` 一行起：

```text
  Approval: approved
  Not run again: the model check and the proofs, as the check record holds them.
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

这时它的 `assumes:` 各行以 `the check record is true of this model: not checked` 和 `the check record is true of these kept faults: not checked` 结束，区块在版本各行之后写着 `Not run again: the kept faults, as the check record holds them.`：结果依赖于存有这份记录的提交。
如果需要重新进行检查记录会让它跳过的检查，例如更换了证明系统之后，或改动了检查记录各项摘要之外的测试或辅助文件之后，就运行 `spex verify --full <guard>`。它不调用代理，只更新这个守卫的记录。

不是 `spex verify` 所写形式的记录算作没有记录。
两个各自改变了守卫模型的分支合并之后，记录中有一处冲突；运行会说明这一点，检查一切，并重新写入它：

```text
  Approval: approved
  Check record: cannot be read — guards/lock-9/checked.json: not readable as JSON
  Check record: written, commit guards/lock-9/checked.json
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
```

提交它写入的记录。

守卫的条目、用例各步和批准记录都显示在变更的差异中：有人运行了 `spex approve` 时 `approval.json` 会改变，用例的各步改变时 `guard.yaml` 会改变。
没有工具检查各步是否说出了用例的平实文字所说的内容，所以把那些步骤连同文字一起给用户看。

## 跟上变更的守卫

如果某个守卫的检查记录与它的模型相符、与它的代码不符，并且给了 `spex verify --revise`，它会在检查该守卫之前，在项目根目录运行变量 `SPEX_AGENT` 所含的命令。
`--revise` 与 `--full` 同时给出时会被拒绝，报告 `spex verify: --revise cannot be given with --full`；`SPEX_AGENT` 不含任何词时也会被拒绝，报告 `spex verify: --revise needs an agent — name its command in SPEX_AGENT`；两种拒绝都不检查任何守卫。
它在标准输入上给命令这段文字，针对该守卫和它的规则：

```text
Bring the guard lock-9 in step with the code its rule lock-3 depends on.
That code has changed since the guard last passed.
Follow the guard skill's step for bringing a guard in step.
Commit what you revise, with the check record `spex verify` leaves.
```

命令运行时的环境是 `spex verify` 得到的环境去掉 `SPEX_AGENT`，所以它运行的 `spex verify` 无论带什么选项都不能调用代理。
它不显示命令的任何输出。
不加 `--revise` 时，不论 `SPEX_AGENT` 含有什么，它都不调用代理，按守卫现在的样子检查它，并在规则的语句之下说明这一点：

```text
  Not brought in step: --revise is not given.
  Approval: approved
```

命令结束时，`spex verify` 把项目的文件和 `HEAD` 所指的提交与之前的样子相比较，在 `Revised by the agent:` 之下列出命令改动、新增或删除的每个路径，或者写 `Brought in step: nothing revised.`，然后检查修订后的守卫。
命令改动了其模型、代码或检查记录的守卫不从它的记录中取用任何东西：每一项检查都在它上面运行。
代理修订过的守卫在那次运行中不通过：修订与对它的检查是分开的两次运行。
一次运行中，如果代理修订了它触及的每个路径，提交了每一个，没有留下其他未提交的改动，没有改动它不能改动的东西，并且它的命令没有失败，这次运行就**适合发布**：它以 `Guards were brought in step: run again on the committed revision.` 结束，退出状态为 `3`。
Spex 在命令之后写入的检查记录也算在改动之中：它与代理提交的那份不同时，它就是未提交的，这次运行就不适合发布。
所以代理只对指定的守卫运行 `spex verify <guard>`，并把它修订的东西连同那次运行留下的记录一起提交。
这里代理在代码移动后的位置重新植入了留存缺陷，并把它连同记录一起提交：

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    guards/lock-9/checked.json
    guards/lock-9/faults/grants-twice.patch
  Approval: approved
  Cases, without the code: each of 2 translations allows the 2 permitted cases and forbids the 1 forbidden case
  Translations against each other: 2 translations, in agreement at every step TLC reached
  On the model: TLC 2.19 checked every state the model of translation a reaches: 13 states, 52 steps; the rule applied at 24 steps
    TLC's own estimate of the chance it missed a state: 1.4E-16
  Proofs: accepted — the proof system 451dd89 proved, for any values, that each model keeps the rule and b agrees with a
  On the code: 52 steps tested, each after a shortest sequence from a fresh start: each gave the model's effect
    the 2 permitted cases went as their steps state
    156 records in 55 sequences: 156 matched, 0 not judged; the rule applied at 76; they reached 52 of the model's 52 steps
  Result: Rule proved, code validated
```

以及在它的假定和版本之后，区块和运行的结尾：

```text
  Forbidden case "a second taker gets the lock": reproduced by kept fault grants-twice
    grants-twice: the module, the forbidden case "a second taker gets the lock"
  Does not pass — brought in step: run again on the committed revision

0 of 1 guards pass.
Guards were brought in step: run again on the committed revision.
```

作业只能在退出状态为 `3` 时发布代理的提交；下一次运行在那个提交上进行、不加 `--revise`，由它检查这些提交。

运行不适合发布时，它的退出状态为 `1`，一行 `Not fit to publish:` 指出每个原因，最后一行说不要发布。
这里代理重新植入了留存缺陷，提交时却没有带上检查记录：

```text
Protect critical behavior on every change

lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    guards/lock-9/faults/grants-twice.patch
  Approval: approved
  Check record: written, commit guards/lock-9/checked.json
  …
  Does not pass — brought in step: run again on the committed revision

0 of 1 guards pass.
Not fit to publish: changed outside the agent's revision, not committed: guards/lock-9/checked.json
Guards were brought in step, not fit to publish: do not publish the agent's commits.
```

这里代理改动了规则所依赖的代码（这是它绝不能做的），并留下另一个未提交的文件：

```text
lock-9 — checks the rule lock-3:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.
  Revised by the agent:
    lib/lock.mjs
    src/lock.mjs
  Result: Inconclusive
    the agent changed code the rule depends on: src/lock.mjs
  Does not pass — the result is Inconclusive

0 of 1 guards pass.
Not fit to publish: an agent changed what it may not: src/lock.mjs
Not fit to publish: not committed: lib/lock.mjs
Guards were brought in step, not fit to publish: do not publish the agent's commits.
```

| 打印的内容 | 含义 | 下一步 |
| --- | --- | --- |
| `the agent changed code the rule depends on: <path>` | 代理改动了某个守卫的规则所依赖的代码中的一个文件。不再进一步检查该守卫 | 代理让守卫跟上代码；它绝不改动代码。丢弃代理对那个文件的改动 |
| `the agent changed a kept fault that still applied: <path>`、`the agent changed another guard's kept fault: <path>` | 代理改动了这个守卫的一个补丁仍能应用的留存缺陷，或另一个守卫的任何留存缺陷 | 丢弃那个改动。只有补丁不再能应用的缺陷才可以被替换，并且只能是这个守卫的 |
| `the agent's command could not start: <cause>`、`… was stopped after <n> seconds`、`… ended with status <n>`、`… was ended before it finished` | 命令失败 | 给用户看；修正 `SPEX_AGENT` 或代理的设置 |
| `Approval: not approved — the agent wrote the approval record`、`the agent changed what a person approves: <path>` | 代理改动了某个守卫所批准的条目，或某份批准记录 | 只有用户的同意才能批准。丢弃那个改动，或者让用户审查它并批准 |
| `brought in step, not committed: <path>` | 代理修订了一个路径却没有提交它 | 代理要提交它所修订的东西 |
| `Not fit to publish: changed outside the agent's revision, not committed: <path>` | 工作文件夹中还有别的东西没有提交。如果这个路径是守卫自己的 `checked.json`，那就是代理没有提交检查记录，或者提交的不是 `spex verify` 随后写入的那一份 | 代理运行 `spex verify <guard>`，并把它留下的记录连同修订一起提交。其他情况下，在运行之前提交或丢弃那个改动 |
| `the agent changed another guard's check record: <path>` | 代理改动、新增或删除了一个它并非为之被调用的守卫的检查记录 | 丢弃那个改动：只有 `spex verify` 在检查某个守卫的运行中才写入它的记录 |
| `Not fit to publish: guard <guard> could not be read` | 在某条命令之前或之后，某个守卫的声明、守卫文件或条目无法读取 | 修正该守卫自己的区块所指出的东西 |

## 保留工具运行过的东西

`spex verify --output <folder> [<guard>…]` 会为它检查的每个守卫留下 `<folder>/<guard>/`，这些文件夹在检查第一个守卫之前重新建立。
文件 `spex-verify.txt` 标明这个文件夹是 `spex verify` 留下的，`report.json` 是供程序读取的守卫报告：你自己读打印出的报告。
到达 TLC 的守卫在它们旁边还有：

| 文件夹 | 内容 |
| --- | --- |
| `form-<translation>` | 单独读取一份转译 |
| `cases` | 每份转译之下的用例 |
| `compare` | 并排的各份转译 |
| `model` | 第一份转译的模型，TLC 列出其各步的表在 `SpexModel.dump` 中 |
| `steps` | 规则在模型上被破坏而代码将被验证时：对该模型的第二次运行，不检查任何关于规则的内容，完整的各步的表在 `SpexModel.dump` 中，而 `model` 中的表只到违反之处 |
| `records`、`records~<k>`、`records-<fault>`、`records-<fault>~<k>` | 项目代码和每个留存缺陷副本的记录，由 TLC 依据 `SpexRecords.tla` 判定，每 100,000 条记录或 20,000 条不同的记录一次运行 |
| `lines`、`lines-<fault>` | 测试写下的每个 `<name>.jsonl` 文件，逐字节不变 |
| `statements/` | 证明检查一开始就有 `Declaration.tla`、每份转译和各自的 `SpexStatements_<n>.tla`，即使没有证明文件或 TLAPM 也一样 |
| `proofs-<n>/parse` | TLC 的解析器读取转译 `<n>` 的证明文件，带有 `SpexStatements_<n>.tla`、`Declaration.tla` 和每份转译 |
| `proofs-<n>/prove` | 证明系统处理那个证明文件，带有 `SpexProved_<n>.tla`，它的输出在 `<n>_proofs.tlapm` 中 |

如果另一份转译也判定了记录，它的各次运行保留在运行名字后面加上 `@<translation>` 的文件夹中，如 `records@b` 和 `records-<fault>@b`。
只有工具实际处理过的证明文件才有 `proofs-<n>` 文件夹。
在这些文件夹旁边，`sequences.txt` 和 `sequences-<fault>.txt` 列出每个序列，附上它的运行、它在其中的编号、它的名字、它是否完整、它的记录以及交给 TLC 的记录，然后是每条被拒绝的行，以及测试命令及其状态和秒数。
对于既有模块又有探针的绑定，模块的序列在前，然后是测试的：

```text
records 1: the module, the permitted case "a second taker waits": whole; 2 records, 2 handed to TLC
records 2: the module, the forbidden case "a second taker gets the lock": whole; 2 records, 2 handed to TLC
records 3: the module, the permitted case "the first waiting user is next": whole; 4 records, 4 handed to TLC
records 4: the module, step 1 of the model: whole; 1 record, 1 handed to TLC
```

```text
records 56: "a second taker waits" (12112.jsonl, seq "1"): whole; 2 records, 2 handed to TLC
records 57: "the first waiting user is next" (12112.jsonl, seq "2"): whole; 4 records, 4 handed to TLC
records 58: "a lock left free" (12112.jsonl, seq "3"): whole; 3 records, 3 handed to TLC
test command: node --test 'test/*.test.mjs': status 0, 0.1 seconds
```

这样，`lines/` 中的一行可以在 `sequences.txt` 中、在 `SpexRecords.tla` 里它的序列上方的注释中找到，它的记录则在那个文件的 `SpexRecord` 中。
工具每次运行的文件夹里有它读取的文件、它的输出，以及 `command.txt`，即确切的命令行。
模型那次运行的：

```text
# Run in this folder, with java-tmp empty and no states folder,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexModel.user -dump SpexModel.dump -config SpexModel.cfg SpexModel
```

对记录那次运行的：

```text
# Run in this folder, with java-tmp empty and no states folder,
# and without JAVA_TOOL_OPTIONS, _JAVA_OPTIONS and JDK_JAVA_OPTIONS.
<java> -XX:+UseParallelGC -XX:-UsePerfData -Djava.io.tmpdir=java-tmp -cp <jar> tlc2.TLC -tool -workers 1 -fp 0 -metadir states -userFile SpexRecords.user -config SpexRecords.cfg SpexRecords
```

证明系统在 `a_proofs.tla` 上那次运行的：

```text
# Run in this folder, with cache and tmp empty, TMPDIR set to tmp,
# and no variable whose name starts with TLAPM.
<tlapm> --strict --cache-dir cache a_proofs.tla SpexProved_a.tla
```

`<java>`、`<jar>` 和 `<tlapm>` 代表这台机器上的绝对路径。
这样任何人都可以不用 Spex 重新运行每一步，并阅读这些工具评判的那些文件。
这个文件夹必须在项目之外，不论 Git 是否忽略项目内的某个文件夹：`spex verify` 除检查记录外不在项目中写入任何东西，而守卫会原样复制其绑定所列的文件夹。
如果旧版本曾把保留的输出留在项目内某个被忽略的文件夹里，请把它移走或删除一次。
第二次运行会替换 `<folder>/<guard>`；同名而不是 `spex verify` 建立的文件夹会被拒绝。
用户想看检查了什么时，把它提供给他们。

对于还没有转译的守卫，这次运行到不了 TLC，也不需要 Java。
它以 `Cannot be checked — guards/<guard>/translations: no translation; a guard needs two or more` 结束，并留下 `<folder>/<guard>/`，其中有 `spex-verify.txt`、`report.json` 和 `Declaration.tla`，后者即 TLA+ 形式的声明。
步骤 3 和步骤 6 改从 `spex guard bundle` 取得 TLA+ 形式的声明和陈述，它什么都不运行（见 [spex guard bundle 写出什么](#spex-guard-bundle-写出什么)）。
留存缺陷取自记录时，不会留下 `records-<fault>`、`lines-<fault>` 或 `sequences-<fault>.txt`：要保留它们，就加上 `--full`。

## 命令如何结束

用法行是 `Usage: spex verify [--full | --revise] [--output <folder>] [<guard>…]`。

| 情形 | 退出状态 |
| --- | --- |
| 它检查的每个守卫都通过，或者 `No guards under guards/.` | `0` |
| 某个代理的命令修订了文件，并且这次运行适合发布 | `3` |
| 某个守卫不通过或无法被检查；某个代理的命令修订了文件而这次运行不适合发布；某个名字不是守卫；未知的选项；它拒绝的 `--output`；无法写下的 `report.json`，它在报告之后指出；与 `--full` 同时给出、或 `SPEX_AGENT` 没有指名代理时的 `--revise`；操作系统的临时文件夹位于项目中，`spex verify: the OS temp folder <path> lies in the project — point TMPDIR, or TEMP and TMP on Windows, at a folder outside it`；Node 早于 22.15 | `1` |
| 中断（SIGINT） | `130` |
| 退出（SIGQUIT） | `131` |
| 结束请求（SIGTERM）；挂断（SIGHUP） | `143`；`129` |

收到这四个信号中的任何一个时，`spex verify` 先停止它启动的每个进程，并删除每个临时文件夹。
报告的第一行是标题 `Protect critical behavior on every change`，最后一行是 `<p> of <n> guards pass.`；代理修订过文件时，最后是其后说明是否发布的那一行。

## spex approve 打印什么

`spex approve <guard>` 不提任何问题，既不运行 TLC，也不运行证明系统或代码。
按步骤 6 展示完整输入、用例及其各步。除非用户在本次对话中明确授权你批准这些输入，否则报告 `awaiting approval`（等待批准）并停下。
批准前后运行 `spex verify <guard>`。
它记录用户所批准的东西：守卫条目、规则以及两者引用的每个条目，别无其他。
转译、证明、留存缺陷、绑定以及守卫文件中用例的各步都不在批准之内。
第一次批准、上一份记录无法读取以及给出 `--full`（放在守卫之前或之后均可）时，它依次打印完整的审阅：

1. `<guard> — the guard item:`，其下是守卫条目的语句；
2. `<behavior item> — the rule:`，其下是规则的语句；
3. 按条目中的顺序打印每个用例，写作 `<kind> — <label>`，其下是它的平实文字，再下面是守卫文件中它的各步，每一步带着它写明的效果；
4. `Also recorded, not printed here:`，其下为记录所含的其他每个条目各一行，即守卫条目或规则所引用的每个条目；
5. 守卫相对于上一份记录的状况：`First approval.`、`Since the last approval:`（其下是 `changed: …`、`added: …` 和 `gone: …` 各行），或 `The last record cannot be read — <path>: <cause>.`；
6. 记录写入之后，打印 `Approved <guard> — commit guards/<guard>/approval.json.`。

给出 `--full` 而自上次批准以来没有任何变化时，它什么都不写，并以这一行代替第 5 和第 6 项结束：`Nothing changed since the last approval: guards/<guard>/approval.json stands as it was.`
如果记录在一个布局不同的文件中存有同样的摘要，例如早先版本在条目的摘要旁边还写了文件的摘要，它会在第 5 项打印 `Nothing changed since the last approval.`，并重新写入记录。

其余情况下，它打印自上次批准以来变了什么，代替第 1 至第 5 项：

1. 没有任何变化时，只打印与给出 `--full` 时相同的那一行，什么都不写；记录布局不同时，只打印 `Nothing changed since the last approval.`，并重新写入记录；
2. `<guard> — checks the rule <rule id>. Since the last approval:`；
3. 按标签的排序，为每个已改变、新增或消失的条目各打印一项：`changed: <label> — <path>`，其下是早先文本与当前文本合成的一份标记文本；`added: <label> — <path>`，其下是当前文本；或 `gone: <label>`，其下是早先文本；
4. 守卫条目改变或新增时，像上面第 3 项那样打印每个用例及其各步；
5. 有未变条目时，打印 `Unchanged, not printed here:`，其下每个未变条目一行 `<label> — <path>`；
6. 未打印用例时，打印 `Not an approved input, not compared: the steps of its cases — <path of the guard file>`；
7. `To see the rule and every case with its steps: spex approve --full <guard>`。

在标记文本中，只有早先文本含有的词放在 `[-` 与 `-]` 之间，只有当前文本含有的词放在 `{+` 与 `+}` 之间；在同一打印行内，消失的词位于新增的词之前。
跨行时，消失的词放在其所在行中下一个保留的词所在的行；其后没有保留的词时，放在最后一个保留的词之后。因此 `a X b` 改为分两行的 `a Y` 与 `b` 时，打印 `a {+Y+}`，下一行是 `[-X-] b`。
含有标记的每一行，以及两个在两份文本中都相邻匹配的词之间空白或换行不同的每一行，连同其相邻行都会保留，其余各行每一段以一行 `…` 代替；跨行的标记在每行末尾关闭，并在下一行开头重新打开。
有这样的空白或换行不同时，该项以 `white space or line breaks also differ` 一行结束。
折行只在空白处断开，并保留条目自身的换行与空白。
条目本身含有的 `[-`、`-]`、`{+`、`+}`、反斜杠，或单独一个 `…` 的行，打印时前面加一个反斜杠。
只有空白或换行不同时，该项写 `only white space or line breaks differ; as it stands:`，其下是当前文本。
早先文本是上一份记录所存摘要对应的那个条目，在仓库已持有的历史中、从 `HEAD` 可达的某个提交里找到，无论其文件当时位于何处；不会抓取任何内容。
没有提交含有它、项目不是 Git 仓库、Git 无法运行，或仓库是部分克隆而 Git 早于 2.45 时，已改变的项写 `earlier wording unavailable; as it stands:`，其下是当前文本，消失的项写 `earlier wording unavailable`；批准照样记录。

成功时以 `0` 退出。
如果写入失败，标准输出中保留审阅内容，标准错误中给出原因，命令以 `1` 退出，不打印 `Approved` 行。
对于无法被检查的守卫，它以 `1` 退出并给出原因，什么都不写。
在每个用例之下打印各步，是为了让用户能看到它们说的是文字所说的内容：没有工具检查这一点。

它为那个虚构守卫打印的内容：

```text
lock-9 — the guard item:
  When `spex verify` checks the lock, it shall find that a held lock stays with its holder [lock-3],
  reading the rule by these cases:

lock-3 — the rule:
  While a user holds the lock, when another user takes it, the lock shall stay with its holder,
  refuse the taker and report the taker among those waiting, as [lock-4] orders them.

permitted — a second taker waits
  ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and
  bob waits
    1. take who=ann -> granted=true
    2. take who=bob -> granted=false holder=ann waiting={bob}

forbidden — a second taker gets the lock
  the same two takes, ending with the lock granted
    1. take who=ann
    2. take who=bob -> granted=true

permitted — the first waiting user is next
  ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits
    1. take who=ann
    2. take who=cy
    3. take who=bob
    4. leave who=ann -> holder=bob queue=1

Also recorded, not printed here:
  item lock-4

First approval.
Approved lock-9 — commit guards/lock-9/approval.json.
```

那份记录提交之后，把 `lock-4`（位于 `specs/packages/lock.md`）的一个词改掉，它打印：

```text
lock-9 — checks the rule lock-3. Since the last approval:

changed: item lock-4 — specs/packages/lock.md
  …

  When the holder leaves, the lock shall pass to the waiting user who [-comes-] {+ranks+} first
  among ann, bob and cy.

Unchanged, not printed here:
  item lock-3 — specs/packages/lock.md
  item lock-9 — specs/packages/lock.md

Not an approved input, not compared: the steps of its cases — guards/lock-9/guard.yaml

To see the rule and every case with its steps: spex approve --full lock-9
Approved lock-9 — commit guards/lock-9/approval.json.
```

这种审阅是给之前批准过该守卫的人看的；代用户批准之前，它绝不能代替向用户完整展示每一项输入。

## spex guard bundle 写出什么

`spex guard bundle [--provers] <guard> <folder>` 把 Drafter 或 Prover 要读的东西写进项目之外的一个新文件夹或空文件夹。
它不检查任何守卫，既不运行 TLC，也不运行证明系统或代码，不在项目中写入任何东西。
每个文件都是只读的；已有内容的文件夹会被拒绝：它不替换任何东西。

| 运行 | 写入 `<folder>` | 打印 |
| --- | --- | --- |
| `spex guard bundle <guard> <folder>`，有无转译均可 | `rule.md`、`guard-item.md`，这两个条目引用的其他每个条目各一个 `cited/<id>.md`，含 `binding.yaml` 的 `values` 和 `events` 及其注释的 `declaration.yaml`，`Declaration.tla`，以及规则所依赖代码的每个文件各一个 `code/<path>` | `Drafters' bundle of <guard>: <folder>`、`Rule: <id>`、`Guard item: <id>`、`Cited items: <ids>` 或 `none`、`Code: <n> files`、`Facts: <digest>` |
| `spex guard bundle --provers <guard> <folder>`，至少有一份转译 | 同样的三类条目文件，以及 `statements/`，其中有 `Declaration.tla`、每份转译和各自的 `SpexStatements_<n>.tla` | `Provers' bundle of <guard>: <folder>`、`Translations: <names>`、`First in name order: <name>` |

`Facts:` 摘要随以下内容变化：规则、守卫条目及其用例、这两者引用的条目，声明的集合、事件、参数或效果字段，其 `values` 或 `events` 中的注释，以及规则所依赖的代码。
`guard.yaml` 中的步骤、已声明的值、转译、证明文件、留存缺陷以及不属于规则所依赖代码的文件都不改变它。

| 标准错误上的行，退出状态 `1` | 下一步 |
| --- | --- |
| `spex guard bundle: <guard> cannot be read — <cause>` | 改正原因在条目、声明或守卫文件中指出的东西。使用 `--provers` 时，没有转译的守卫还没有可证明的东西 |
| `spex guard bundle: <name> is no guard under guards/` | 给出守卫条目的 ID |
| `spex guard bundle: <folder>: the folder lies in the project — name a folder outside it` | 指定项目之外的文件夹 |
| `spex guard bundle: <folder>: the folder is not empty — name a new or empty folder` | 指定一个新文件夹：先前的文件包保持原样 |
| `spex: unknown command guard — …` | 这个 CLI 没有 `spex guard bundle`：报告它的版本并停止，见前提条件 |
