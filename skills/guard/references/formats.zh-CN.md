<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=0491621eeccb3352823d62c00648b29176914547522f276e5da1fcc2c9a291d6 own=28c34aca18b74aa847c562e591684534725cb54834008be16512e54991d18e33 -->
> 本文件是 `formats.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# 守卫的文件

条目、声明、守卫文件和 Spex 记录的形式，即 `spex verify` 和 `spex approve` 读取它们的方式。
守卫是 `spex verify` 执行的一个测试条目，连同 `guards/<its ID>/` 下说明如何执行的文件。
这个条目是**守卫条目**，`guard.yaml` 是**守卫文件**，**规则**是守卫检查的那一个行为条目。
本文件从头到尾以一个守卫为例：Spex 自己的第一个守卫 `environments-56`，它检查一次安装放进项目的规格，在之后的安装带来另一个包的同名规格时，仍保有它的路径。
步骤 5 编写的文件的形式见 [module-and-faults.zh-CN.md](module-and-faults.zh-CN.md) 和 [probes.zh-CN.md](probes.zh-CN.md)，前者有这个守卫的模块和一个留存缺陷。
它的转译和证明没有给出：[translation-form.zh-CN.md](translation-form.zh-CN.md) 和 [proof-form.zh-CN.md](proof-form.zh-CN.md) 用一条虚构的规则代替，这样这个守卫的任何 Drafter 都不会读到它的转译。

## 目录

- [文件的位置](#文件的位置)
- [条目](#条目)
- [类型和值](#类型和值)
- [声明：binding.yaml](#声明bindingyaml)
- [TLA+ 形式的声明](#tla-形式的声明)
- [守卫文件：guard.yaml](#守卫文件guardyaml)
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
| 规则周围的[行为描述](account.zh-CN.md) | `guards/bindings/<binding>/account.md`，规则谈到同一事物的各个守卫共用一份 |
| 绑定的探针 | 它的声明中 `probes` 所指名的路径：在绑定的文件夹中，或者在一次运行所复制的文件之中，项目的测试从哪里构建就放在哪里 |

- `<guard>` 是守卫条目的 ID，例如 `environments-56`。
- 直接位于 `guards/` 下、除 `bindings` 之外的每个文件夹都是一个守卫。没有 `guard.yaml` 的文件夹会被报告为 `Cannot be checked — guards/<name>/guard.yaml: not found`，所以不要在那里放别的文件夹。
- 守卫的文件夹只放 `guard.yaml`、`translations/`、`proofs/`、`faults/`、`approval.json` 和 `checked.json`，不放别的东西。`translations/` 只放 `<name>.tla` 文件，`proofs/` 只放 `<name>_proofs.tla` 文件，`faults/` 只放 `<name>.patch` 文件。除 `.DS_Store` 文件之外，任何其他条目都是错误。
- 证明文件的 `<name>` 是该守卫某份转译的名字。不对应任何转译的证明文件是错误：`guards/<guard>/proofs/<name>_proofs.tla: no translation <name>; a proof file is named after the translation it proves`。
- 绑定的文件夹里有 `binding.yaml`。它可以没有 `binding.mjs`：直到本技能的步骤 5（见[绑定有模块之前](#绑定有模块之前)），以及在绑定只有探针时一直如此（见[探针](probes.zh-CN.md)）。绑定文件夹里的文件都不经批准：`spex verify` 在每次运行时检查绑定。
- 守卫、绑定或留存缺陷的名字由字母、数字、`.`、`_` 和 `-` 组成，以字母或数字开头。转译的名字限制更严（见[转译](translation-form.zh-CN.md#转译)）。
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
- 一步的参数和效果中的值、模块接收和返回的值，以及探针各行中的值，都这样书写。一步和模块只使用已声明的值；探针的行可以带有集合的任意值（见[探针](probes.zh-CN.md)）。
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
# The function that gives the path of a placed spec, by which every
# placement reaches it, and the function by which a copy leaves, at
# that path or at the path a previous record names (review.md).
sinks: [placedSpecPath, "removeUnchanged("]
```

