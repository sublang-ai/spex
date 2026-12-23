<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# Fitting a past tree

A replay judges past code by today's guard. The past tree may keep that code elsewhere, lack files the binding names, build differently or offer other calls. Fit it by the steps below, in order, and stop at the first that works. Use the same fitting on both commits of a pair wherever both need one, and show every fitting in the report.

One limit holds throughout: the past code under the binding's `code` is what is checked, as it was. Nothing below replaces or edits it.

## Before running anything

Check that the commit can show the defect at all. Its tree must hold every event of the defect's own sequence and every place its effects are read from. A binding with a module tests every step of the model, so there the tree must hold every event the model speaks of: a commit from before one existed, as an install with no removal yet, cannot be judged whole. Where the tree lacks only one value of an event's param, as one of several moments to wait, the other steps still stand, since each is caused after a fresh start and judged by itself: the run can carry a defect out whose own sequence needs no such value, but it is no control. Name the value. A binding with probes alone judges the sequences the tests record, and can show a defect on a tree that lacks an unrelated event. Where the commit cannot show it, record the defect as not replayed there and go to the next pair.

Note the command line and the file formats of that commit too, such as an option since renamed or a record with fewer parts. An adapter has to speak them.

## 1. Paths moved

Give `--map <then>=<now>` for each folder or file that has moved, so the past code stands where the binding's `files`, `code` and imports expect it. Write each `--map` as its own words on the command line.

```sh
node <skill>/scripts/replay.mjs --guard <guard> --at <commit> \
  --map packages/cli/src=src --map packages/cli/tsconfig.json=tsconfig.json --output <folder>
```

A mapping moves a path to a place the tree does not hold; the script refuses one that would replace a file. The mappings apply in the order given, so a file of the old layout that stands in the way, as a workspace's own `package.json` at the root, can be moved aside first. Map everything the binding's `files` name. Where a former layout brings in a whole other program, map only the files under `code`, what they import and what the build and the tests need, and name what was left out.

Where `spex verify` then refuses the guard because a copied file outside `code` holds one of its `sinks`, look at what matched: the search is by bytes, so a comment or a string matches too. A file that only tests, and that nothing the product or this binding runs imports, may be moved out of `files` with a `--map`, named in the report. Where the match is in product code, the commit is not replayed, and a real call there is another route to the guarded effect worth a line in the report.

## 2. Files the binding names are missing

- A test listed under `apart` that the tree lacks gets an empty placeholder from the script, which says so.
- A file under `code` that did not exist yet makes `spex verify` refuse the guard. Give `--absent <path>` for an empty placeholder.
- A placeholder must be inert: check that nothing in the past tree imports the path, looks for it or builds differently because it exists. Where something does, the commit is not replayed. Prefer it to dropping the entry from `binding.yaml`: a changed declaration makes the model check and the proofs run again.
- A present test helper the probes or their tests import comes with `--carry <path>`. Never carry a file under `code` or one the product loads.

## 3. The build does not run

The tree takes its own copy of today's installed dependencies, or a link to them where the file system cannot copy cheaply, and builds with today's tools. Where a past build writes into its `node_modules`, give a copy of your own with `--modules`.

- Where the past build configuration fails with today's compiler, lay an adapted configuration with `--with <folder>`, limited to how the same sources are compiled.
- Where the past tree's own build generates a file before compiling, export the tree once, run its own generator there, copy the result and lay it with `--with`.
- Where the past code imports packages today's install lacks, install that commit's dependencies in a folder outside the project, or copy today's `node_modules` there and add each missing package at the version and with the integrity that commit's lockfile gives. Give that folder with `--modules <folder>`. If they cannot be provided, the commit is not replayed.

To see why a build or the tests fail, read the reasons under the result and the output the script prints from its own rerun of the failing step, kept whole under `rerun/` in the replay's folder.

## 4. The calls differ

Write an adapter in a folder outside the project and give it with `--with <folder>`. It holds changed copies of the binding's module, probes, tests or the helper files they load, at their paths in the project. The script lays today's helpers over the tree: where the tree has its own version of one that its code needs, start from that version.

Try an adapter before a full replay: export the tree, build it and run the binding's test command there with `SPEX_RECORDS` set to a folder of its own.

An adapter may change:

- how the module, a probe or a test reaches the same event through the past code's own interface, wired as the past production caller wired it;
- where a probe hooks an outside event, when the past code makes another call at that point. Where the trees of a comparison need different hooks, report the window in which both fall;
- how an effect is read, when the past code wrote it another way, as long as the reading still reports only what the code did. Compare first how each tree reads and writes files, by synchronous calls, promises or file handles: a hook on one sees nothing of the others;
- the form of a fixture, such as a project's or a home's settings file or a package's folder, written as that day's code reads it, with the same content;
- which tests run: one whose route the tree lacks may be skipped and named. A permitted case only that test shows is then unseen, and the run is no control;
- which interface of each tree reaches the same declared events, where the two commits of a pair offer different ones.

An adapter never changes what a probe measures or the set-up a measured value comes from, such as the mode of a folder whose mode is an effect.

An adapter never changes a translation, a proof, a case, a declared event, value or effect, never makes a probe report what the model expects, and never changes which implementation the past tree runs. Avoid changing `guard.yaml` or `binding.yaml` at all: either makes the model check and the proofs run again. The script refuses such an adapter unless `--redeclare` is given.

Where no adapter can stage an event at its declared place on that tree, say so as a limit of the binding there. It is no result about the defect.

Stop adapting when the past code no longer has the events the defect's sequence needs, or every event of the model under a binding with a module, or when the adapter would have to stand in for product code. That commit is not replayed.

## 5. The defect restored on today's code

Where no past tree can be driven, reverse the fix on today's code and try it as the guard's one kept fault.

1. Look first at the guard's own kept faults. Compare each patch with the reverse of the fix. One that restores the same lines is the restoration: give it with `--fault` as below. Its description and the guard's check record are no evidence by themselves, since a fault can be caught by another violation.
2. Otherwise make the reverse of the fix a patch of today's paths, limited to the files under `code`.

   ```sh
   git diff --src-prefix=a/ --dst-prefix=b/ <fix> <fix>~1 -- <paths> > <folder>/<name>.patch
   node <skill>/scripts/replay.mjs --guard <guard> --at HEAD --fault <folder>/<name>.patch --output <folder>/restored
   ```

   A fix made before the sources moved gives a patch at the old paths: rewrite them to today's. Where one fix repaired several defects, restore each with only the hunks that repair it, one patch and one run for each.
3. Where the patch no longer applies, write by hand the smallest patch that restores the same wrong decision at the place today's code decides it, with a first line that says what it restores. Where today's code stops the wrong decision more than once, as by a check and again by the write, the patch removes each of these barriers and names them.

The script tries the fault afresh, whatever the check record holds. Read the trial's sequence as in Step 4: the fault counts only where its trial carries out this defect and the same run's code without the patch does not. `caught` in the report can come from another violation.

This shows that the guard catches the defect's return. It does not show the guard on the code that had the defect, and the report keeps the two apart.
