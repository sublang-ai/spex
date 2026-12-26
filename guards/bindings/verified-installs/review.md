<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# What the verified-installs binding observes

The [binding declaration](binding.yaml) names two events over two followed files, the release's playbook file `playbooks/ship/ship.md` and skill file `skills/greet/SKILL.md`. The [driver](binding.mjs) runs each sequence with a fresh home under the OS temp folder and the library's [stand-in registry](../../../src/testing/standin-registry.ts) on `127.0.0.1`, holding the release publicly. Each install runs in a clone of its own under that folder. It has no probe.

| Event | Who acts | What the driver observes or prepares |
| --- | --- | --- |
| `install(altered)` | The reader clones the project, which holds `spex.yaml` and `spex.lock`, and runs [`spex install`](../../../src/commands/install.ts) there. The driver calls the command line's own `install` command, built in the copy, from the clone, as a shell there does. Whether a download arrives altered is the network's doing, a proxy or a mirror between the device and the registry, not the code's. | Before the command, it makes a fresh clone folder holding `spex.yaml`, naming the stand-in as `registry` and requesting `team/kit` 1.0.0, and `spex.lock`, with the lock entry the library's own resolution writes for the release, its `requests` the digest of that `spex.yaml`, so the lock is current; and it empties the home's `cache/`. While the command runs, every response to a download that carries a file of `altered`, the release archive, which carries both, and that file's own raw download, arrives with a line appended to the bytes the stand-in sent; the version resource, the manifest's raw download and the other file's raw download arrive as sent. After the command, it reads `failed` from whether the command refused, `named` from which followed file's path the refusal's message holds, `installed` and `other` from the bytes at each file's installed path in the clone, and `kept` from the bytes at `store/<sha256>` in the home for each file's digest, each digest computed by the driver with `node:crypto`. A refusal is the command failing as it says; any other error, or a message holding both paths, fails the binding. |
| `alter(at)` | Any process on the device that can write the home's store: the reader, another tool or malware. The store marks its files read-only against an edit by mistake, which stops none of them. | It writes the file's text with a line appended at `store/<sha256>` for that file's digest, lifting the read-only mark first where a file stands there and setting it again after. It reports no effect. |

The requests and lock use format 2. The release is made once for the driver's process: a whole format 3 release folder listing `skills/greet` and `playbooks/ship` in `main`, packed by `preparePublication()`, and the lock entry the library's `resolve()` writes for it at a stand-in of its own, closed before any sequence starts. The driver checks that the lock lists `meta.yaml`, the playbook's file and the skill's file in that order, each followed file at the digest of the bytes the release holds.

## environments-73

The rule is about the bytes an install leaves installed and stored, so the driver reads them where they are once the command has ended: each followed file at its installed path in the clone, and at its digest in the store, never from what the command says it did.
Every install runs in a fresh clone, so the clone's installed tree is what that install alone left, and every installed file is copied out of the store; the install's shortcut that leaves a current tree as it stands, without copying, is never taken.
The home's `cache/` is emptied before each install, as the package manager allows at any time, so the install asks the registry for whatever the store lacks and a cached archive serves no install.

The driver replaces the global `fetch`, through which the registry client sends every request, before any client is made: a request to an origin other than the sequence's stand-in is refused as a network failure and fails the event, so no run reaches a real service.
An altered archive misses the checksum the lock records and is set aside; the install then takes each file the store lacks by its raw download, in the lock's order, so an altered file reaches the store's check of fetched bytes, `ContentStore.put()`, by way of `putVerified()`, and the files before it in that order are stored.
`alter` reaches the check on the copy out of the store, `ContentStore.copy()`, at the next install, whatever the store held before; the copy goes in the lock's order and stops at the first stored file that no longer matches, so a second such file is neither copied nor removed by that install.

The model takes from the stand-in that it serves the release as it holds it; from the network that it delivers each download carrying a followed file altered or not, as `altered` says, and every other answer as sent; and from the device that `alter` leaves other bytes at the stored file.
The model's `installed` holds every value of the file set after a successful install: the declared values are the release's two followed files, and the driver follows those alone.

Not driven, and so not observed:

- a release archive at the checksum the lock records whose member differs from the file's digest: the lock pins the archive's bytes, so an archive changed on the way fails its checksum and never reaches the store, and such an archive needs a lock resolved from a release whose archive and file list disagree, which this one project's lock is not; the store's check of an archive's members is the same `putVerified()`, and the library's environment contract test drives that path;
- bytes changed in the store while an install runs, between storing a file and copying it out: the copy's check is the same, and an alteration between installs reaches it;
- the manifest's bytes altered: the manifest arrives as sent, so every failure is a followed file's;
- a cached archive in `cache/` altered: the cache is emptied before every install, and a cached archive's checksum is checked as it is read;
- a former copy under `store/x/`, the built-in package served from the device's seed, Git and path sources, each verified by the same `putVerified()` or `ContentStore.put()`;
- a host's engine preparation of the staged tree: the command line has no engine, and the rule leaves that preparation to the host;
- the placement of the installed skill and playbook in the clone's agent folders, which copies the installed files.

