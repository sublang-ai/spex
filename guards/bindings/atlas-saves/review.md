<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the Atlas save guard observes

## skill-atlas-43

[Skill-atlas-42](../../../specs/packages/skill-atlas.md#skill-atlas-42) protects the stored document at a conditional save. Each `save` is such an attempt, so both translations apply the rule to every legal step. Two callers have read the same valid document and can each attempt one distinct edit, in either order. Both retain their original tag. The document and who has tried suffice between attempts because the critical sections do not overlap and no owner stays behind.

### The [account](account.md) and the [driver](binding.mjs)

- H1–H2, I1–I3, O1, O3–O13, O15–O17, T1–T3. [The page's server](../../../skills/skill-atlas/scripts/lib/server.mjs) and [the command](../../../skills/skill-atlas/scripts/atlas.mjs) pass the document and supplied version to the same [savePipelines](../../../skills/skill-atlas/scripts/lib/state.mjs). Those three files contain all matches for the declared sinks in the scripts. Two real reads supply the tags. With valid inputs fixed, editing, undo, request handling and output can affect what arrives and when but add no write inside this call. A stale tag stops the save before staging.
- H3–H4, O18–O22, O24–O25, O30, T4. The real save takes the lock and writes its temporary file. Immediately after that write, the driver either leaves the attempt alone, writes different bytes directly to the document or replaces the token in the lock. This is before the final version comparison and ownership check. The driver removes the other owner's lock after the attempt. No interruption runs if nothing was staged.
- O2, O14, O23. First publication, migration and explicit replacement of invalid content have different starting conditions. Explicit replacement of an unreadable file skips the caller's version comparison. The server still checks the file and lock before setting the file aside and again before publishing. No attempt here uses those paths. O26–O29, I4, T5. Output, pinning and other names could reach the document through aliases. The model keeps only the effect of another editor's write at the stated instant.

The driver records a write to or rename onto the destination by the save, even if a later write undoes it. The editor uses the original write function. The driver also reads the full file on return and compares bytes against four distinct, equal-length documents. Missing or other bytes have their own outcome. A refusal status alone cannot show preservation.

### Evidence and limits

Protection ends at the final checks for every writer, inside or outside the lock. The checks and the rename are separate (T4). For example, a writer can pause after both checks. After ten minutes another machine can take over the lock and save. When the first writer resumes, its rename can overwrite the second save. The [candidate study](../../../docs/guard-candidates/evaluation.md) observed the same gap with an editor that took no lock.

The guard interrupts a save **before** the final checks. It does not reproduce the timeout or the later overwrite. `ignore-tag` lets an earlier read overwrite the winner. `ignore-editor` skips the last version comparison and `ignore-takeover` skips the ownership check. The [Atlas suite](../../../scripts/skill-atlas.test.mjs) separately exercises the command, HTTP requests, concurrent saves and ended locks. Those tests contribute no records here.

- **Paths not exercised.** The guard does not check that a real client supplies its original version, that competing processes obtain or reclaim the lock correctly, or that a retry after a crash preserves the winner. It does not exercise missing or invalid documents, repeated saves by one writer, partial I/O, aliases or network filesystems. It assumes a stable folder, distinct tags and tokens, and successful file operations (R1–R5).
- **Limits of observation.** The hooks see synchronous writes and renames through the wrapped functions. A transient change made through another path or a descriptor and undone before return can escape observation. Restoring identical bytes restores the same version. The guard cannot see loss of durability after return.
