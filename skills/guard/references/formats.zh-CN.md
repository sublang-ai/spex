<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=6e4c2cc2590bd7b0a8e4b75271aa9d617d97f2d67877f193420766352dd0f430 own=3f0ee7fa32902bb115711d6dfb9d5fa87e6afb8670e7d5799d5c9fc1e3174a93 -->
> 本文件是 `formats.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# 守卫的文件

构成一个守卫的每个条目和文件的形式，即 `spex verify` 和 `spex approve` 读取它们的方式。
守卫是 `spex verify` 执行的一个测试条目，连同 `guards/<its ID>/` 下说明如何执行的文件。
这个条目是**守卫条目**，`guard.yaml` 是**守卫文件**，**规则**是守卫检查的那一个行为条目。
本文件从头到尾以一个守卫为例：Spex 自己的第一个守卫 `environments-56`，它检查一次安装放进项目的规格，在之后的安装带来另一个包的同名规格时，仍保有它的路径。
它的转译和证明没有在这里给出：[转译](#转译)和[证明](#证明)两节用一条虚构的规则代替，这样这个守卫的任何 Drafter 都不会读到它的转译。

## 目录

- [文件的位置](#文件的位置)
- [条目](#条目)
- [类型和值](#类型和值)
- [声明：binding.yaml](#声明bindingyaml)
- [TLA+ 形式的声明](#tla-形式的声明)
- [守卫文件：guard.yaml](#守卫文件guardyaml)
- [转译](#转译)
- [证明](#证明)
- [模块：binding.mjs](#模块bindingmjs)
- [探针](#探针)
- [留存缺陷](#留存缺陷)
- [绑定的审查说明](#绑定的审查说明)
- [批准记录](#批准记录)
- [检查记录](#检查记录)
- [绑定有模块之前](#绑定有模块之前)

## 文件的位置

根目录是 Git 仓库的顶层文件夹；没有仓库时是当前文件夹。

| 保存的内容 | 位置 |
| --- | --- |
| 规则，以及带着用例的守卫条目 | 同一个规格包 `specs/packages/<package>.md` |
| 守卫文件：它的绑定、时间限度和每个用例的各步 | `guards/<guard>/guard.yaml` |
| 每份转译，一个 TLA+ 文件 | `guards/<guard>/translations/<name>.tla` |
| 每份转译的证明文件，一个 TLA+ 文件 | `guards/<guard>/proofs/<name>_proofs.tla` |
| 每个留存缺陷 | `guards/<guard>/faults/<name>.patch` |
| 批准记录，只由 `spex approve` 写入 | `guards/<guard>/approval.json` |
| 检查记录，只由 `spex verify` 写入 | `guards/<guard>/checked.json` |
| 绑定的声明和模块 | `guards/bindings/<binding>/binding.yaml` 和 `binding.mjs` |
| 共用的绑定审查说明 | `guards/bindings/<binding>/review.md` |
| 绑定的探针 | 它的声明中 `probes` 所指名的路径：在绑定的文件夹中，或者在一次运行所复制的文件之中，项目的测试从哪里构建就放在哪里 |

- `<guard>` 是守卫条目的 ID，例如 `environments-56`。
- 直接位于 `guards/` 下、除 `bindings` 之外的每个文件夹都是一个守卫。没有 `guard.yaml` 的文件夹会被报告为 `Cannot be checked — guards/<name>/guard.yaml: not found`，所以不要在那里放别的文件夹。
- 守卫的文件夹只放 `guard.yaml`、`translations/`、`proofs/`、`faults/`、`approval.json` 和 `checked.json`，不放别的东西。`translations/` 只放 `<name>.tla` 文件，`proofs/` 只放 `<name>_proofs.tla` 文件，`faults/` 只放 `<name>.patch` 文件。除 `.DS_Store` 文件之外，任何其他条目都是错误。
- 证明文件的 `<name>` 是该守卫某份转译的名字。不对应任何转译的证明文件是错误：`guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; a proof file is named after the translation it proves`。
- 绑定的文件夹里有 `binding.yaml`。它可以没有 `binding.mjs`：直到本技能的步骤 5（见[绑定有模块之前](#绑定有模块之前)），以及在绑定只有探针时一直如此（见[探针](#探针)）。绑定文件夹里的文件都不经批准：`spex verify` 在每次运行时检查绑定。
- 守卫、绑定或留存缺陷的名字由字母、数字、`.`、`_` 和 `-` 组成，以字母或数字开头。转译的名字限制更严（见[转译](#转译)）。
- 两个 YAML 文件都写有 `format: 1`。本文件没有提到的键是错误。
- 转译、它们的证明文件和留存缺陷按名字顺序读取。名字顺序中的第一份转译，就是其模型被检查、代码对照它接受验证的那一份，也是其他每份转译都要被证明与之一致的那一份。

## 条目

一个规格包是一个 Markdown 文件，依次包含 `Intent`、`External Behavior`、可选的 `Internal Behavior` 和 `Verification` 各节。
一个条目是一个以其 ID `<package>-<N>` 为文字的标题，后面跟一条 GEARS 语句：

```text
[Where <fixed conditions>] [While <state>] [When <trigger>] <subject> shall <behavior>.
```

| 条目 | 位置 | 内容 |
| --- | --- | --- |
| 规则，一个行为条目 | `External Behavior` 或 `Internal Behavior` | 一项要求，以系统为主语 |
| 守卫条目 | `Verification`，同一文件 | 一个测试条目，说明 `spex verify` 应当发现什么，引用规则而不引用该文件的其他行为条目，并列出用例 |

引用是指向条目标题的链接，以 ID 作为链接文字：`[[environments-55](#environments-55)]`。
一次批准涵盖守卫条目、规则，以及两者直接引用的每一个条目，别无其他：用户批准的是规则和用例。
如果项目使用 `spex lint`，写完条目后运行它。

**规则是一项要求。**
如果要守卫的行为只是某个较长条目中的一个分句，先把那个条目拆开：把这个分句移到它自己的条目中，并让旧条目引用它。
在本例中，规则原本是说明安装如何放置规格的那个条目中的一个分句；它成了 `environments-55`。

**代码说明每个事件给出什么。**
一份转译除了规则之外还包含一个模型：就规则所依赖的范围而言，代码在每个事件上做了什么。
Drafter 从声明在 `code` 之下指名的代码中读出它，所以条目不必说明每个事件给出什么：规则说明要求什么，用例说明用户的本意。
本例的规则引用了 `environments-41`，即说明安装如何放置规格的那个条目，因为规则谈到的是该条目放置的副本。

**一个用例**是守卫条目列表中的一项：

```text
- permitted — <label>: <the case in plain words>;
- forbidden — <label>: <the case in plain words>.
```

- 这一项是一个不缩进的列表项，以 `-`、`*` 或 `+` 标记，以 `permitted — ` 或 `forbidden — ` 开头：其中的横线是长破折号 U+2014，两侧各有一个空格。
- 用中文写的规格可以用 `允许` 代替 `permitted`、用 `禁止` 代替 `forbidden`，并使用中文标点：`- 允许 — <标签>：<用例>；`、`- 禁止 — <标签>：<用例>。`。读出的种类相同，报告里仍用英文词 permitted 和 forbidden 打印。
- 其他任何列表项都不是用例，会被略过，只有一种例外。一个列表项（包括缩进的和带编号的）如果以 `permitted` 或 `forbidden` 这个词开头（不论大小写），或者以 `允许` 或 `禁止` 开头且后面紧跟的不是汉字，却没有按上面的方式写，就是一个错误，这样读者当作用例的东西不会有哪一个未被检查。`- Forbidden - a second taker gets the lock: …`（首字母大写，用的是连字符）和 `- 禁止——标签：…`（用的不是两侧带空格的长破折号）都是这样的一项；而 `- 允许的用例很多` 不是用例，会被略过。
- 标签从破折号到第一个冒号为止：`:`；在以 `允许` 或 `禁止` 写的用例中，是 `:` 和 `：` 中先出现的那个。在其他任何地方它都是这个用例的名字，所以要短，并且同一条目的两个用例不能用同一个标签。
- 其余部分直到这一项结束，是用平实的话写成的用例：依次发生了什么，看到了什么。末尾的一个 `;` 或 `.` 会被去掉；在以 `允许` 或 `禁止` 写的用例中，`；` 或 `。` 也一样。
- 一个条目至少有一个允许的用例和一个禁止的用例。
- 只读规格的人也要能看懂条目。使用该行为的人熟悉的名称，例如包名，就是平实的说法。
- 只有在指称项目用户熟悉的事物时，条目中才能使用模型、转译、证明、TLC 或 TLA+ 这样的术语。例如，在 Spex 中，检查记录的 `model` 部分列出接受这些证明的证明系统版本。绝不在条目中提及本守卫自身的模型、转译或证明。
- 条目中不解释本守卫如何检查规则，也不写绑定的事件名、参数和值的记号。在安装示例中，用例写明用户选择了哪些包。含 `event: install` 的步骤写在 `guard.yaml` 中。
- 改动用例的文字就改动了守卫条目，所以需要重新批准。

本例的两个条目，位于 `specs/packages/environments.md`：

```markdown
## External Behavior

#### environments-55

While a package's copy stands at `specs/packages/<pkg>.md` [[environments-41](#environments-41)], with that package still selected and its release still providing the spec, when an install runs in a project's environment, the package manager shall leave that copy in place as that package's and report exactly the other selected packages whose releases provide a `<pkg>` spec as blocked at that path ([DR-174](../decisions/174-what-a-package-provides-is-placed.md)).

## Verification

#### environments-56

When `spex verify` checks installs into a project in which several packages provide a spec of one name, it shall find that the code keeps the rule that a standing copy keeps its path [[environments-55](#environments-55)] at every step it tries, reading the rule by these cases:

- permitted — a later arrival is blocked: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, both releases providing a `kit` spec; `zeta/kit`'s copy still stands and `acme/kit` alone is reported blocked;
- forbidden — a later arrival takes the path: the same two installs, ending with `acme/kit`'s copy standing and `zeta/kit` reported blocked;
- forbidden — the standing package is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and both packages reported blocked;
- forbidden — a package not selected is reported blocked: the same two installs, ending with `zeta/kit`'s copy still standing and `acme/kit` and `mid/kit` reported blocked;
- permitted — a copy no longer selected leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` alone, each release providing a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked;
- permitted — a copy no longer provided leaves: an install selects `zeta/kit` alone and its copy stands, and a second selects `acme/kit` too, when only `acme/kit`'s release still provides a `kit` spec; `acme/kit`'s copy stands and no package is reported blocked.
```

`environments-55` 是规则，`environments-56` 是守卫条目，所以守卫就是 `environments-56`。
它的第一个用例展示规则在起作用；第二、第三和第四个是绝不能发生的事；最后两个标出规则不再适用的地方。

## 类型和值

类型在声明中以文字写出。

| 类型 | 它的值 | 在 YAML 或 JSON 中写作 |
| --- | --- | --- |
| `bool` | 真和假 | 布尔值 |
| `<a>..<b>` | 从 `a` 到 `b` 的整数，两端都包含；两者都可以为负，且都不超出零两侧的 2147483647 | 该范围内的整数 |
| 某个 `values` 集合的名字，例如 `package` | 该集合的任意值；TLC 用它的已声明的值搜索 | 它的一个已声明的值 |
| `set of <values name>`、`set of <a>..<b>` | 由它们组成的每一个集合 | 不含重复项的列表，顺序任意 |
| `<type>?` | 该类型的值，以及缺失值 | 该值，或 `null` |

- `?` 只写一次，写在末尾：`set of package?` 是一个可以缺失的集合。
- 没有 `int` 这个词，没有映射，没有集合的集合，也没有 `bool` 的集合。
- 给效果字段留出余地，容纳出错的代码可能返回的东西。返回值超出其声明的类型算作绑定失败，绝不算违反，所以把声明为 `0..100` 的余额弄成 -1 的留存缺陷无法被抓住。探针写下的带有这种值的记录会被拒绝，所以要把范围声明得足够宽，容纳测试所记录的东西。
- 一步的参数和效果中的值、模块接收和返回的值，以及探针各行中的值，都这样书写。一步和模块只使用已声明的值；探针的行可以带有集合的任意值（见[探针](#探针)）。
- `values` 集合、参数或效果字段的名字是一个小写字母，后跟字母和数字。参数不能叫 `event`。
- 事件的名字是一个字母，后跟字母、数字和 `_`。
- 已声明的值是由可打印 ASCII 字符组成的字符串，不为空，两端没有空格，也不是 `none`、`true` 或 `false`。一个值只属于一个集合，只列出一次。
- `values` 集合不能叫 `bool`、`set` 或 `of`。在 TLA+ 中，集合 `xyz` 占用 `Xyz`、`XyzSets`、`XyzNotMissing` 这些名字，有顺序时还占用 `XyzBefore`、`XyzFirst`、`XyzBeforeIrreflexive`、`XyzBeforeTransitive` 和 `XyzBeforeTotal`（见 [TLA+ 形式的声明](#tla-形式的声明)）。它们都不能是 TLA+、它的工具或 Spex 生成的文件已经使用的名字，例如 `Events`、`Start`、`Nat` 或 `Init`：`values: 'init' cannot name a values set: the declaration in TLA+ would define Init, which is taken`。

## 声明：binding.yaml

本例的声明 `guards/bindings/installs/binding.yaml`，略去了文件头注释：

```yaml
format: 1
values:
  # Any package `<org>/<pkg>`; TLC searches with these three. Packages
  # claim a path in order of <org>, then of <pkg>, each compared as
  # text: the declaration in TLA+ gives that order as PackageBefore,
  # and the first of some packages as PackageFirst.
  package:
    declared: [acme/kit, mid/kit, zeta/kit]
    order: { parts: "/" }
events:
  # One install. `selected`: the packages the lock holds. `providing`:
  # the packages whose release provides a `kit` spec. Listing a package
  # that is not selected changes nothing.
  install:
    params: { selected: set of package, providing: set of package }
    # `standing`: whose copy stands at specs/packages/kit.md afterwards.
    # `blocked`: the packages the install reported blocked.
    effect: { standing: package?, blocked: set of package }
files:
  - src
  - tsconfig.json
  - package.json
# The code the rule depends on: the install's placement of specs, the
# marker a placed copy opens with, the placement record and the file
# helpers they read and write through (review.md).
code:
  - src/lib/environment/exports.ts
  - src/lib/environment/marker.ts
  - src/lib/environment/placed-record.ts
  - src/lib/files.ts
commands:
  # The library's TypeScript build, into dist of the copy.
  - [node, node_modules/typescript/bin/tsc, -p, tsconfig.json]
```

| 键 | 内容 |
| --- | --- |
| `values` | 具名的值的集合，每个都是一个由 `declared` 以及（集合有顺序时）`order` 组成的映射。可以省略 |
| `events` | 绑定能引发什么，以及能从每个事件观察到什么。至少一个事件。`params` 是它的具名输入，`effect` 是从它观察到的具名字段，各带一个类型。两者都可以省略 |
| `files` | 一次运行会复制的项目文件。项目中存在的路径，从根目录算起，用 `/` 书写，每个只列一次，且不含 `node_modules` 或 `.git` 这一段。任何一项都不能是 `guards` 或位于其下，无论是按名字还是经由链接：绑定的文件夹会单独复制，不是被测代码。跟随链接后通到项目之外的路径会被拒绝：`files: '<path>' leads out of the project`。文件夹会整个复制，但不含任何名为 `node_modules`、`.git` 或 `.DS_Store` 的条目 |
| `code` | 规则所依赖的代码：一个路径列表，每一项是 `files` 中的一项或位于其下的文件或文件夹，写法与 `files` 的一项相同。省略或为空时，取 `files` 中的每个文件。始终排除探针，即使它在所列文件夹中。留存缺陷只改动这些文件；其中某个文件改变而模型没有改变时，`spex verify` 会要求让守卫跟上变更（[检查记录](#检查记录)）。不被复制的路径会被拒绝：`code: '<path>' is not among the files a run copies` |
| `commands` | 在副本中依次运行，用来构建它。每条命令是一个词的列表，程序在前，不经 shell 运行，以副本为工作文件夹。第一个词为 `node` 时，运行的是运行 `spex` 的那个 Node。非零退出状态算作绑定失败。每条命令在 `limits.seconds` 秒后被停止，这算作超时。可以省略 |
| `probes` | 每个探针：一个装着写下一行、或算出一行所含内容的代码的文件，测试调用来引发一个事件并记录它的辅助函数就是这样，只在测试中编译或加载。一个包含一个或多个路径的列表，从根目录算起，用 `/` 书写，每个都是绑定文件夹中或 `files` 之中的一个文件。跟随链接后通到项目之外的路径会被拒绝：`probes: '<path>' leads out of the project`。与 `tests` 同时出现，或者省略（见[探针](#探针)） |
| `tests` | 在探针开启的情况下运行项目测试的命令，写法与 `commands` 的一项相同。与 `probes` 同时出现，或者省略 |
| `sinks` | 每个**汇点**：项目代码借以产生规则所守卫效果的一段文本，例如执行该效果的调用。一个包含一个或多个字符串的列表，每个由可打印 ASCII 字符组成，两端没有空格。可以省略 |
| `apart` | 可以含有汇点、却不是规则所依赖代码的文件，例如汇点的测试。一个路径列表，每个路径的写法与 `code` 中的路径相同。它只让这些文件免于汇点搜索，此外不免除任何检查。只能与 `sinks` 一起出现 |

**一个 `values` 集合**是任意值的集合：各份转译及其证明对它的任意值都成立。
`declared` 列出其中的几个，即**已声明的值**，TLC 用它们搜索，用例的各步和模块也用它们表达。
如果条目依赖该集合的值之间的某种顺序，就给出 `order`；不依赖时就省略：

| `order` | 对任意两个值，`a` 排在 `b` 之前，当 |
| --- | --- |
| `text` | 作为文本逐个字符比较时，`a` 排在 `b` 之前 |
| `{ parts: "<separator>" }` | 在每个 `<separator>` 处拆开后，在两者的部分第一次不同的位置上，`a` 的部分作为文本比较时排在 `b` 的部分之前；或者，部分较少的那一个的每个部分都与另一个在相同位置上的部分相同时，`a` 的部分较少 |

- 文本按 UTF-16 码元比较，所以 `acme-x` 排在 `acme/kit` 之前：`-` 排在 `/` 之前。`{ parts: "/" }` 把 `acme/kit` 排在 `acme-x/kit` 之前，`text` 则把它们排成相反的顺序。
- 分隔符是一个或多个可打印 ASCII 字符。
- 已声明的值按集合的顺序列出。

一些拒绝，每条都跟在 `guards/bindings/<binding>/binding.yaml: ` 之后：

| 写法 | 报告为 |
| --- | --- |
| 把集合写成列表，`user: [ann, bob, cy]` | `values user: a set is written as a mapping, not a list: declared: [<the declared values>], with order: text or order: { parts: "<separator>" } where the set is ordered` |
| 已声明的值没有按顺序列出，`declared: [bob, ann, cy]` 加上 `order: text` | `values user: 'bob' is listed before 'ann', which comes first in the order text; list the declared values in that order` |
| 空的分隔符，`order: { parts: "" }` | `values user: order: parts must be one or more printable ASCII characters, found ""` |
| 在被复制的文件之外的探针，`probes: [tools/probe.mjs]` | `probes: 'tools/probe.mjs' is not copied: list it under files, or keep it in the binding's folder` |
| 有 `probes` 而没有 `tests` | `probes: a binding with probes names the command that runs the project's tests with them on, as tests: [<program>, <word>, …]` |
| 有 `tests` 而没有 `probes` | `tests: a binding with a test command names each probe, as probes: [<path>, …]` |

在每个集合、参数和效果字段旁加一条注释，用条目或代码的说法、按使用该行为的人的理解说明它的含义。
绝不在字段注释中写明代码在有争议的情形下做了什么或哪个答案正确。
如果某个集合有顺序，就在注释中说明这个顺序的含义。
Drafter 拿到的是带有这些注释的 `values` 和 `events`，以及全部声明的代码。单凭一个名字可以有不止一种理解。

**已声明的值要少。**
TLC 会在模型到达的每个状态下，用每个事件的参数的已声明的值的每一种组合去尝试该事件，并在每一个事件的每一种已声明的效果上比较各份转译。
随后代码在其中的每一步上接受验证。
本例的三个包给 `selected` 8 个集合，给 `providing` 8 个集合，所以每个状态下要尝试 64 次安装，每次有 32 种已声明的效果；第四个包会把它变成 256 次安装和 80 种效果。
每个集合取两三个值就能到达要紧的情形。
其他的每个值由证明涵盖：如果某个证明因为它所证明的陈述在 TLC 没有搜索的值上为假而不被接受，就按本技能的步骤 6 所说声明更多的值，让 TLC 找出是在哪里。
增加或删除已声明的值不会改变 TLA+ 形式的声明，所以转译不必因此重新起草。
对 `values` 或 `events` 的其他任何改动都会改变交给 Drafter 的声明：要重新起草转译。

**副本。**
每次运行测试的都是项目之外的一个副本：`files` 和绑定的文件夹，放在它们在项目中的路径上，探针也在其中，链接只在项目之内才被跟随，每个文件和文件夹保留自己的权限模式，已声明文件之上的各级文件夹也是如此。
副本使用项目已安装的依赖：凡是项目中有 `node_modules` 文件夹的地方，无论在根目录、在被复制路径的上层文件夹还是在被复制的文件夹里，副本都在同一位置放一个指向它的链接。
因此 `files` 必须列出模块或测试直接或通过其他文件加载的一切背后的项目文件。
如果代码需要构建，`files` 列出源文件和构建所读取的文件，`commands` 在副本中构建它们，模块则导入这次构建在副本中写出的内容。
在第一次驱动之前就声明构建命令。如果绑定从 `dist` 导入，确认在干净的副本中构建出了这个路径，绑定也从这里加载。
`commands` 只用于从副本中的源码构建，`tests` 用于启用探针运行项目测试。
构建和测试可以生成新的产物和测试数据。
绝不使用命令或模块改写复制来的项目输入文件或撤销留存缺陷。
绝不要在 `files` 中列出构建产物：那样运行测试的是上一次的构建而不是代码，并且源文件中的留存缺陷不会改变模块加载的任何东西。
也绝不要列出 `guards` 或其下的路径：这在守卫加载时是错误。

**汇点。**
给出 `sinks` 时，`spex verify` 在一次运行从 `files` 复制的每个文件中逐字节搜索每个汇点，注释、字符串和非文本文件都包括在内。
规则所依赖代码的文件、探针、`guards/` 下的文件以及 `apart` 中某个路径下的文件可以含有汇点。
其他任何含有汇点的文件都会让守卫无法检查：`binding.yaml: sinks: <path> holds '<sink>' outside the code the rule depends on — list it under code, or under apart`。
规则依赖该文件时，把它列入 `code`，这只会扩大守卫的范围。
只有当它是汇点的测试时，才把它列入 `apart`，并在绑定的审查说明中写明原因。
绝不为了消除这个错误而删去汇点。
在合适的地方把探针放在汇点处，这样测试走到的每个调用方都能被观测到。
`spex approve` 读取 `sinks` 和 `apart`，但不做搜索。

从副本之外加载项目文件的运行结果是 `Inconclusive`，并指出该文件。
能看到的只是在副本进程的主线程中通过 `import`、`require` 或 `import.meta.resolve` 解析的文件。
工作线程、代码启动的进程或测试命令加载了什么是看不到的：如果代码或测试使用其中任何一种，你要自己检查它们只读取副本。

## TLA+ 形式的声明

**TLA+ 形式的声明**是 Spex 从 `binding.yaml` 生成的文件 `Declaration.tla`。
每份转译都写在它之上，每个证明都以它为依据。
Spex 每次运行都生成它，不把它保存在项目中的任何地方，而同一份声明总是给出同样的文本。
它不含任何已声明的值：每个集合都是一个可以容纳任意值的常量，它的顺序也是一个常量，并带有使它成为严格全序的假定。
TLC 的每次运行都把已声明的值赋给各个集合，把它们的列出顺序赋给各个顺序。

要把它交给各个 Drafter，就运行 `spex guard bundle <guard> <folder>`，用一个项目之外的新文件夹或空文件夹。
这次运行不需要 Java，也不需要转译。
它把该文件写在 `<folder>/Declaration.tla`，与 Drafter 的其他输入放在一起。
绝不要手写这个文件。
本例的声明对应的是：

```tla
---- MODULE Declaration ----
\* Generated by Spex from guards/bindings/installs/binding.yaml. Do not edit.
EXTENDS Integers, FiniteSets, Sequences

\* The value of a field of a type `T?` that holds nothing.
CONSTANT Missing

\* values.package: any set of values, with the order the binding declares,
\* and the member of a nonempty finite set of them that comes first in it.
CONSTANT Package, PackageBefore(_, _)
ASSUME PackageNotMissing == Missing \notin Package
ASSUME PackageBeforeIrreflexive == \A x \in Package : ~PackageBefore(x, x)
ASSUME PackageBeforeTransitive ==
  \A x, y, z \in Package : PackageBefore(x, y) /\ PackageBefore(y, z) => PackageBefore(x, z)
ASSUME PackageBeforeTotal ==
  \A x, y \in Package : x # y => PackageBefore(x, y) \/ PackageBefore(y, x)
PackageSets == {S \in SUBSET Package : IsFiniteSet(S)}
PackageFirst(S) == CHOOSE x \in S : \A y \in S : x # y => PackageBefore(x, y)

\* Every event with its params: a record whose field `event` names it.
Events ==
  [event : {"install"}, selected : PackageSets, providing : PackageSets]

\* Every effect the event `e` is declared to give.
Effects(e) ==
  CASE e.event = "install" -> [standing : (Package \cup {Missing}), blocked : PackageSets]
====
```

没有顺序的集合没有 `Before` 和 `First` 那几行：

```tla
\* values.xyz: any set of values, in no order the binding declares.
CONSTANT Xyz
ASSUME XyzNotMissing == Missing \notin Xyz
XyzSets == {S \in SUBSET Xyz : IsFiniteSet(S)}
```

[TLA+ 形式的声明定义了什么](#tla-形式的声明定义了什么)说明了其中每个名字是什么。

## 守卫文件：guard.yaml

本例的守卫文件 `guards/environments-56/guard.yaml`，略去了文件头注释：

```yaml
format: 1
binding: installs
limits: { seconds: 300 }
cases:
  - case: a later arrival is blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit] }
  - case: a later arrival takes the path
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: acme/kit, blocked: [zeta/kit] }
  - case: the standing package is reported blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit, zeta/kit] }
  - case: a package not selected is reported blocked
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: zeta/kit, blocked: [acme/kit, mid/kit] }
  - case: a copy no longer selected leaves
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit], providing: [acme/kit, zeta/kit] }
        effect: { standing: acme/kit, blocked: [] }
  - case: a copy no longer provided leaves
    steps:
      - event: install
        params: { selected: [zeta/kit], providing: [zeta/kit] }
        effect: { standing: zeta/kit }
      - event: install
        params: { selected: [acme/kit, zeta/kit], providing: [acme/kit] }
        effect: { standing: acme/kit, blocked: [] }
```

| 键 | 内容 |
| --- | --- |
| `binding` | `guards/bindings/` 下某个文件夹的名字 |
| `limits` | 只有 `seconds`：以秒计的时间限度，一个从 1 到 2147483 的整数，分别适用于一个工具（TLC、TLC 的解析器或证明系统）的每次运行、绑定的每条命令、在副本上引发事件的进程以及测试命令 |
| `cases` | 守卫条目的每个用例一项，带有 `case`（它的标签）和 `steps` |
| 一步 | `event`；`params`，为事件的每个参数给出一个值；`effect`，为该用例谈到的每个效果字段给出一个值；`effect` 可以省略 |

**一步**是一个事件及其参数和一个效果。
用例写明一个效果，模型给出一个效果，规则评判一个效果，一次运行则在代码上观察到一个效果。

- `case` 是条目所写的标签，一字不差。用例的类别从条目读取，绝不写在这里。
- 条目的每个用例都有一项，每一项都指名条目的一个用例。没有对应项的用例、不对应任何用例的项，以及写了两次的标签，各是一个指出该标签的错误，守卫是 `Cannot be checked`。
- 各项的顺序任意；报告和 `spex approve` 按条目中的顺序打印用例。
- `limits.seconds` 是必需的，此外没有别的可设：一次运行不随机抽取任何东西，相同的文件、代码和版本给出相同的运行，只要代码给出相同的记录，无论经由模块还是在项目的测试中，且这些测试以相同的方式结束，除非某个工具达到时间限制。
- 一个用例至少有一步。禁止用例的最后一步就是绝不能发生的那一步，规则必须在那一步适用。
- 一步只写明用例的文字谈到的东西：本例的 `providing` 只列出它的用例提到的包。
- 某一步省略的效果字段不参与比较：允许用例的这一步可以给出它的任何值，而禁止用例的最后一步禁止的是与它确实写明的字段一致的每一种已声明的效果。
- 到达时间限度时，该工具的那次运行、那条命令或副本的进程会被停止，它启动的每个进程也随之停止。这算作超时。
- 某条命令启动的进程在该命令结束时被停止：一个序列需要的东西要在模块的 `start` 中启动，绝不要在 `commands` 中启动。
- 通过开启自己的会话而离开了启动者所在进程组的进程，在 macOS 上不会被停止，无论是在时间限度时还是在其他任何时候。在 Linux 上，只有当它环境中的某一项仍带有副本自己那个全新文件夹的路径时（它得到的临时文件夹变量就是这样），它才会被停止。如果代码会启动这样的进程，就在模块的 `stop` 中结束它，并在超时之后检查没有留下这样的进程。

**选择限度。**
给 `limits.seconds` 留出余地，容纳其中最慢的那一项：构建、TLC 的一次运行、证明系统对一个证明文件的运行、在副本上引发模型每一步的进程，或者测试命令。
到达的状态没有尽头的模型，在任何限度下都做不完：要改正的是转译，而不是限度。

## 转译

转译是一个 TLA+ 文件 `guards/<guard>/translations/<name>.tla`，依据守卫的条目和规则所依赖的代码起草。
它包含两样东西：

- **规则**，按其条目的读法逐个分句写出；
- **模型**：就规则所依赖的范围而言，代码在每个事件上做了什么，写成一个起点，以及对每个合法的事件给出一个效果和它之后的状态。

它写在 **TLA+ 形式的声明**之上，即 Spex 从绑定的声明生成的文件 `Declaration.tla`。
TLC（TLA+ 工具中的模型检查器）按文件的原样读取它，并在声明列出的少数几个值上检查它。
随后 TLA+ 证明系统对任意值证明 Spex 关于它所陈述的内容，所以这个文件必须对每个集合的任意值都成立，而不只是对列出的那些值。

本节的例子不是那个从头走到尾的守卫的。
本节就是交给 Drafter 的内容，而 Drafter 绝不能读到它据以起草的那些条目的转译，所以本文件不给出它那个示例守卫的任何转译。
这里的例子是一个虚构绑定上的一条虚构规则：一把锁，由一个用户持有，其他用户等待。

### TLA+ 形式的声明定义了什么

虚构绑定的声明：

```yaml
format: 1
values:
  # The users of the lock. Waiting users are served in the order of
  # their names, compared as text: the declaration in TLA+ gives that
  # order as UserBefore, and the first of some users as UserFirst.
  user:
    declared: [ann, bob, cy]
    order: text
events:
  # `who` asks for the lock.
  take:
    params: { who: user }
    # `granted`: whether `who` got the lock.
    # `holder`: who holds the lock afterwards, if anyone.
    # `waiting`: the users who wait for it afterwards.
    effect: { granted: bool, holder: user?, waiting: set of user }
  # `who` gives the lock up.
  leave:
    params: { who: user }
    # `holder`: who holds the lock afterwards, if anyone.
    # `queue`: how many users still wait.
    effect: { holder: user?, queue: 0..2 }
  # The lock is made new: nobody holds it and nobody waits.
  reset: {}
files:
  - src
```

它的 TLA+ 形式的声明：

```tla
---- MODULE Declaration ----
\* Generated by Spex from guards/bindings/lock/binding.yaml. Do not edit.
EXTENDS Integers, FiniteSets, Sequences

\* The value of a field of a type `T?` that holds nothing.
CONSTANT Missing

\* values.user: any set of values, with the order the binding declares,
\* and the member of a nonempty finite set of them that comes first in it.
CONSTANT User, UserBefore(_, _)
ASSUME UserNotMissing == Missing \notin User
ASSUME UserBeforeIrreflexive == \A x \in User : ~UserBefore(x, x)
ASSUME UserBeforeTransitive ==
  \A x, y, z \in User : UserBefore(x, y) /\ UserBefore(y, z) => UserBefore(x, z)
ASSUME UserBeforeTotal ==
  \A x, y \in User : x # y => UserBefore(x, y) \/ UserBefore(y, x)
UserSets == {S \in SUBSET User : IsFiniteSet(S)}
UserFirst(S) == CHOOSE x \in S : \A y \in S : x # y => UserBefore(x, y)

\* Every event with its params: a record whose field `event` names it.
Events ==
  [event : {"take"}, who : User]
  \cup
  [event : {"leave"}, who : User]
  \cup
  [event : {"reset"}]

\* Every effect the event `e` is declared to give.
Effects(e) ==
  CASE e.event = "take" -> [granted : BOOLEAN, holder : (User \cup {Missing}), waiting : UserSets]
    [] e.event = "leave" -> [holder : (User \cup {Missing}), queue : (0..2)]
    [] e.event = "reset" -> {<<>>}
====
```

| 名字 | 是什么 |
| --- | --- |
| `Missing` | 类型为 `T?` 而什么都没有的字段的值。对其他任何值 `x`，`Missing = x` 是 FALSE；对字符串的集合或整数的集合 `S`，`Missing \in S` 是 FALSE；两者都不会出错。拿 `Missing` 对某个集合的 `SUBSET` 做判断则是一个错误。要说一个可选的真值或数存在，就写它属于它的类型，如 `f.flag \in BOOLEAN`：证明不能用 `Missing` 不同于 `TRUE`、`FALSE` 或某个数这一点。证明也不能用一个直接写出的字符串（如 `"done"`）不同于 `Missing`、或属于某个 `values` 集合这一点：证明说的是任意集合，对这样的字符串只知道它与哪些字符串相等 |
| `Xyz`，对应 `values` 集合 `xyz` | 任意值的集合，其中不含 `Missing`。TLC 把已声明的值作为字符串赋给它；证明谈的是任意集合 |
| `XyzBefore(x, y)`，对应有顺序的集合 | `x` 在绑定声明的顺序中排在 `y` 之前。只假定它在 `Xyz` 上是严格的全序，别无其他 |
| `XyzFirst(S)`，对应有顺序的集合 | 这些值的非空有限集合 `S` 中，在该顺序里排在最前的那个成员 |
| `XyzSets` | `Xyz` 的值组成的每一个有限集合 |
| `Events` | 每个事件及其参数。一个事件是一个记录：`e.event` 是它的名字（一个字符串），`e.<param>` 是一个参数 |
| `Effects(e)` | 事件 `e` 被声明可以给出的每一种效果，各是一个带有每个效果字段的记录。没有效果字段的事件只有一种效果 `<<>>` |

声明的类型就是一个 TLA+ 集合：`bool` 是 `BOOLEAN`，`a..b` 是 `(a..b)`，`values` 集合 `xyz` 是 `Xyz`，`set of xyz` 是 `XyzSets`，`set of a..b` 是 `(SUBSET (a..b))`，`T?` 是 `(T \cup {Missing})`。
已声明的值不在转译读取的任何文件中：TLC 在运行时把它们赋给各个集合。

### 七个算子

一份转译定义七个算子，用这些名字，每个都从行首写起。
参数的名字随意；参数的个数则不能变。

| 算子 | 给出 | 说的是 | TLC 何时求它的值 |
| --- | --- | --- | --- |
| `Start` | 一个值 | 模型的起始状态 | 一次 |
| `Legal(s, e)` | TRUE 或 FALSE | 事件 `e` 在状态 `s` 下根本可能发生 | 对模型到达的每个状态和每个 `e \in Events` |
| `Effect(s, e)` | `Effects(e)` 的一个成员 | 代码在 `s` 下于 `e` 给出的那一个效果 | 仅当 `Legal(s, e)` |
| `After(s, e)` | 一个状态 | 它之后的状态 | 仅当 `Legal(s, e)` |
| `When(e)` | TRUE 或 FALSE | 规则的 When 分句 | 仅当 `Legal(s, e)` |
| `While(s, e)` | TRUE 或 FALSE | 规则的 Where 和 While 分句，在事件之前的状态下 | 仅当 `Legal(s, e)` 且 `When(e)` |
| `Shall(s, e, f)` | TRUE 或 FALSE | 效果 `f` 是规则所要求的 | 仅当 `Legal`、`When` 和 `While` 都成立时，对任何 `f \in Effects(e)` |

`Start`、`Legal`、`Effect` 和 `After` 是模型；`When`、`While` 和 `Shall` 是规则。

- **一步**是一个事件及其参数和一个效果。模型为一步给出一个效果，规则则评判一步可能有的任何效果。
- 事件**合法**，是指这个事件在这个状态下根本可能发生，正如没有扣费就不可能退款。不合法的事件不是模型的一步；它绝不算违反。所以 `Legal` 说的是事件何时可能发生，绝不是规则禁止什么（那属于 `Shall`），也不是代码拒绝去做什么（那属于 `Effect`）。规则可能在其上适用的事件，在规则的 Where 和 While 分句可能成立的任何地方都合法，不论代码在它之前作了什么决定或遗漏了什么，它的效果说明代码是否采取了行动：这样，做了规则禁止之事的代码就是一次违反，而不是与模型的差异。
- 规则在 `When(e) /\ While(s, e)` 的那一步**适用**。在规则适用而 `Shall(s, e, f)` 为 FALSE 的地方，这一步的效果 `f` 是**被禁止的**。
- `Shall` 会被用来问每一种已声明的效果，而不只是模型的效果：问用例写明的效果，也问代码给出的效果。要把它写成能评判任何 `f \in Effects(e)`。
- 状态是 `Start` 或 `After` 给出的值；它的形状由转译自己决定。两份转译的状态从不相互比较，比较的只是它们的回答。
- 只保留后续步骤所需的状态。若规则依赖代码未保留的历史信息，单独记录这些信息，仅用于判断是否违反规则。在已声明的值上，模型到达的状态必须是有限个，否则 TLC 不会结束，并在时间限度时被停止。
- 如果条目依赖值之间的某种顺序，就用 `XyzFirst` 和 `XyzBefore`：它们对任意值说的都一样。
- `values` 集合是一个类型，而不是参与者的名单：无论一个集合还含有哪些其他值，转译在一步上都给出相同的回答，因为 TLC 判定一次运行记录的每个序列时，用的是那次运行的记录所含的全部值。谁或什么参与其中，要放在状态里，取自说明这一点的事件。

### 选择分支

让 `CASE` 的各分支互斥且覆盖所有输入，包括 TLC 尝试的值之外的值。
在 `CASE e.event = "take" -> TRUE [] TRUE -> FALSE` 中，遇到一次 take 时两个分支都适用。
TLC 可能返回 `TRUE`，让模型通过检查，但 TLA+ 没有赋予第一个分支优先权，所以依赖结果为 `TRUE` 的证明可能失败。
Spex 的形式检查不会发现分支重叠。

要给出默认分支，写成 `CASE e.event = "take" -> TRUE [] OTHER -> FALSE`。
如果代码中一个条件优先于另一个条件，就用嵌套条件表达式，例如 `IF p THEN x ELSE IF q THEN y ELSE z`。

### 一份转译包含什么

1. 它的模块行 `---- MODULE <name> ----`，两侧各有四个或更多横线，以及一个结束行 `====`，其中 `<name>` 是去掉 `.tla` 的文件名。模块行之前只有空行和以 `\*` 开头的行；它之后的注释行可以随意写。`MODULE` 这个词不出现在文件的其他任何地方，注释或字符串里也不行。
2. 这个名字是一个小写字母，后跟小写字母、数字和 `_`。它不以 `_proofs` 结尾，不以 `spex` 开头，也不能是 `declaration`、`naturals`、`integers`、`reals`、`finitesets`、`sequences`、`bags`、`tlc`、`tlcext`、`randomization`、`realtime`、`toolbox`、`tlaps`、`naturalsinduction`、`wellfoundedinduction`、`finitesettheorems`、`sequencetheorems`、`functiontheorems`、`functions`、`folds` 或 `bagstheorems`。
3. `EXTENDS Declaration`，以及在需要时的 `Naturals`、`Integers`、`FiniteSets` 和 `Sequences`。`Declaration` 已经扩展了后三个。转译不加载其他任何东西。
4. 那七个算子。
5. 需要时它自己的算子，可以用 `LET`，其名字不能是 TLA+ 形式的声明和它加载的文件已经定义的。尽量避免 `RECURSIVE`。即使 TLC 能检查模型，有些版本的 TLAPM 也会在载入时报告 `Expr.Anon: Recursive`。改用非递归定义时，保留完整的输入范围。
6. 在每个分支之上，用一条 TLA+ 注释写出它所转译的条目的 ID 或代码中的位置。注释（到行尾的 `\* …` 和 `(* … *)`）可以随意写，不会被读取。

文件的每个字符都是从空格到 `~` 的可打印 ASCII 字符或换行，注释和字符串也是如此；没有 TAB。
这样 TLC 和证明系统读取这个文件的方式就相同。

在注释和字符串之外，它不含以下任何一项：

| 词或记号 | 为什么不行 |
| --- | --- |
| `INSTANCE` | 转译只加载它扩展的东西 |
| `CONSTANT`、`CONSTANTS` | 转译不声明常量 |
| `VARIABLE`、`VARIABLES` | 转译不声明变量 |
| `ASSUME`、`ASSUMPTION`、`AXIOM` | 转译不作任何假设 |
| `THEOREM`、`LEMMA`、`PROPOSITION`、`COROLLARY` | 转译不陈述定理 |
| `CHOOSE` | 在值中选择时用 `XyzFirst`，按绑定声明的顺序，这样没有哪个回答取决于 TLC 自己的顺序 |
| 撇号 `'`、`ENABLED`、`UNCHANGED` | 转译只谈给它的那个状态，绝不谈下一个状态 |

遇到以下任何一种情况，TLC 会停下，守卫无法被检查：

- 对空集求 `XyzFirst`，或者对含有 `Missing` 或某个不属于该集合的值、且有两个或更多成员的集合求 `XyzFirst`；
- 没有任何分支为真的 `CASE`；
- 不同种类的值之间的比较，例如字符串与数字；
- 记录没有的字段；
- 既不是 TRUE 也不是 FALSE 的 `Legal`、`When`、`While` 或 `Shall`；
- 在已声明的值上（TLC 在那里检查模型的每一步），不是 `Effects(e)` 成员的 `Effect`；
- 拿 `Missing` 对某个集合的 `SUBSET` 做判断，例如在类型为 `set of …` 而不带 `?` 的字段里放了 `Missing` 的 `Effect`；
- 文件用到而没有任何定义的名字。

在已声明的值之外，也就是项目的测试记录了其他值的地方，TLC 不检查 `Effect` 是不是 `Effects(e)` 的成员。
这样的效果与任何记录都不相符。
这时，如果规则禁止代码给出的效果，这条记录就是一次违反；否则，在 TLC 能比较这两个效果的地方，它是与模型的一处差异；在 TLC 无法比较的地方，守卫无法被检查。

### 一个例子

虚构的条目：

```markdown
#### lock-3

While a user holds the lock, when another user takes it, the lock shall stay with its holder, refuse the taker and report the taker among those waiting, as [[lock-4](#lock-4)] orders them.

#### lock-4

When the holder leaves, the lock shall pass to the waiting user who comes first among ann, bob and cy.

#### lock-9

When `spex verify` checks the lock, it shall find that a held lock stays with its holder [[lock-3](#lock-3)], reading the rule by these cases:

- permitted — a second taker waits: ann takes the free lock and gets it, and bob takes it; the lock is refused, stays with ann, and bob waits;
- forbidden — a second taker gets the lock: the same two takes, ending with the lock granted;
- permitted — the first waiting user is next: ann takes, cy takes, bob takes, and ann leaves; the lock passes to bob and one user still waits.
```

`lock-3` 是规则，`lock-9` 是守卫条目，`lock-4` 是规则引用的一个条目。
规则所依赖的代码 `src/lock.mjs`，这份虚构的声明在 `files` 之下复制它，并且没有 `code` 键，因而整个指名它：

```js
const ORDER = ["ann", "bob", "cy"];

export function create() {
  return { holder: null, waiting: [] };
}

export function take(lock, who) {
  if (lock.holder === null) {
    lock.holder = who;
    return true;
  }
  if (!lock.waiting.includes(who)) lock.waiting.push(who);
  return false;
}

export function leave(lock) {
  lock.waiting.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  lock.holder = lock.waiting.shift() ?? null;
}
```

这些条目和那段代码的一份转译，放在文件 `a.tla` 中：

```tla
---- MODULE a ----
EXTENDS Declaration, Naturals, FiniteSets

\* The model's state: who holds the lock, and who waits for it.
Start == [holder |-> Missing, waiting |-> {}]

\* The holder does not take the lock again; anyone else may, a waiting user among them. Only the holder leaves.
Legal(s, e) ==
  CASE e.event = "take"  -> e.who # s.holder
    [] e.event = "leave" -> e.who = s.holder
    [] e.event = "reset" -> TRUE

After(s, e) ==
  CASE e.event = "take" ->
         IF s.holder = Missing
         THEN [holder |-> e.who, waiting |-> {}]
         ELSE [holder |-> s.holder, waiting |-> s.waiting \cup {e.who}]
    \* lock-4
    [] e.event = "leave" ->
         IF s.waiting = {}
         THEN [holder |-> Missing, waiting |-> {}]
         ELSE [holder |-> UserFirst(s.waiting), waiting |-> s.waiting \ {UserFirst(s.waiting)}]
    [] e.event = "reset" -> Start

Effect(s, e) ==
  CASE e.event = "take" ->
         [granted |-> s.holder = Missing, holder |-> After(s, e).holder, waiting |-> After(s, e).waiting]
    [] e.event = "leave" ->
         [holder |-> After(s, e).holder, queue |-> Cardinality(After(s, e).waiting)]
    [] e.event = "reset" -> <<>>

\* lock-3, clause by clause.
When(e) == e.event = "take"
While(s, e) == s.holder # Missing /\ s.holder # e.who
Shall(s, e, f) == ~f.granted /\ f.holder = s.holder /\ e.who \in f.waiting
====
```

- `When`、`While` 和 `Shall` 的读法与 `lock-3` 相同：当另一个用户取锁时，在有用户持有它期间，锁应当拒绝取锁者、留在持有者手中，并把取锁者报告在等待者之中。
- `Legal` 说的是根本不可能发生的事：持有者不会再次取锁，只有持有者才会离开。正在等待的用户可以再次取锁：代码拒绝这次取锁，并让等待者保持原样，`Effect` 也这样说。如果把这样的取锁写成不合法，就会让规则看不到代码在那里做了什么。
- `After` 用 `UserFirst` 表达“排在最前的等待用户”，放在一条指名 `lock-4` 的注释之下。它没有指名任何用户，所以对任意用户说的都一样。
- `Effect` 给出已声明效果的每一个字段，从事件之后的状态读出，与代码的报告一致。
- 状态是转译自己的一个记录；同样条目和代码的另一份转译可以保存一个二元组，只要两者的回答一致，它们就一致。

一个守卫需要两份或更多转译。
`spex verify` 让 TLC 在它们之中任何一份到达的每一步上比较它们，只有它们一致时守卫才通过（见 [results.md](results.zh-CN.md)）。
只有一份转译的守卫仍会被完整地检查和验证，但不通过：这份转译没有可比较的对象。

## 证明

每份转译都有一个证明文件 `guards/<guard>/proofs/<name>_proofs.tla`，它对任意值证明 Spex 为这份转译生成的**陈述**。
它由一个代理编写，无需批准。Spex 在证明检查这一步检查它。
本节就是交给 Prover 的内容。

### 陈述

对一份转译 `<n>`，Spex 生成文件 `SpexStatements_<n>.tla`。
下面是虚构守卫的第二份转译 `b` 的陈述，按名字顺序它的第一份是 `a`：

```tla
---- MODULE SpexStatements_b ----
\* Generated by Spex. What the proofs of translation b must prove, for any values.
EXTENDS Declaration
T == INSTANCE b

\* The model keeps the rule: in every state the model reaches, at every legal
\* event at which the rule applies, the rule holds of the model's effect.
VARIABLE state
RuleInit == state = T!Start
RuleNext == \E e \in Events : T!Legal(state, e) /\ state' = T!After(state, e)
RuleSpec == RuleInit /\ [][RuleNext]_state
RuleAt(s) ==
  \A e \in Events :
    (T!Legal(s, e) /\ T!When(e) /\ T!While(s, e)) => T!Shall(s, e, T!Effect(s, e))
KeepsRule == RuleSpec => []RuleAt(state)

\* The translation agrees with the first, a: at every step the two reach
\* together they give the same four answers.
F == INSTANCE a
VARIABLES first, other
AgreeInit == first = F!Start /\ other = T!Start
AgreeNext ==
  \E e \in Events :
    /\ F!Legal(first, e) /\ T!Legal(other, e)
    /\ first' = F!After(first, e) /\ other' = T!After(other, e)
AgreeSpec == AgreeInit /\ [][AgreeNext]_<<first, other>>
AgreeAt(x, y) ==
  \A e \in Events :
    /\ F!Legal(x, e) = T!Legal(y, e)
    /\ F!Legal(x, e) =>
         /\ (F!When(e) /\ F!While(x, e)) = (T!When(e) /\ T!While(y, e))
         /\ F!Effect(x, e) = T!Effect(y, e)
         /\ (F!When(e) /\ F!While(x, e)) =>
              \A f \in Effects(e) : F!Shall(x, e, f) = T!Shall(y, e, f)
Agrees == AgreeSpec => []AgreeAt(first, other)
====
```

- `T` 是这份转译，`F` 是第一份，所以 `T!Legal` 是这份转译自己的 `Legal`。
- `KeepsRule`：在模型从 `Start` 经合法事件到达的每个状态下，在规则适用的每个合法事件上，规则对模型的效果成立。
- `Agrees`：在两个模型从各自的 `Start`、经两者都合法的事件一同到达的每一对状态下，它们对每个事件给出相同的四个回答。
- 对第一份转译，文件在 `KeepsRule == …` 那一行之后就结束了：它没有可以与之一致的对象。
- 这些陈述只以 TLA+ 形式的声明为依据，所以对它们证明的内容，对声明的假定所允许的任意值都成立。

Spex 还生成 `SpexProved_<n>.tla`，它由证明文件所需的一个或两个定理证明这些陈述，这样证明文件证明的就是这些陈述，而不是它用来替代它们的别的什么：

```tla
---- MODULE SpexProved_b ----
\* Generated by Spex. The statements of translation b, from its proof file.
EXTENDS b_proofs
THEOREM SpexKeepsRule == KeepsRule BY RuleProved
THEOREM SpexAgrees == Agrees BY AgreementProved
====
```

对第一份转译，它没有 `THEOREM SpexAgrees …` 那一行。

用项目之外的新文件夹或空文件夹运行一次 `spex guard bundle --provers <guard> <folder>`。
之后 `<folder>/statements/` 中就有 `Declaration.tla`、每份转译和各自的 `SpexStatements_<n>.tla`。
取得这些陈述无需证明文件或证明系统，也无需运行 `spex verify`。

可以按任意顺序编写证明。Spex 按名字顺序检查，遇到第一个失败就停止。
不带 `--full` 的运行，如果代码破坏了规则、与模型不同或有用例失败，就不检查任何证明。例外是这样的 `--revise` 运行：代理的命令为这个守卫运行过，或改动了它的代码或检查记录，而检查记录原本就含有这个模型。
文件包的文件夹里没有检查留下的文件。运行 `spex verify --output <output> <guard>` 会把这些文件留在 `<output>/<guard>/` 下。
如果 TLC 的解析器已运行，`<output>/<guard>/proofs-<n>/parse/` 中有 `SpexStatements_<n>.tla`、`Declaration.tla`、每份转译和这个证明文件。
如果证明系统已在该文件上运行过，`<output>/<guard>/proofs-<n>/prove/` 中还有 `SpexProved_<n>.tla`，以及证明系统的输出 `<n>_proofs.tlapm`。

### 一个证明文件包含什么

| 部分 | 规定 |
| --- | --- |
| 它的文本 | 只有从空格到 `~` 的可打印 ASCII 字符和换行，注释和字符串也是如此 |
| 它的模块 | `MODULE` 这个词在文件中只出现一次，在一个只含 `---- MODULE <n>_proofs ----` 的行中，两侧各有四个或更多横线；那一行之前只有空行和以 `\*` 开头的行 |
| 它加载什么 | `SpexStatements_<n>`，它扩展这个模块，并经由它加载 TLA+ 形式的声明和各份转译；除此之外只加载 TLA+ 工具的标准模块，例如 `TLAPS`、`FiniteSets` 或 `FiniteSetTheorems` |
| 它包含什么 | 它加载的任何文件都没有定义的名字的定义，以及带证明的定理，`THEOREM`、`LEMMA`、`PROPOSITION` 或 `COROLLARY` 都一样；没有常量、变量、假定、公理、实例、`USE` 或 `HIDE` |
| `RuleProved` | 一个使用这个名字的定理，证明系统由它证明 `KeepsRule` |
| `AgreementProved` | 对除第一份之外的每份转译，一个使用这个名字的定理，证明系统由它证明 `Agrees` |
| 它的注释 | 没有以 `(*{` 开头的注释（证明系统把它当作给某个证明器的指令），文本中任何地方也没有 `(*{` |

只有当每个证明文件都满足以上全部规定、TLC 的解析器能读取它，并且证明系统证明了其中的一切以及由它得出的陈述时，证明才被**接受**：每个证明义务都已证明，没有省略的证明，也没有缺少证明的步骤。
证明中的一步失败，可能是证明还不完整，也可能表明陈述为假。还要检查是否有给出不同结果的 `CASE` 分支重叠。
如果转译依赖分支优先级，报告问题，按步骤 4 重新起草转译。绝不为让证明通过而编辑转译。

### 一个例子

虚构守卫的两份转译的证明文件。
转译 `b` 把它的状态保存为一个二元组 `<<holder, waiting>>`，而 `a` 保存的是一个记录。
`a` 的模型在每个状态下都遵守规则，无论该状态是否被到达，所以它的证明不需要不变式：

```tla
---- MODULE a_proofs ----
\* The proofs of translation a: its model keeps the rule, for any users.
EXTENDS SpexStatements_a, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule
====
```

`b` 关于一致性的证明保持一个不变式 `Same`：`a` 的记录和 `b` 的二元组有相同的持有者和相同的等待用户：

```tla
---- MODULE b_proofs ----
\* The proofs of translation b: its model keeps the rule, and it agrees with a.
EXTENDS SpexStatements_b, TLAPS

\* The rule holds of the model's effect in every state, reached or not.
LEMMA RuleAnyState == \A s : RuleAt(s)
BY DEF RuleAt, Events, T!Legal, T!When, T!While, T!Shall, T!Effect, T!After, T!Holder, T!Waiting

THEOREM RuleProved == KeepsRule
<1>1. RuleAt(state) BY RuleAnyState
<1> QED BY <1>1, PTL DEF KeepsRule

\* a's record and b's pair hold the same holder and the same users waiting.
Same(x, y) == x.holder = y[1] /\ x.waiting = y[2]

\* From two such states, each event leads to two such states.
LEMMA StepSame ==
  ASSUME NEW x, NEW y, NEW e \in Events, Same(x, y)
  PROVE  Same(F!After(x, e), T!After(y, e))
<1>1. F!UserFirst(x.waiting) = T!UserFirst(y[2]) BY Zenon DEF Same, F!UserFirst, T!UserFirst
<1>2. CASE e.event = "take" BY <1>2 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>3. CASE e.event = "leave" BY <1>1, <1>3 DEF Same, F!After, T!After, T!Holder, T!Waiting
<1>4. CASE e.event = "reset" BY <1>4 DEF Same, F!After, T!After, F!Start, T!Start
<1> QED BY <1>2, <1>3, <1>4 DEF Events

\* At two such states, the two translations give the same four answers.
LEMMA AgreeSame ==
  ASSUME NEW x, NEW y, Same(x, y)
  PROVE  AgreeAt(x, y)
<1>1. ASSUME NEW e \in Events PROVE F!Effect(x, e) = T!Effect(y, e)
  <2>1. Same(F!After(x, e), T!After(y, e)) BY StepSame
  <2> QED BY <2>1, Zenon DEF Same, Events, F!Effect, T!Effect, T!Holder, F!Cardinality, T!Cardinality
<1> QED BY <1>1 DEF AgreeAt, Same, Events, F!Legal, T!Legal, F!When, T!When, F!While, T!While,
                   F!Shall, T!Shall, T!Holder, T!Waiting

THEOREM AgreementProved == Agrees
<1>1. AgreeInit => Same(first, other) BY DEF AgreeInit, Same, F!Start, T!Start
<1>2. Same(first, other) /\ [AgreeNext]_<<first, other>> => Same(first, other)'
  BY StepSame DEF AgreeNext, Same
<1>3. Same(first, other) => AgreeAt(first, other) BY AgreeSame
<1> QED BY <1>1, <1>2, <1>3, PTL DEF Agrees, AgreeSpec
====
```

- 时序陈述 `KeepsRule` 或 `Agrees`，借助 `PTL`（证明系统用于这类陈述的规则），由关于一个状态或一步的事实证明。
- 转译的算子用 `DEF T!<name>` 或 `DEF F!<name>` 展开；声明中的名字，例如 `Events`，用 `DEF` 加上它们自己的名字展开。
- 证明不需要任何已声明的值，也绝不能用到它们：它对任意用户都成立。

## 模块：binding.mjs

如果模块能通过真实接口到达相关状态，并能在规则应当成立时观察到违规，就使用模块。
如果规则约束最终结果，就在调用结束后读取实际返回值或实际资源。通过真实的输入生成程序准备输入，或与该程序生成的输入核对调用依赖的字段。

本例的模块 `guards/bindings/installs/binding.mjs` 的概要，略去了写出某个包的发行版和读出谁的副本立在那里的两个辅助函数：

```js
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// The code under test, as the binding's command built it in the copy.
import { exportEnvironment } from '../../../dist/lib/environment/exports.js';

const PACKAGES = ['acme/kit', 'mid/kit', 'zeta/kit'];

// A fresh state for one sequence: an empty project under the OS temp folder.
export function start() {
  const root = mkdtempSync(join(tmpdir(), 'spex-guard-installs-'));
  mkdirSync(join(root, 'specs', 'packages'), { recursive: true });
  mkdirSync(join(root, '.git'));
  return { root };
}

// One function for each declared event: cause it, return what was observed.
export const events = {
  async install({ root }, { selected, providing }) {
    const packages = {};
    for (const name of PACKAGES) {
      rmSync(join(root, '.spex', 'packages', ...name.split('/')), { recursive: true, force: true });
      // `release` is a helper, not shown: it writes one package's release.
      if (selected.includes(name)) packages[name] = release(root, name, providing.includes(name));
    }
    const report = await exportEnvironment({
      root,
      lock: { format: 2, requests: '0'.repeat(64), packages },
      workingFolder: root,
      userHome: null,
      agents: [],
    });
    return {
      // `standing` is a helper, not shown: whose copy stands at the path.
      standing: standing(root),
      blocked: report.specs.filter((spec) => spec.state === 'blocked').map((spec) => spec.name),
    };
  },
};

// Optional; always called after a sequence.
export function stop(state) {
  if (state) rmSync(state.root, { recursive: true, force: true });
}
```

| 导出 | 何时调用 |
| --- | --- |
| `start()` | 每个序列之前，返回模块自己为该序列准备的全新状态 |
| `events.<event>(state, params)` | 以其参数引发一个已声明的事件，并返回观察到的效果 |
| `stop(state)` | 有导出时，每个序列之后，无论它怎样结束 |

- 模块是绑定驱动代码的唯一方式：一个由 Node 从副本中加载的 JavaScript 模块。
- 每个函数可以立即返回，也可以返回一个 promise。
- 事件函数接收以已声明的值给出的参数，返回的对象包含每一个已声明的效果字段，每个字段都是其类型的一个值。没有声明任何效果字段的事件可以什么都不返回。
- 模块在副本中运行，所以它只能通过相对路径访问项目的代码。
- 每个序列都从全新的状态开始。一次运行会引发每个允许用例和禁止用例，然后在通向其状态的一个最短序列之后引发模型的每一步，并且有些序列会被引发不止一次：除了 `start` 返回的内容之外，不要在序列之间保留任何东西，也不要让任何东西依赖时钟、随机数或文件夹列出条目的顺序。
- 代码接下来做什么，必须只取决于 `start` 之后引发的事件。模型的每一步只从一个序列出发尝试，而通向模型同一状态的另一个序列被认为会给出同样的效果。
- 如果行为依赖时钟或重启，就把它做成模块引发的一个事件。
- 各条命令和副本的进程得到的操作系统临时文件夹变量指向副本自己那个全新文件夹的内部，所以模块留在操作系统临时文件夹下的东西会随副本一起消失。
- 模块报告代码做了什么。它从不保存本应发生什么。
- **绑定失败**是指：绑定的文件夹里没有 `binding.mjs` 且声明中没有 `tests`（`no binding.mjs and no tests`）、声明没有列出任何 `files`、副本无法建立、某条命令无法启动或以非零状态结束、模块无法加载、缺少 `start` 或某个事件函数、`stop` 不是函数、函数抛出异常、返回值不是已声明的效果，或者进程在引发完每个序列之前结束。它使结果成为 `Inconclusive`，并且永远不算抓住了留存缺陷。它的原因所指名的副本内的路径，按相对于副本的路径打印，例如 `src/lock.mjs`，绝不带上副本自己的临时文件夹。

### 调用期间执行外部操作

Spex 等每个事件处理函数结束才启动下一个。
上面的 `installs` 模块在 `exportEnvironment` 返回后读取文件。
假设另一个项目的异步函数 `install(file, confirm)` 在暂存后本来就要等待确认。
它必须保留另一写入方在确认前创建的文件。
让模块控制已有的 `confirm` 参数。
绝不在项目代码中添加钩子。

1. `stage` 在序列的状态中保存安装的 promise 和一个放行函数。等待暂存完成的信号或调用结束，以先发生的为准。收到信号就返回 `{ status: 'paused' }`，此时安装尚未结束。把模型区分的失败作为已声明的效果返回，这里遇到 `ENOSPC` 就返回 `full`。让意外错误抛出，按绑定失败处理。
2. `create` 在安装暂停期间把另一写入方的字节写到目标路径，再读回来。
3. `finish` 放行，等待安装结束，再读取目标文件，看留下的是谁写的字节。
4. 在 `stop(state)` 中，放行尚未结束的调用，等它结束再清理。清理时忽略该调用的拒绝，即使某个处理函数失败或序列在 `stage` 之后就结束也要这样做。

如果 Spex 为以 `finish` 结束的那一步选中的最短路径是 `stage` 后紧接 `finish`，它就会驱动这个序列，可用作对照。
如果规则和模型都允许这个序列，但 Spex 没有走到，就和用户一起添加一个允许用例。

下面的 `binding.mjs` 示例省略了导入和同步文件操作辅助函数。
`freshDestination` 给出全新临时文件夹中的一个路径，`cleanUp` 删除该文件夹。
`createIfAbsent` 返回是否创建了文件。
`readBack` 读取实际内容，文件不存在时返回 `null`。

```js
export function start() {
  return { file: freshDestination() };
}

export const events = {
  async stage(s) {
    const staged = Promise.withResolvers();
    const go = Promise.withResolvers();
    s.release = () => go.resolve(true);
    s.call = install(s.file, () => {
      staged.resolve('paused');
      return go.promise;
    }).then(() => 'done', error => {
      if (error.code === 'ENOSPC') return 'full';
      throw error;
    });
    return { status: await Promise.race([staged.promise, s.call]) };
  },
  create(s) {
    const created = createIfAbsent(s.file, 'outside');
    return { created, contents: readBack(s.file) };
  },
  async finish(s) {
    s.release();
    const status = await s.call;
    return { status, contents: readBack(s.file) };
  },
};

export async function stop(s) {
  s.release?.();
  if (s.call) await Promise.allSettled([s.call]);
  cleanUp(s.file);
}
```

计时器无法证明这一顺序。
如果顺序由实现决定，就用可控的依赖运行真实测试，用探针记录各操作实际生效的顺序。

## 探针

如果效果生效的时机或顺序由实现决定，或项目测试能达到模块无法忠实重现的历程，就使用**探针**。
在能观察到效果的位置记录它，包括模型区分的拒绝或失败。如果要覆盖某项资源的所有写入者，就按变化生效的顺序记录相关变化，并指出可能绕过观测点的路径。
探针是一个用代码的语言写成的小文件，只在测试中编译或加载，代码每完成一个事件，它就写下一行。
凡是其代码写下一行、或算出一行所含内容的文件，都是探针，声明要逐一指名：测试调用来引发一个事件并记录它的辅助函数就是一个。
只用引发每个事件所用的值去调用探针的测试不是探针；把代码返回的东西交给探针、或不经探针引发事件的测试，是探针。
所以把代码的实例放在辅助函数里，测试就仍可自由改动。

绑定有探针时，追溯记录中的每个字段，既要查探针直接和间接导入的文件，也要查调用探针并传入观测值的文件。
追溯到被测代码就停下。产品算出的值就是要观测的效果。
列入 `probes` 的源文件只能在测试中编译或加载。
绝不把产品加载的文件列入 `probes`。Spex 会把探针排除在规则所依赖的代码之外。

假设下文的锁探针导入 `dist/observe.js`，在 `leave` 时根据 `lock.waiting.length` 算出 `queue`。
如果这个辅助函数由 `test/observe.ts` 编译而来，就在 `probes` 中列出 `test/observe.ts`，并确保 `files` 包括它或它所在的文件夹。
如果测试调用 `take`，并把返回值作为 `granted` 传给探针，也要列出该测试文件。
只用 `who` 调用探针的测试不列入 `probes`。

`spex verify` 在副本上开启探针运行项目的测试，读取测试写下的行，并让 TLC 让每个**记录序列**走过模型。
如果项目测试能为同样的事件和效果补充其他历程，就同时使用模块和探针。
模块驱动用例和模型的各步。TLC 从每个序列自己的起点开始检查，报告标明序列来自哪里。

| `binding.mjs` | `tests` | 绑定拥有 | 允许的用例在哪里看到 |
| --- | --- | --- | --- |
| 有 | 无 | 模块 | 经由模块 |
| 无 | 有 | 探针 | 在以该用例开头的测试序列中 |
| 有 | 有 | 两者 | 经由模块 |
| 无 | 无 | 都没有 | 绑定失败，`no binding.mjs and no tests` |

检查两种操作会不会都算作演练了同一个用例。
例如，如果探针把编辑文件和替换其所在的文件夹都记录成参数相同的 `put`，那么两个序列都可能以替换用例的各步开头。
如果规则或用例区分这两种操作，就使用不同的事件，如 `edit` 和 `replace`，或用参数指明实际操作。
确认仅靠编辑既不能满足以替换文件夹为步骤的允许用例，也不能在留存缺陷的副本上再现以替换文件夹为步骤的禁止用例。
如需添加事件或参数，就回到步骤 2 修改声明，再在步骤 3 让所有转译重新起草。

### 三种行

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

| 键 | 出现在 | 值 |
| --- | --- | --- |
| `spex` | 每一行 | `"start"`、`"record"` 或 `"end"` |
| `seq` | 每一行 | 序列：一个 1 到 200 个字符的字符串，在它的所有行上都相同，且不出现在同一文件中其他序列的任何行上 |
| `n` | 每一行 | 该行的位置：开始行为 `0`，第一条记录为 `1`，之后每条记录加一，结束行比最后一条记录多一 |
| `test` | 开始行，可选 | 给人看的字符串：让代码全新开始的那个测试 |
| `event` | 记录行 | 一个已声明事件的名字 |
| `params` | 记录行 | 每个已声明参数各一个值，不多不少；事件没有声明参数时可以省略 |
| `effect` | 记录行 | 每个已声明效果字段各一个值，不多不少；事件没有声明效果字段时可以省略 |

- 一行不带其他键，键可以按任意顺序出现。
- 文件中各行的顺序不被读取：只有 `seq` 和 `n` 决定一行的位置。
- 值的写法见[类型和值](#类型和值)，但 `values` 集合的值可以是任何能作为值的字符串，而不只是已声明的值：可打印 ASCII，不为空，两端没有空格，并且不是 `none`、`true` 或 `false`。整数保持在它声明的范围内。
- 开始行写在测试让代码全新开始、处于模型起始状态的地方；结束行写在测试的收尾处。

### 这些行写到哪里

| 问题 | 回答 |
| --- | --- |
| 写到哪里 | `SPEX_RECORDS` 指名的文件夹：一个绝对路径，测试开始时为空，测试启动的每个进程都继承它 |
| 探针何时开启 | 当 `SPEX_RECORDS` 已设置且不为空时；否则它什么也不写，所以项目自己运行测试时一切照旧 |
| 写进哪个文件 | 每个进程一个，直接放在那个文件夹里，命名为 `<name>.jsonl`；通常是 `<pid>.jsonl` |
| 怎样写 | 每行用一次写入整行追加：一个 JSON 对象，UTF-8，以 LF 结尾 |
| 一个进程中同时运行的测试 | 它们共用这个文件；探针为每个序列各保持一个计数器，在语言会运行线程时，用一把锁同时保护计数器和写入 |
| 两个进程 | 各有自己的文件，并且各自都可以从 1 开始给序列编号：一个序列是一个文件中的一个 `seq` |

### 序列，以及它何时完整

一个**序列**是一个文件中共用同一个 `seq` 的那些行。
当位置 0 上是它唯一的开始行、最高位置上是它唯一的结束行、其间每个位置上都是一条未被拒绝的记录时，它是**完整的**。
不完整的序列会在报告中被指名并说明原因，例如 `place 2 is missing` 或 `it has no end`；它在第一个缺口之前的记录会被判定（没有开始行时一条也不判定），结果是 `Inconclusive`，除非找到了更靠上的结果。
无法读取或不符合声明的行被**拒绝**，以其文件和行号指名（见 [results.md](results.zh-CN.md)）；它从自己的位置起破坏它所在的序列，不影响其他序列。
用序列的测试给它命名：报告把它称为 `"<test>" (<file>, seq "<seq>")`。

### 十行的探针

用 JavaScript，即下面那个绑定的探针：

```js
import { appendFileSync } from "node:fs";
import { join } from "node:path";
const folder = process.env.SPEX_RECORDS;
const places = new Map();
export function line(spex, seq, rest = {}) {
  if (!folder) return;
  const n = (places.get(seq) ?? -1) + 1;
  places.set(seq, n);
  appendFileSync(join(folder, `${process.pid}.jsonl`), `${JSON.stringify({ spex, seq, n, ...rest })}\n`);
}
```

用 Python，测试可能在线程中运行：

```python
import json, os, threading
_dir, _lock, _n = os.environ.get("SPEX_RECORDS"), threading.Lock(), {}
def line(kind, seq, **rest):
    if not _dir: return
    with _lock:
        _n[seq] = n = _n.get(seq, -1) + 1
        with open(os.path.join(_dir, "%d.jsonl" % os.getpid()), "a", encoding="utf-8") as f:
            f.write(json.dumps({"spex": kind, "seq": seq, "n": n, **rest}) + "\n")
```

两者都以 `line("start", seq, test=…)`、`line("record", seq, event=…, params=…, effect=…)` 和 `line("end", seq)` 的方式调用，JavaScript 版本用一个对象传其余部分。
用 Python 写的同一把锁，配上放在 `py/probe.py` 的这个探针、`files: [py]` 和 `tests: [python3, py/test_lock.py]`，与下面的 JavaScript 版本通过同一个守卫。

### 只有探针的绑定

[转译](#转译)中那把虚构的锁，由第二个守卫条目 `lock-10` 经由项目的测试来检查，它与 `lock-9` 的写法相同，只多了 `through the project's tests`，绑定为 `lock-tests`。
它的声明 `guards/bindings/lock-tests/binding.yaml` 带有与绑定 `lock` 相同的 `values` 和 `events`，然后是：

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

`test/lock-probe.mjs` 就是上面那个十行的探针。
`test/probed.mjs` 给每个测试一把全新的锁，它的获取和离开构成一个序列，每个效果都从锁本身读取：

```js
import { create, leave, take } from "../src/lock.mjs";
import { line } from "./lock-probe.mjs";

let sequences = 0;

// A fresh lock for the test t: its takes and leaves are one sequence.
export function probed(t) {
  const lock = create();
  const seq = String(++sequences);
  line("start", seq, { test: t.name });
  t.after(() => line("end", seq));
  return {
    take(who) {
      const granted = take(lock, who);
      line("record", seq, { event: "take", params: { who }, effect: { granted, holder: lock.holder, waiting: [...lock.waiting] } });
      return granted;
    },
    leave(who) {
      leave(lock);
      line("record", seq, { event: "leave", params: { who }, effect: { holder: lock.holder, queue: lock.waiting.length } });
      return lock.holder;
    },
  };
}
```

项目的测试 `test/lock.test.mjs`，每个允许的用例一个，另加一个：

```js
import { test } from "node:test";
import assert from "node:assert/strict";
import { probed } from "./probed.mjs";

test("a second taker waits", (t) => {
  const lock = probed(t);
  assert.equal(lock.take("ann"), true);
  assert.equal(lock.take("bob"), false);
});

test("the first waiting user is next", (t) => {
  const lock = probed(t);
  lock.take("ann");
  lock.take("cy");
  lock.take("bob");
  assert.equal(lock.leave("ann"), "bob");
});

test("a lock left free", (t) => {
  const lock = probed(t);
  lock.take("bob");
  lock.leave("bob");
  assert.equal(lock.take("cy"), true);
});
```

- 前两个测试各自以一个允许用例的各步开头，所以每个用例都能被看到。测试只在某个序列中途才到达的用例，看不到。
第一个测试还以禁止用例的各步开头，所以在带有留存缺陷 `grants-twice` 的副本上，它会再现那个用例（见[留存缺陷](#留存缺陷)）。
- 两个文件都参与写下这些行，所以都是探针：留存缺陷不能改动其中任何一个。只改动 `test/probed.mjs` 的留存缺陷，可以让测试在锁拒绝时报告获取被准许。
- `test/probed.mjs` 持有这把锁，所以测试只能经由它引发事件，`test/lock.test.mjs` 也就不是探针。
- 测试自己的代码 `test/lock.test.mjs` 可以随意改动：报告的计数说明测试到达模型的多少部分。
- 探针不改变锁所做的任何事，也不带任何预期结果。

## 留存缺陷

留存缺陷是一份 `git diff` 所写形式的统一 diff，放在 `guards/<guard>/faults/<name>.patch` 中。
每个禁止用例都需要一个**再现**它的留存缺陷：在它的副本上，代码做了该用例说绝不能发生的事，而规则在那里禁止它。一个缺陷可以再现几个禁止用例。

- 它的路径从根目录算起。它指名的每个路径都是规则所依赖的代码中的一个文件：绑定的 `files` 之一或位于其中某一项之下，并且在声明指名 `code` 时，是它的路径之一或位于其中某一项之下，且不含 `node_modules` 或 `.git` 这一段，也不以其路径、经由链接或以只在大小写上不同的名字指向探针：留存缺陷在一次运行所复制的代码中植入毛病，绝不在绑定里，不在探针里，也不在已安装的依赖里。
- 任何其他路径在守卫加载时都是错误：`Cannot be checked — guards/<guard>/faults/<name>.patch: <path> is not among the binding's files`、`… <path> is not among the code the rule depends on`，对探针则是 `… <path> is a probe of the binding; a kept fault changes the code, never the binding`。
- 它改动已存在的文本文件。不是统一 diff 的补丁，新增、删除或重命名文件的补丁，或者某个改动块的行数多于其头部所记数目的补丁，在守卫加载时是错误，并指出文件，除非其中根本没有改动，还指出行号。
- 第一个 `diff --git` 或 `--- ` 行之前的文字是它的说明，供人阅读；报告以文件名称呼留存缺陷。
- `spex` 自己把它应用到副本上，不用 Git：每个改动块放在它写明的行上，否则放在其上下文行和被删除的行能匹配的最近位置，两处同样近时取靠前的一处。应用补丁绝不会写入副本之外的文件。

本例有三个留存缺陷，每个禁止用例一个：`first-by-org.patch`、`every-claimant-blocked.patch` 和 `unselected-reported-blocked.patch`。`guards/environments-56/faults/first-by-org.patch` 恢复了项目曾经有过的一个缺陷，并再现用例“a later arrival takes the path”：

```diff
Restores the behavior before 6000e8c: the path goes to the first package by <org>, even over a standing copy.

diff --git a/src/lib/environment/exports.ts b/src/lib/environment/exports.ts
--- a/src/lib/environment/exports.ts
+++ b/src/lib/environment/exports.ts
@@ -663,18 +663,10 @@
     if (!held.has(path) && standingMarker(root, path)?.name === name) held.set(path, name);
   }
 
-  // 1. The basename's claim: the package whose copy stands at the path,
-  //    else the first in name order.
-  const standsFor = (source: SpecSource): boolean => {
-    const path = placedSpecPath(source.id);
-    const digest = digestOf(path);
-    if (digest === null || digest === NOT_A_FILE) return false;
-    return previous[source.name]?.path === path || standingMarker(root, path)?.name === source.name;
-  };
-  const claimants = [...ordered].sort((a, b) => Number(standsFor(b)) - Number(standsFor(a)) || byName(a, b));
+  // 1. The basename's claim: the first in name order.
   const claims = new Map<string, SpecSource>();
   const blocked = new Set<string>();
-  for (const source of claimants) {
+  for (const source of ordered) {
     const path = placedSpecPath(source.id);
     if (claims.has(path) || held.has(path)) blocked.add(source.name);
     else claims.set(path, source);
```

只在副本上植入或恢复缺陷。
绝不为了让缺陷能再现而改动项目自身的代码。

1. 在项目外为这些文件各做一份独立副本。只编辑副本。
2. 把每个原件与改动后的副本比较。将统一格式的 diff 保存到 `guards/<guard>/faults/<name>.patch`，在 `--- a/<path>` 和 `+++ b/<path>` 中使用同一个相对于项目根目录的路径。
3. 在 diff 前写上说明。

要恢复提交 `<fix>` 修正过的一个过去的缺陷：`git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > guards/<guard>/faults/<name>.patch`，然后加上说明。
这两个前缀选项使补丁在任何 Git 设置下读起来都一样。
如果克隆中没有那个提交（浅克隆就可能没有），或者该补丁已无法应用到现在的代码上，就按上述做法在副本上植入同样的缺陷。
能应用、只是所在行与它写明的不同的补丁无需改动。
没有 Git 时，按上面的形式手写 diff。

优先只引入一个缺陷。逐一尝试撤去每个独立改动，检查缺陷是否仍能再现相应的用例，并检验预期的观测点。
例如，两项检查可能各自都会拒绝同一次重复授权。如果两项检查必须同时失效，在补丁说明中解释原因。
能抓住组合起来的缺陷，只说明这项观测能发现组合故障。不能据此推断单独作出任一改动时的情况。

留存缺陷必须让代码仍能构建、绑定仍能工作：它改变的是代码做什么，而不是代码能否运行。
它必须让代码用已声明的值，在模型的某一步、某个用例的某一步，或测试写下的某条记录上，给出一个规则禁止的效果。
只是让代码以规则并不禁止的方式不同于模型的留存缺陷，不会被抓住。
在每份副本上，Spex 都检查模块为该禁止用例引发的序列，以及以该用例各步开头的每个测试序列。
每一步都必须给出该步写明的所有字段的值，而且在判定该序列的每份转译下，TLC 都必须在用例最后一步给出 `"forbidden"`。
如果项目自身的代码做到了这一点，报告就写明 `the code as it stands does this`，并列出第一个这样的序列。这个用例不算由任何留存缺陷再现。
否则，报告会列出通过项目自身代码上未见的违规再现该用例的每个留存缺陷及其第一个这样的序列，或写明 `reproduced by no kept fault`（见 [results.md](results.zh-CN.md)）。
如果规则在整个调用期间都必须成立，而违规可能在返回前消失，就选择一个在调用期间破坏规则、又在返回前恢复预期状态的缺陷。在抓住缺陷的序列中，找出规则禁止的中间效果。

## 绑定的审查说明

在步骤 5 中编写或复用 `guards/bindings/<binding>/review.md`。对每个已声明的事件写明谁执行它、它源于何处，包括用于准备状态的外部操作。写出代码调用的每一方，以及模型从它那里取用什么。说明测试在何处、何时读取实际效果，为什么这项观测能揭示违规。只适用于某个守卫的理由，在这份共用说明中写在该守卫名下。
把 `Effect` 和 `After` 的每个分支追溯到代码，把每个规则运算符追溯到相应条款。说明模型需要保留哪些区别，才能揭示一个可能出现的错误决定。

把测试没有走到的路径和观测点看不到的路径分开列出。
假设 CLI 和后台任务都调用 `save`。
如果测试只经过 CLI，即使到达了模型的每一步，也没有测试后台任务。
设在 `save` 上的探针能看到这两个调用方发起的写入，但如果恢复程序直接写文件，即使测试运行了它，也会绕过探针。

如果规则涵盖每一次调用，说明从不同入口出发的路径在效果发生之前在哪里会合。说明每个写入方、绕过观测点的路径，以及调用无法重叠时防止重叠的机制。
写明每个参数的来源和读取时刻。例如，记录服务实际发出的回复，另外观测随后的一次尝试。如果规则依赖这份回复，由 `After` 保留它。
要断言某次尝试期间没有写入，说明这次尝试在什么情况下开始和结束，以及如何在整个期间观测所有写入。连续的记录编号无法揭示根本没经过探针的写入。

对应关系改变时，更新说明。独立的 Drafter 仍只接收它们通常的输入。绑定没有说明时，写出它。CLI 不需要说明就能加载和检查守卫。

## 批准记录

`spex approve <guard>` 写入 `guards/<guard>/approval.json`：为用户批准的每个条目各记一个摘要，即带着用例的守卫条目、规则，以及两者直接引用的每一个条目。
记录中别无其他。
只改动守卫文件、转译、证明文件、留存缺陷、绑定或探针不需要重新批准。
运行 `spex verify <guard>` 检查改动。
早先版本写下的记录还可能含有文件的摘要：它们被忽略。

代用户批准之前，你要先向用户展示完整的输入。命令不会请求确认。
第一次批准、上一份记录无法读取以及给出 `--full` 时，`spex approve` 打印完整的审阅：守卫条目的语句、规则的语句，然后是每个用例及其类别、平实文字和守卫文件中对应的各步。
然后在 `Also recorded, not printed here:` 之下，它列出该记录中其他每个条目，每行一个；两个条目没有引用其他条目时，那里什么也不打印。
其余情况下，它只打印自上次批准以来变了什么：每个已改变的条目，在找到早先措辞且文字不同时，与取自仓库自身 Git 历史的早先措辞对照标记（`[-gone-]`、`{+added+}`）；找不到早先措辞的已消失条目只打印 `earlier wording unavailable`；每个未变的条目只列出其文件；守卫条目已改变或新增时，打印每个用例及其各步，否则说明用例的各步不是被批准的输入、不做比较；或者用一行说明没有任何变化。
这种审阅绝不能代替你自己向用户完整展示每一项输入。
它先在文本上检查每份转译的形式，既不需要 Java，也不需要 TLC 或证明系统。
如果自上次批准以来没有任何变化，且记录文件的字节与它将写入的相同，它让记录保持原样，并说明这一点。
绝不要手工编写或编辑这份记录。
`spex verify` 会指出此后每一个已改变、新增或消失的条目，在重新获得批准之前守卫不会通过。
无法按其写法读取的记录（例如合并冲突之后）使守卫成为 `not approved — <path>: <cause>`；`spex approve` 会说明这一点并替换它。
用例的各步不在批准之内，也没有工具检查它们是否说出了平实文字所说的内容：把各步连同文字一起给用户看；各步的改动会显示在 `guard.yaml` 的差异中。

## 检查记录

`spex verify` 检查完守卫之后写入 `guards/<guard>/checked.json`：工具上次对它确立了什么，按它们读过的内容记录。
把它与守卫及其每次修订一起提交。

```json
{
  "code": {
    "sha256": "<64 个十六进制数字>"
  },
  "faults": {
    "sha256": "<64 个十六进制数字>"
  },
  "format": 2,
  "model": {
    "proofs": "<证明系统的版本>",
    "sha256": "<64 个十六进制数字>",
    "spex": "<Spex 的版本>",
    "tlc": "<TLC 的版本>"
  }
}
```

- `model.sha256` 是守卫模型文件的摘要：每个被批准的条目（按批准记录对它取摘要的方式）、`guard.yaml`、绑定的 `binding.yaml`，以及 `translations/` 和 `proofs/` 中的每个文件。只有在每份转译下各用例都成立、各转译一致或只有一份、TLC 检查了模型并发现规则得到遵守且在某一步适用、证明被接受时，才写入这一部分。
- `code.sha256` 是规则所依赖代码（声明中的 `code`）各文件的摘要。只有守卫通过时，才写入这一部分。
- `faults.sha256` 是留存缺陷各项输入的摘要：模型和代码的摘要、绑定文件夹中的每个文件、每个探针和每个留存缺陷。只有每个留存缺陷都试过并被抓住、留存缺陷再现了每个禁止用例，且 `code` 部分重新写入时，才写入这一部分。留存缺陷取自记录时保留它，其他情况下去掉它。
- 每个部分都可以缺失。记录中没有时间、机器或修订，只在它的字节改变时才写入。

如果可读记录的 `model` 部分与当前模型的摘要相符，`spex verify` 就不再运行模型检查和证明，并写出 `Not run again: the model check and the proofs, as the check record holds them.`
如果它与模型相符而与代码不符，那就是代码改变了而模型没有：守卫需要跟上变更（[SKILL.zh-CN.md](../SKILL.zh-CN.md#让守卫跟上变更)）。
如果模型、代码、绑定文件夹、探针和留存缺陷都与 `faults` 部分所记的相符，它就不试验任何留存缺陷，从记录中认定每个缺陷都被抓住，并写出 `Not run again: the kept faults, as the check record holds them.`
改动检查记录各项摘要之外的测试或辅助文件后，运行 `spex verify --full <guard>`，重新试验留存缺陷。
`spex verify --full` 不从任何记录中取用什么。
绝不要手写或手改这份记录。
无法读取的记录（例如合并冲突之后）算作没有记录。
如果输入有冲突，先解决冲突。
按步骤 1 审查受影响的守卫，在工作目录中逐个指名检查，再按[检查记录](results.zh-CN.md#检查记录)中的说明处理 Spex 写入的记录。

## 绑定有模块之前

绑定还没有模块和探针时，`spex verify` 也能加载守卫，所以可以在技能的步骤 5 之前起草、比较转译，并让 TLC 检查它们。
对于新绑定，在步骤 5 之前：

- 绑定的文件夹里只有 `binding.yaml`，其中有 `values`、`events`、`files`，在需要缩小范围时还有 `code`，没有 `commands`、`probes` 或 `tests`；
- 守卫的文件夹里有 `guard.yaml` 和 `translations/`，没有留存缺陷。它的 `proofs/` 到步骤 6 才有。

在保存第一份转译之前，守卫因为没有转译而 `Cannot be checked`，而 `spex guard bundle` 会写出 TLA+ 形式的声明，供各个 Drafter 使用（见 [TLA+ 形式的声明](#tla-形式的声明)）。

有了这些，报告的 `Cases, without the code`、`Translations against each other`、`On the model` 和 `Proofs` 四行是完整的，并且项目中的任何东西都不会运行。
它的 `On the code` 一行显示 `not validated`，在它之前的检查有缺口时还带有原因，它的结果是 `Inconclusive`：转译不一致时带有 `the translations differ`，转译一致且模型已检查之后带有 `a failing binding: no binding.mjs and no tests`。
缺少某个证明文件时，`Proofs` 一行显示 `not accepted — guards/<guard>/proofs/<name>_proofs.tla: not found — every translation needs its proofs`。
区块以 `Does not pass` 结束。
步骤 5 加上模块、探针或两者、绑定审查说明、`commands`，有探针时还有 `probes` 和 `tests`，以及每个禁止用例的留存缺陷。
[results.md](results.zh-CN.md) 解释这份报告。
