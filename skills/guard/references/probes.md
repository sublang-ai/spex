<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# The probes

The form of a binding's probes, as `spex verify` reads the lines they write, and the rules for writing them, for Step 5 of the skill where a binding has probes.
The examples come from the made-up lock of [translation-form.md](translation-form.md#an-example).

A **probe** is a small file in the code's language, compiled or loaded only in tests, that writes one line for each event the code completes.
It changes nothing the code does, and reads each effect from the code itself, never from what the test expects.

## Contents

- [Where a probe sees an event](#where-a-probe-sees-an-event)
- [Which files are probes](#which-files-are-probes)
- [The three lines](#the-three-lines)
- [Where the lines go](#where-the-lines-go)
- [A sequence, and when it is whole](#a-sequence-and-when-it-is-whole)
- [A probe in ten lines](#a-probe-in-ten-lines)
- [A binding with probes alone](#a-binding-with-probes-alone)

## Where a probe sees an event

Start with an existing boundary where the effect can be observed when the rule applies. If no such boundary sees it, use an existing log that does. If neither sees it, add instrumentation compiled only into tests.
Record actual inputs and effects where they take effect, including refusals or failures the model distinguishes. For overlapping events, preserve the order they take effect when the rule depends on it.
For a claim about every change to a resource, explain how you checked that the observation covers all relevant writers. Record any paths that can bypass it and limit the claim accordingly.

## Which files are probes

Every file whose code writes a line or works out what one holds is a probe, and the declaration names each: a helper the tests call to cause an event and record it is one.
A test that only calls the probes, with the values each event is caused with, is none; a test that gives a probe what the code returned, or causes an event other than through a probe, is one.
So keep the code's instance inside the helper, and the tests stay free to change.

Trace each recorded field through the files the probe imports directly or indirectly and the callers that pass observed values to the probe. Map built files back to their sources.
Stop at the code under test. A value the product computes is the effect you observe.
Every source file listed under `probes` must be compiled or loaded only in tests.
Never list a file the product loads. Spex excludes probes from the code the rule depends on.

Suppose the lock probe below imports `dist/observe.js` to compute `queue` from `lock.waiting.length` on `leave`.
If the build compiles that helper from `test/observe.ts`, list `test/observe.ts` under `probes` and make sure `files` includes it or its folder.
If a test calls `take` and passes its return value to the probe as `granted`, list that test too.
A test that only calls the probe with `who` stays out of `probes`.

## The three lines

```json
{"spex":"start","seq":"7","n":0,"test":"a second taker waits"}
{"spex":"record","seq":"7","n":1,"event":"take","params":{"who":"ann"},"effect":{"granted":true,"holder":"ann","waiting":[]}}
{"spex":"end","seq":"7","n":2}
```

| Key | In | Value |
| --- | --- | --- |
| `spex` | every line | `"start"`, `"record"` or `"end"` |
| `seq` | every line | the sequence: a string of 1 to 200 characters, the same on all its lines and on no other sequence's line in the same file |
| `n` | every line | the line's place: `0` on the start, `1` on the first record, one more on each record after it, and one more than the last record's on the end |
| `test` | a start, optional | a string for people: the test that made the fresh start |
| `event` | a record | a declared event's name |
| `params` | a record | a value for every declared param and no other; may be left out where the event declares none |
| `effect` | a record | a value for every declared effect field and no other; may be left out where the event declares none |

- A line holds no other key, and keys may stand in any order.
- The order of lines in a file is not read: `seq` and `n` alone place a line.
- A value is written as in [Types and values](formats.md#types-and-values), but a value of a `values` set may be any string that can be a value, not only a declared one: printable ASCII, not empty, no space at either end, and none of `none`, `true` and `false`. A whole number stays in its declared range.
- A start stands where a test makes the code fresh, in the state the model starts in; the end in the test's tear-down.
- Keep the sequence with the instance it is about, so that tests that run at once never write into one sequence.

## Where the lines go

| Question | Answer |
| --- | --- |
| Where | the folder `SPEX_RECORDS` names: an absolute path, empty when the tests start, which every process the tests start inherits |
| When a probe is on | when `SPEX_RECORDS` is set and not empty; otherwise it writes nothing, so the project's own runs of its tests are as before |
| Which file | one for each process, directly in that folder, named `<name>.jsonl`; `<pid>.jsonl` is the usual one |
| How | each line appended whole by one write: one JSON object, UTF-8, ended by LF |
| Tests that run at once in one process | they share the file; the probe keeps one counter for each sequence, and guards counter and write with one lock where the language runs threads |
| Two processes | each has its own file, and each may number its sequences from 1: a sequence is one `seq` of one file |

## A sequence, and when it is whole

A **sequence** is the lines of one file that share a `seq`.
It is **whole** where place 0 holds its one start, its highest place its one end, and every place between one record that is not refused.
A sequence that is not whole is named in the report with why, as `place 2 is missing` or `it has no end`; its records before the first gap are judged, none where it has no start, and the result is `Inconclusive` unless a higher one was found.
A line that cannot be read, or that does not match the declaration, is **refused**, named by its file and line ([results.md](results.md#why-a-result-is-inconclusive)); it spoils its own sequence from its place on, and no other.
Name a sequence by its test: the report names it as `"<test>" (<file>, seq "<seq>")`.

Consecutive numbers show only that the records are continuous. To report that something did not happen, observe the whole of an actual, bounded attempt at every point the effect could occur.

## A probe in ten lines

In JavaScript, the probe of the binding below:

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

In Python, where tests may run in threads:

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

Each is called as `line("start", seq, test=…)`, `line("record", seq, event=…, params=…, effect=…)` and `line("end", seq)`, the JavaScript one with an object for the rest.
The same lock written in Python, with this probe in `py/probe.py`, `files: [py]` and `tests: [python3, py/test_lock.py]`, passes the same guard as the JavaScript one below.

## A binding with probes alone

The made-up lock of [A translation](translation-form.md#a-translation), checked through the project's tests by a second guard item, `lock-10`, which reads as `lock-9` does but for `through the project's tests`, on the binding `lock-tests`.
Its declaration, `guards/bindings/lock-tests/binding.yaml`, holds the same `values` and `events` as the binding `lock`, then:

```yaml
files: [src, test]
probes: [test/lock-probe.mjs, test/probed.mjs]
tests: [node, --test, 'test/*.test.mjs']
```

`test/lock-probe.mjs` is the ten-line probe above.
`test/probed.mjs` gives each test a fresh lock whose takes and leaves are one sequence, reading each effect from the lock itself:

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

The project's tests, `test/lock.test.mjs`, one for each permitted case and one more:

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

- The first two tests each open with a permitted case's steps, so each case is seen. A case the tests reach only in the middle of a sequence is not seen.
The first test also opens with the forbidden case's steps, so on the copy with the kept fault `grants-twice` it reproduces that case ([Kept faults](module-and-faults.md#kept-faults)).
- Both files take part in writing the lines, so both are probes: a kept fault may change neither. A kept fault that changed `test/probed.mjs` alone could have the tests report a take as granted while the lock refuses it.
- `test/probed.mjs` holds the lock, so a test can cause an event only through it, and `test/lock.test.mjs` is no probe.
- The tests' own code, `test/lock.test.mjs`, may change freely: the report's counts say how much of the model the tests reach.
- The probe changes nothing the lock does and holds no expected outcome.
