<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=0844bdac444709dade9b475dc4b8d8ee3fac45b4666d3fef72f9fa1eac88c2a2 own=a1c4fd60521febdf66fd543185823c5ffdc7b6487cc044d70727fa6531eccd44 -->
> 本文件是 `module-probes-faults.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# 模块、探针、留存缺陷和审查说明

步骤 5 编写的文件的形式，即 `spex verify` 读取它们的方式，以及编写它们的规则：绑定的模块和探针、守卫的留存缺陷，以及绑定的审查说明。
例子取自 [formats.zh-CN.md](formats.zh-CN.md) 中从头走到尾的守卫 `environments-56`；探针的例子取自 [translation-form.zh-CN.md](translation-form.zh-CN.md#一个例子) 中虚构的锁。

## 目录

- [模块：binding.mjs](#模块bindingmjs)
- [探针](#探针)
- [留存缺陷](#留存缺陷)
- [绑定的审查说明](#绑定的审查说明)

## 模块：binding.mjs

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

**探针**是一个用代码的语言写成的小文件，只在测试中编译或加载，代码每完成一个事件，它就写下一行。
它不改变代码所做的任何事，并从代码本身读取每个效果，绝不取自测试的预期。

### 探针在哪里看到一个事件

优先使用能在规则应当成立时观测到效果的现有边界。如果没有这样的边界，就使用能观测到该效果的现有日志。如果两者都做不到，再添加只编译进测试的观测代码。
在操作生效处记录实际输入和效果，包括模型加以区分的拒绝或失败。若事件的执行时间重叠，且规则依赖它们生效的先后顺序，就按生效顺序记录。
若声称能看到某项资源的每一次变化，就说明如何检查观测点是否覆盖了所有相关的写入路径。记录可能绕过观测点的路径，据此限定能作出的判断。

### 哪些文件是探针

凡是其代码写下一行、或算出一行所含内容的文件，都是探针，声明要逐一指名：测试调用来引发一个事件并记录它的辅助函数就是一个。
只用引发每个事件所用的值去调用探针的测试不是探针；把代码返回的东西交给探针、或不经探针引发事件的测试，是探针。
所以把代码的实例放在辅助函数里，测试就仍可自由改动。

绑定有探针时，追溯记录中的每个字段，既要查探针直接和间接导入的文件，也要查调用探针并传入观测值的文件。遇到构建产物，要找到对应的源文件。
追溯到被测代码就停下。产品算出的值就是要观测的效果。
列入 `probes` 的源文件只能在测试中编译或加载。
绝不把产品加载的文件列入 `probes`。Spex 会把探针排除在规则所依赖的代码之外。

假设下文的锁探针导入 `dist/observe.js`，在 `leave` 时根据 `lock.waiting.length` 算出 `queue`。
如果这个辅助函数由 `test/observe.ts` 编译而来，就在 `probes` 中列出 `test/observe.ts`，并确保 `files` 包括它或它所在的文件夹。
如果测试调用 `take`，并把返回值作为 `granted` 传给探针，也要列出该测试文件。
只用 `who` 调用探针的测试不列入 `probes`。

### 用例在哪里看到

`spex verify` 在副本上开启探针运行项目的测试，读取测试写下的行，并让 TLC 让每个**记录序列**走过模型。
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
- 值的写法见[类型和值](formats.zh-CN.md#类型和值)，但 `values` 集合的值可以是任何能作为值的字符串，而不只是已声明的值：可打印 ASCII，不为空，两端没有空格，并且不是 `none`、`true` 或 `false`。整数保持在它声明的范围内。
- 开始行写在测试让代码全新开始、处于模型起始状态的地方；结束行写在测试的收尾处。
- 让序列跟着它所关于的那个实例，这样同时运行的测试绝不会写进同一个序列。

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
无法读取或不符合声明的行被**拒绝**，以其文件和行号指名（见 [results.md](results.zh-CN.md#结果为什么是-inconclusive)）；它从自己的位置起破坏它所在的序列，不影响其他序列。
用序列的测试给它命名：报告把它称为 `"<test>" (<file>, seq "<seq>")`。

连续的编号只能说明记录连续。要报告某事没有发生，必须在一次确实发生且有明确起止的尝试中，全程观测所有可能产生该效果的位置。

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

[转译](translation-form.zh-CN.md#转译)中那把虚构的锁，由第二个守卫条目 `lock-10` 经由项目的测试来检查，它与 `lock-9` 的写法相同，只多了 `through the project's tests`，绑定为 `lock-tests`。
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

