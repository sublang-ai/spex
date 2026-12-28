<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->
<!-- skill-atlas:source sha256=e0ff9c3f79d6b762986b2940b9cca1eb8151b793e1149567b266dffb7b80eeb9 own=bb5a09ae9b4aa8fc3f6831de1b4b283c05094ab0b4a8a8630591d7a11b339e97 -->
> 本文件是 `probes.md` 的简体中文译本，供人阅读；代理使用的是原文件。

# 探针

绑定的探针的形式，即 `spex verify` 读取探针所写各行的方式，以及编写探针的规则，供技能的步骤 5 在绑定有探针时使用。
例子取自 [translation-form.zh-CN.md](translation-form.zh-CN.md#一个例子) 中虚构的锁。

**探针**是一个用代码的语言写成的小文件，只在测试中编译或加载，代码每完成一个事件，它就写下一行。
它不改变代码所做的任何事，并从代码本身读取每个效果，绝不取自测试的预期。

## 目录

- [探针在哪里看到一个事件](#探针在哪里看到一个事件)
- [哪些文件是探针](#哪些文件是探针)
- [三种行](#三种行)
- [这些行写到哪里](#这些行写到哪里)
- [序列，以及它何时完整](#序列以及它何时完整)
- [十行的探针](#十行的探针)
- [只有探针的绑定](#只有探针的绑定)

## 探针在哪里看到一个事件

优先使用能在规则应当成立时观测到效果的现有边界。如果没有这样的边界，就使用能观测到该效果的现有日志。如果两者都做不到，再添加只编译进测试的观测代码。
在操作生效处记录实际输入和效果，包括模型加以区分的拒绝或失败。若事件的执行时间重叠，且规则依赖它们生效的先后顺序，就按生效顺序记录。
若声称能看到某项资源的每一次变化，就说明如何检查观测点是否覆盖了所有相关的写入路径。记录可能绕过观测点的路径，据此限定能作出的判断。

## 哪些文件是探针

凡是其代码写下一行、或算出一行所含内容的文件，都是探针，声明要逐一指名：测试调用来引发一个事件并记录它的辅助函数就是一个。
只用引发每个事件所用的值去调用探针的测试不是探针；把代码返回的东西交给探针、或不经探针引发事件的测试，是探针。
所以把代码的实例放在辅助函数里，测试就仍可自由改动。

追溯记录中的每个字段，既要查探针直接和间接导入的文件，也要查调用探针并传入观测值的文件。遇到构建产物，要找到对应的源文件。
追溯到被测代码就停下。产品算出的值就是要观测的效果。
列入 `probes` 的源文件只能在测试中编译或加载。
绝不把产品加载的文件列入 `probes`。Spex 会把探针排除在规则所依赖的代码之外。

假设下文的锁探针导入 `dist/observe.js`，在 `leave` 时根据 `lock.waiting.length` 算出 `queue`。
如果这个辅助函数由 `test/observe.ts` 编译而来，就在 `probes` 中列出 `test/observe.ts`，并确保 `files` 包括它或它所在的文件夹。
如果测试调用 `take`，并把返回值作为 `granted` 传给探针，也要列出该测试文件。
只用 `who` 调用探针的测试不列入 `probes`。

## 三种行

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

## 这些行写到哪里

| 问题 | 回答 |
| --- | --- |
| 写到哪里 | `SPEX_RECORDS` 指名的文件夹：一个绝对路径，测试开始时为空，测试启动的每个进程都继承它 |
| 探针何时开启 | 当 `SPEX_RECORDS` 已设置且不为空时；否则它什么也不写，所以项目自己运行测试时一切照旧 |
| 写进哪个文件 | 每个进程一个，直接放在那个文件夹里，命名为 `<name>.jsonl`；通常是 `<pid>.jsonl` |
| 怎样写 | 每行用一次写入整行追加：一个 JSON 对象，UTF-8，以 LF 结尾 |
| 一个进程中同时运行的测试 | 它们共用这个文件；探针为每个序列各保持一个计数器，在语言会运行线程时，用一把锁同时保护计数器和写入 |
| 两个进程 | 各有自己的文件，并且各自都可以从 1 开始给序列编号：一个序列是一个文件中的一个 `seq` |

## 序列，以及它何时完整

一个**序列**是一个文件中共用同一个 `seq` 的那些行。
当位置 0 上是它唯一的开始行、最高位置上是它唯一的结束行、其间每个位置上都是一条未被拒绝的记录时，它是**完整的**。
不完整的序列会在报告中被指名并说明原因，例如 `place 2 is missing` 或 `it has no end`；它在第一个缺口之前的记录会被判定（没有开始行时一条也不判定），结果是 `Inconclusive`，除非找到了更靠上的结果。
无法读取或不符合声明的行被**拒绝**，以其文件和行号指名（见 [results.md](results.zh-CN.md#结果为什么是-inconclusive)）；它从自己的位置起破坏它所在的序列，不影响其他序列。
用序列的测试给它命名：报告把它称为 `"<test>" (<file>, seq "<seq>")`。

连续的编号只能说明记录连续。要报告某事没有发生，必须在一次确实发生且有明确起止的尝试中，全程观测所有可能产生该效果的位置。

## 十行的探针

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

## 只有探针的绑定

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
第一个测试还以禁止用例的各步开头，所以在带有留存缺陷 `grants-twice` 的副本上，它会再现那个用例（见[留存缺陷](module-and-faults.zh-CN.md#留存缺陷)）。
- 两个文件都参与写下这些行，所以都是探针：留存缺陷不能改动其中任何一个。只改动 `test/probed.mjs` 的留存缺陷，可以让测试在锁拒绝时报告获取被准许。
- `test/probed.mjs` 持有这把锁，所以测试只能经由它引发事件，`test/lock.test.mjs` 也就不是探针。
- 测试自己的代码 `test/lock.test.mjs` 可以随意改动：报告的计数说明测试到达模型的多少部分。
- 探针不改变锁所做的任何事，也不带任何预期结果。