| 键 | 内容 |
| --- | --- |
| `values` | 具名的值的集合，每个都是一个由 `declared` 以及（集合有顺序时）`order` 组成的映射。可以省略 |
| `events` | 绑定能引发什么，以及能从每个事件观察到什么。至少一个事件。`params` 是它的具名输入，`effect` 是从它观察到的具名字段，各带一个类型。两者都可以省略 |
| `files` | 一次运行会复制的项目文件。项目中存在的路径，从根目录算起，用 `/` 书写，每个只列一次，且不含 `node_modules` 或 `.git` 这一段。任何一项都不能是 `guards` 或位于其下，无论是按名字还是经由链接：绑定的文件夹会单独复制，不是被测代码。跟随链接后通到项目之外的路径会被拒绝：`files: '<path>' leads out of the project`。文件夹会整个复制，但不含任何名为 `node_modules`、`.git` 或 `.DS_Store` 的条目 |
| `code` | 规则所依赖的代码：一个路径列表，每一项是 `files` 中的一项或位于其下的文件或文件夹，写法与 `files` 的一项相同。省略或为空时，取 `files` 中的每个文件。始终排除探针，即使它在所列文件夹中。留存缺陷只改动这些文件；其中某个文件改变时，守卫可能需要跟上变更（[检查记录](#检查记录)）。不被复制的路径会被拒绝：`code: '<path>' is not among the files a run copies` |
| `commands` | 在副本中依次运行，用来构建它。每条命令是一个词的列表，程序在前，不经 shell 运行，以副本为工作文件夹。第一个词为 `node` 时，运行的是运行 `spex` 的那个 Node。非零退出状态算作绑定失败。每条命令在 `limits.seconds` 秒后被停止，这算作超时。可以省略 |
| `probes` | 每个探针：一个装着写下一行、或算出一行所含内容的代码的文件，测试调用来引发一个事件并记录它的辅助函数就是这样，只在测试中编译或加载。一个包含一个或多个路径的列表，从根目录算起，用 `/` 书写，每个都是绑定文件夹中或 `files` 之中的一个文件。跟随链接后通到项目之外的路径会被拒绝：`probes: '<path>' leads out of the project`。与 `tests` 同时出现，或者省略（见[探针](probes.zh-CN.md)） |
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
它不搜索其他文件。`files` 之外的写入者不会被看到，经由其他文本产生该效果的写入者也不会，例如由某个库自己拼出语句的写入者。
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

[TLA+ 形式的声明定义了什么](translation-form.zh-CN.md#tla-形式的声明定义了什么)说明了其中每个名字是什么。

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
- 某条命令启动的进程在该命令结束时被停止：绝不要在 `commands` 中启动留待后用的进程。模块的序列需要的，在模块的 `start` 和 `stop` 中启动和结束；测试需要的，在测试自己的准备和清理中启动和结束。
- 通过开启自己的会话而离开了启动者所在进程组的进程，在 macOS 上不会被停止，无论是在时间限度时还是在其他任何时候。在 Linux 上，只有当它环境中的某一项仍带有副本自己那个全新文件夹的路径时（它得到的临时文件夹变量就是这样），它才会被停止。如果代码或某个测试会启动这样的进程，就在模块的 `stop` 或测试的清理中结束它，并在超时之后检查没有留下这样的进程。

**选择限度。**
给 `limits.seconds` 留出余地，容纳其中最慢的那一项：构建、TLC 的一次运行、证明系统对一个证明文件的运行、在副本上引发模型每一步的进程，或者测试命令。
到达的状态没有尽头的模型，在任何限度下都做不完：要改正的是转译，而不是限度。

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
如果它与模型相符而与代码不符，那就是代码改变了而模型没有：如果检查因此达不到要求，守卫可能需要跟上变更（[SKILL.zh-CN.md](../SKILL.zh-CN.md#让守卫跟上变更)）。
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