留存缺陷必须让代码仍能构建、绑定仍能工作：它改变的是代码做什么，而不是代码能否运行。
它必须让代码用已声明的值，在模型的某一步、某个用例的某一步，或测试写下的某条记录上，给出一个规则禁止的效果。
只是让代码以规则并不禁止的方式不同于模型的留存缺陷，不会被抓住。
在每份副本上，Spex 都检查模块为该禁止用例引发的序列，以及以该用例各步开头的每个测试序列。
每一步都必须给出该步写明的所有字段的值，而且在判定该序列的每份转译下，TLC 都必须在用例最后一步给出 `"forbidden"`。
如果项目自身的代码做到了这一点，报告就写明 `the code as it stands does this`，并列出第一个这样的序列。这个用例不算由任何留存缺陷再现。
否则，报告会列出通过项目自身代码上未见的违规再现该用例的每个留存缺陷及其第一个这样的序列，或写明 `reproduced by no kept fault`（见 [results.md](results.zh-CN.md#留存缺陷与禁止用例)）。

补丁本身：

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

植入缺陷的做法：

1. 在项目外为这些文件各做一份独立副本。只编辑副本。
2. 把每个原件与改动后的副本比较。将统一格式的 diff 保存到 `guards/<guard>/faults/<name>.patch`，在 `--- a/<path>` 和 `+++ b/<path>` 中使用同一个相对于项目根目录的路径。
3. 在 diff 前写上说明。

要恢复提交 `<fix>` 修正过的一个过去的缺陷：`git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > guards/<guard>/faults/<name>.patch`，然后加上说明。
这两个前缀选项使补丁在任何 Git 设置下读起来都一样。
如果克隆中没有那个提交（浅克隆就可能没有），或者该补丁已无法应用到现在的代码上，就按上述做法在副本上植入同样的缺陷。
能应用、只是所在行与它写明的不同的补丁无需改动。
没有 Git 时，按上面的形式手写 diff。

## 绑定的审查说明

说明是 `guards/bindings/<binding>/review.md`。对于每个已声明的事件，说明由谁执行，指出执行它的代码或对应的外部操作，并写明每个参数的来源和读取时刻。如果事件只用于准备状态，说明它准备了什么。指名代码调用的每一方，以及模型从它那里取得了什么。需要观测时，说明测试在何处、何时读取什么，为什么这项观测能揭示违规。只适用于某个守卫的理由，在这份共用说明中写在该守卫的名下。
把 `Effect` 和 `After` 的每个分支追溯到实现，把 `When`、`While` 和 `Shall` 追溯到条目。说明模型保留了哪些区别，并为每项观测举出一个它能揭示的、可能出现的错误决定。
在该守卫的名下，按[行为描述](account.zh-CN.md#记入审查说明)所述，写明每个描述项的归处或不纳入它的理由、每条并入另一条的路径保留了什么或什么表明没有丢失任何东西，以及每个未决的描述项或区别。
写明 `apart` 下的每个路径为何含有汇点却不是规则所依赖的代码。

分成两份清单：测试没有走到的已知相关路径，以及观测点看不到的路径。
假设 CLI 和后台任务都调用 `save`。
如果测试只经过 CLI，即使到达了模型的每一步，也没有测试后台任务。
设在 `save` 上的探针能看到这两个调用方发起的写入，但如果恢复程序直接写文件，即使测试运行了它，也会绕过探针。
如果只用探针，就对测试未到达的模型步骤作出交代：哪些是代码无法引发的，哪些只在代码不保留的历史上有所不同，哪些尚未尝试。

说明从不同入口出发的路径在效果发生之前在哪里会合、哪些路径绕过观测点，以及声称调用串行时保证串行的机制。如果规则涵盖每一次调用，就说明每个写入方。
参数是一份回复时，记录服务实际发出的回复，另外观测随后的一次尝试。如果规则依赖这份回复，由 `After` 保留它。
要断言某次尝试期间没有写入，说明这次尝试在什么情况下开始和结束，以及如何在整个期间观测所有写入。

如果已有绑定缺少说明，就把它写出来。独立的 Drafter 仍只接收它们通常的输入。CLI 不需要说明就能加载和检查守卫。