### What the [account](account.md) adds

This revision changes nothing the guard checks. It compares the guard with [environments-72](../../../specs/packages/environments.md#environments-72). The guard has work outstanding.

#### Outstanding

- “Never stores” applies when bytes first stand under the digest. A bad write erased by the copy check can look exactly like rejection before storage. The guard cannot compare the bytes hashed, written to a temporary and renamed into place.
- Another install, a writer or collection can change a shared entry after the missing list, before the copy read or after it. The guard cannot tell whose write it was, whether the copy met bad bytes or which entry removal took.
- Two missing paths can share one digest. A good first response can fill it before a bad second response arrives. Rejection of that second response, naming its path and installing nothing are unchecked.
- The manifest, support files, translations, other packages and other lock orders are missing. A later fetch can stop an earlier package's copy. Storage, installation, the first failure named and removal of just the damage encountered go unchecked there.
- Cached answers, archive checksum failure versus a bad member, former copies, partial seeds, provider changes, built-in omission and Git can change which bytes arrive and which earlier writes survive. The guard misses rejection, naming, removal and recovery on those routes.
- Input edits, competing swaps, reuse and repair can change which lock governs, whether copying starts and whether an old tree survives. A refusal at placement can follow a successful swap. The guard cannot tell which files were newly installed on those paths.
- It cannot follow bytes from staging through callbacks or an extra cross-device copy to the installed tree, or distinguish a failed read or write from a known mismatch followed by failed removal. The final digest, removal and file-specific refusal are unchecked there.

**Questions for the person** (as read, no run has shown it)

- If removal throws before the digest error, the damaged entry can remain and the command can report only a storage problem. What must be removed and reported then? If another writer repaired the path after the read, must removal take that replacement or only the damaged entry?
- A changed temporary or staged file can reach its destination without another digest comparison. Which changes by outside writers or non-engine callbacks must the installer withstand? Which lock governs if a caller changes its inputs or supplies a lock and disk version that do not correspond? The rule expressly excepts host preparation for its engine.
- Does “fetch it again” require a new request, or can a verified former copy, cache or another install supply it?
- When several files differ, must the refusal name the first failure encountered? May it name more than one?

#### Gaps in the evidence

- The driver appends bytes. It never substitutes equal-length bytes with file times preserved. It records neither the requests (including the retry) nor whether archive or raw bytes served. `kept` cannot tell a good entry from absence after partial failure.
- The stand-in shows no deployed registry, proxy or mirror choices. The driver catches a command refusal without observing process exit. Two names fail the binding before judgment. This note has no evidence of removal on both Windows and other hosts.
- No case follows a failed skill fetch with a retry that tests retention of the playbook, combines a bad fetch with stored damage, alters both downloads or plants damage before the first install. The model allows all four.
- With several differences, the model predicts the first failure but the rule translations can accept another name, even one never reached. The second install at [guard.yaml](../../environments-73/guard.yaml#L108) omits `other: []` though the rule checks it. All three translations disclose one drafter.

#### Where the entries go

“In the model” below names what the guard holds today. “Outstanding” names what still belongs in the model. Only the two unconfirmed guarantees below are open. Source names use the account's directories. For O3, O4 and O38, read the ranges ending at 505 in the account through the last line of `requests.ts`, 503 here.

**In the model**

- H1, H2, I1, I2, O1, O9, R5 share one starting point for `install`, a current registry lock, a fresh target and the sequence's home. The two paths have distinct digests and a fixed order. The driver supplies these constants.
- H3, O15–O17, I4, R4 give `altered` for the one provider. An altered archive falls back to raw files. The same choice of altered files controls both answers. Only the resulting good or bad fetch enters the model.
- H4, I3, O11, O13, O19, R1 keep absence, matching bytes or other bytes per followed file. Presence skips fetching even for damaged bytes. A failed fetch leaves earlier successful insertions in place. `alter` can write at either digest between calls, even on a miss.
- H5, I7, O20, O21, O26, O35, R2 keep the result of copying in order. After acquisition the first bad copy fails and loses its entry, leaving later damage for another call. `failed`, `named`, `installed`, `other` and `kept` describe the command's end in the fresh clone and home.

**Outstanding where paths meet**

- H1, H2, I1, I2, O1–O4, O6, O7, O9, R5 meet at the library install. Install can take a current lock directly. Update resolves again, add and remove first change the proposed requests, and a host supplies the lock and version separately. Keep the root, home, live checks, source, prior Git and cache work, saved versions and actual selection. Serialization sorts files but parsing retains their order. Search details drop out once those results are fixed (`settle.ts:390–410,495–551`, `lock.ts:69–75,145–159`, `install.ts:194–207,610–622`).
- O8, O36–O38, T2, T4 share O7's input changes. Initialization can publish requests alone or also a lock. Edits can replace requests, and restoration can rewrite or unlink either input without undoing store or tree changes. Keep absence, conflicts and what was read before each write. Direct unversioned lock saves bypass the writer (`settle.ts:414–437`, `lock.ts:173–177`, `files.ts:353–359,420–426`).
- H5, I7, O9, O10, O12, O29 share the reuse decision. Record text, standing files and the verified installed manifest can avoid copying without rehashing other files. Reduced reuse comes **after** acquisition and omission, so store writes survive. Repair can leave an old tree on failure (`install-record.ts:139–163`, `requirements.ts:16–28`, `install.ts:651–690`, [DR-251](../../../specs/decisions/251-installs-copy-from-the-store.md#consequences)).
- H4, I2, I3, O11, O13, O34 share the current and former lookup. Current presence wins unread. A bad former copy counts as missing. A good one goes through O19 and can still serve after current damage is removed. Collection uses its own selection, retains unexpected adoption failures and can remove former, current and aged temporary files (`store.ts:98–112,147–195`).
- H3, I4, O15, O31, R4 share version answers. Listing and command completion can update the per-origin cache. A matching checksum can admit an inventory that stops even a fully stored install. Archives share a checksum location across origins. Keep provider order, eligibility and actual replies. A returned format mismatch can advance, a client format error stops (`install.ts:224–303,332–364,478–489`, `registry.ts:175–180,373–375`).
- I5, O14, O32, O33, T7 share local material with resolution and registry calls. Shipped data can override a validated record, then a file read prefers current bytes. Direct seeding rereads missing files before saving the record. Seed or provider failure can leave a prefix, changing the next provider's missing list and archive threshold. Exhaustion can omit the built-in (`builtins.ts:64–80,126–170,379–405`, `install.ts:342–369,393–405,490–494`).
- O16, O17, O18, I6 meet O13, O14 and O32 at O19 only for the digest check. A bad cached archive is discarded, a bad download checksum permits raw fallback and a matching archive with a wrong inventory fails before member insertion. Git checks the commit, export and whole capture before inserting the original missing list. Raw responses go straight to insertion in turn, even for a repeated digest. Keep each stopping path and earlier writes (`install.ts:289–321,370–385,492–515`, `git-source.ts:151–178`).
- O19, O20, O35, T3, T7, T8, R1, R2 share paths without the target writer. Keep the call and home, supplied array at hash and write, both presence checks, temporary and rename, intervening cache and store changes, and each I/O result. Copy writes its local buffer but removes by pathname. Removal errors can escape before the path-specific error (`store.ts:72–90,126–136`, `files.ts:450–453,514–530`, `install.ts:705–709,723–728`, `settle.ts:347–385,414–416`).
- O21, O22, O24, R5 share requirements and preparation with reuse. A preparation error can abort staging where in-place preparation logs it. All packages are acquired before staging. Keep package and file order, staged validation, requirements, confinement, host failure and callback timing. Staged validation checks release structure without comparing every digest again. The engine's own transformations are excepted (`install.ts:466–472,531–548,628–648,671–718`).
- H6, O25–O27, T1, T4–T6, R3 distinguish the separate swap and placement intervals under the target writer. Keep busy and ownership outcomes, independent input writers, the initial inode, competing stages, changes in place, the two moves, extra copy, restoration and actual commit. A later call can lose the swap or reuse the winner. Placement checks versions and standing names first. Both writer calls check before creating an absent parent and check under the writer even when the parent already stands (`install-record.ts:50–74`, `install.ts:639–642,717–776`, `settle.ts:555–573`, `exports.ts:1295–1305`, `files.ts:278–305`).

For R3, this copy has `@openclaw/fs-safe` 0.26.13. Its `dist/file-lock-sync.js:353–355` acquires the lock for the callback. Neither call wraps acquisition of package bytes or copying out of the store.

**Left out**

- O5 converts only empty selections. Its writes count with O7 and T2 (`reformat.ts:20–28,33–60`).
- O23 prepares an existing tree without copying from the store. Later changes seen by reuse count with O10 and T6 (`install.ts:801–822`).
- O28, O30, O39–O41 and independent O29 reads return inspection, location or attribution results. They reserve no entry and fix no later install choice. O27 keeps the current-state check, O31 the notice writes and O10 the manifest read (`current.ts:55–95`, `list.ts:88–118,136`, `exports.ts:1456–1495`, `export.ts:274–283`, `store.ts:63–69`).
- Live paths have no locked files to copy (`lock.ts:157`, `install.ts:622`). Agent-folder copies and discovery names are outside the installed tree. Placement can still change the command result.

**Open**

- R2 supplies no durability guarantee after interruption. Which stored or installed bytes survive, including whether a removed file stays gone, is unchecked.
- R5 supplies no evidence of which hosts isolate staging and caller-owned inputs. The guard cannot establish which locked bytes reach publication in those hosts. The changes themselves remain outstanding.

#### What the cases and faults show

The [driver](binding.mjs#L114-L137) packs the release, resolves the lock and checks order and digests. Its [final reads](binding.mjs#L211-L224) cannot show a temporary breach. Compare [the model's first failure and the rule's choice of name](../../environments-73/translations/a.tla#L59-L98) with the [retry step](../../environments-73/guard.yaml#L78-L88). The latter asks only for both files installed.

The [historical defect](../../../docs/guard-candidates/defects.md#L30) is the altered stored file installed without checking it again. Both file kinds have refusal cases. The forbidden installation uses the skill. `unchecked-copy` restores that omission, `altered-kept` leaves the damage, `quiet-refetch` retries silently and `crlf-stored` rewrites stored bytes after copying. `unverified-store` drops **both** checks, so it cannot isolate a bad insertion later removed. The [historical control](../../../docs/guard-candidates/reference.md#L31) also replaced links with copies. The guard observes neither link identity nor edits through an installed path. The [writer intervening within one call](../../../docs/guard-candidates/evaluation.md#L49) and an overtaken install remain outstanding where they change which bytes land.

No probe brings the ordinary tests into this guard. The environment contract tests describe [independent copies, archive disagreement and collection](../../../src/lib/environment/environment-contract.integration.test.ts#L840-L945), [removal and the retry request](../../../src/lib/environment/environment-contract.integration.test.ts#L1020-L1028), [cache reuse and fallback](../../../src/lib/environment/environment-contract.integration.test.ts#L1326-L1344) and [competing installs and placement](../../../src/lib/environment/environment-contract.integration.test.ts#L1626-L1676). Other tests cover [seed repair, support bytes and omission](../../../src/lib/environment/seed.integration.test.ts#L120-L175), [process exit and retry](../../../src/package-registry.integration.test.ts#L470-L490) and [offline reuse](../../../src/package-registry.integration.test.ts#L526-L557). These are readings of the tests only.

## The code the rule depends on

The declaration's `code` names four files; the rest of `src` is copied and built, but is not that code.

| File | Why the rule depends on it |
| --- | --- |
| [`commands/install.ts`](../../../src/commands/install.ts) | `spex install` settles the environment and prints what it installed, or refuses. |
| [`settle.ts`](../../../src/commands/settle.ts) | `settle()` hands the library's `install()` the home's store and cache, and `refusalOf()` phrases an install's failure, keeping the message that names the file. |
| [`lib/environment/install.ts`](../../../src/lib/environment/install.ts) | `install()` fetches only the files the store lacks, stores each through `putVerified()`, copies each locked file out of the store into the staged tree, validates the staged release and its locked public paths, and swaps it in only where every copy succeeded; a copy that fails its check fails the install naming the file. The kept fault `quiet-refetch` patches it. |
| [`store.ts`](../../../src/lib/environment/store.ts) | `ContentStore.put()` verifies bytes against their digest before it writes them, and `ContentStore.copy()` verifies the stored bytes as it reads them, removing a stored file that no longer matches. The kept faults `unverified-store`, `unchecked-copy`, `altered-kept` and `crlf-stored` patch it. |

Everything else the install reaches is input the model takes as given: `sha256Hex()` in [`format.ts`](../../../src/lib/environment/format.ts), a SHA-256 from `node:crypto`; `removeTree()` in [`files.ts`](../../../src/lib/files.ts), which removes the stored file; the registry client in [`registry.ts`](../../../src/lib/environment/registry.ts), which hands on the bytes each answer carries; and the archive's reading in [`tar.ts`](../../../src/lib/environment/tar.ts).
A change there does not count as a change to the guard's code, but every run still tests the code against the model, so a change that lets other bytes be installed or stored is still found.

## Sinks

`sinks` names `store.copy(`, the one call by which [`install.ts`](../../../src/lib/environment/install.ts) copies a stored file into the installed tree.
No file of `src` outside the code above holds it, so nothing is held apart.
[`builtins.ts`](../../../src/lib/environment/builtins.ts) calls `store.put(` outside the code above to seed the built-in package; `ContentStore.put()` checks those bytes against their digest in `store.ts`, so `store.put(` is no sink here.
