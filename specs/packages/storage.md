<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# storage: The Home and Its Spex Repositories

## Intent

The library owns the shared home selection, home file and account metadata, registry credentials and private file operations used by the package commands and guard tools.

## External Behavior

### storage-63

When a caller uses shared package, account or guard storage, Spex shall use a nonempty `SPEX_HOME` as its root, otherwise `~/.spex`, locating its files below that root:

| Path | Contents | Git |
| --- | --- | --- |
| `store/`, `cache/` | the cache of verified spec package bytes that installs copy from, and fetched archives and metadata [[environments-7](environments.md#environments-7)] | — |
| `tools/` | the pinned TLC jar, `tla2tools-1.7.4.jar`, that `spex verify` downloads once and keeps where its digest is the pinned one [[guards-9](guards.md#guards-9)] | — |
| `home.yaml` | this device, its working folders and the Spaces an earlier version signed in to [[storage-2](#storage-2)] | — |
| `local/credentials.yaml` | registry credentials and any an earlier version stored for a Space [[storage-19](#storage-19)] | — |
| `local/refresh-<digest>.lock` | the refresh lock of one credential slot [[storage-71](#storage-71)] | — |
| `local/registry-accounts.json` | public registry account metadata [[storage-51](#storage-51)] | — |

### storage-2

The home file shall encode `home.yaml` as exactly `{format, device, origin, instances, own, folders}`:

| Field | Content |
| --- | --- |
| `format` | 2 at creation, or 3 where an earlier version saved a Git address, kept as it is; `gitOrigin` is allowed only in format 3 |
| `device` | a canonical lowercase UUID minted once for this device |
| `origin` | the origin of the instance the home was created with [[git-host-1](git-host.md#git-host-1)], kept as it is thereafter |
| `instances` | empty at creation, else the array of `{origin, clientId, account, displayName?, signedOut?, gitOrigin?}` an earlier version recorded, one per Space it signed in to: its origin, the public client id `spex`, `{id, login, displayName}` of the account, the Space's display name, `signedOut` true where it was signed out, and `gitOrigin` the HTTP(S) Git address it reported, with any base path and no credentials, query or fragment |
| `own` | the name of the home’s personal records folder under `workspace/`, initialized from the local account |
| `folders` | an array of `{path, repository, aliases?}`: a normalized absolute working folder, the key of its spex repository, and optional former working directories recorded in its sessions |

- an instance is recorded by its URL's origin — the scheme, the host in lowercase, and the port where it is not the scheme's default — and a URL with a path beyond `/`, a query or a user, a scheme other than `https` or `http`, `http` on a host that is not loopback, or a host holding `_` or a character outside a key segment's is refused, as are two entries with one origin or one folder (the origin's host prefixed with `@`, followed by `_<port>` for an explicit port or HTTP, defaulting to 80 for HTTP);
- the library adds, changes and removes no instance, and a change to another field writes each one back as it was read ([DR-273](../decisions/273-accounts-are-registry-accounts.md));
- the home's **default instance** is the first entry of `instances`, or `origin` while `instances` is empty;
- each path and each repository key appears at most once; a key names a clone under `workspace/`, so the global records repository is paired like a project's;
- each change the library makes applies to the file as it reads at that instant, read, changed and written in one step under the file's lock [[storage-69](#storage-69)], so changes of several processes all land and a change an editor made since stands ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md));

### storage-19

The credential store shall encode `local/credentials.yaml` as exactly `{format: 1, hosts: {<slot>: {access, accessExpiresAt, refresh}}}`, created owner-only [[storage-57](#storage-57)]: keyed by `registry:<origin>` for an independent registry grant and by the instance's origin for a Space grant [[storage-2](#storage-2)], legacy origin-only entries remaining Space grants, the app token that instance issued to this device, its access secret with its expiry in Unix milliseconds, and its refresh secret, written at its sign-in and at every refresh and removed at its sign-out or on its refusal, each as a versioned write of that instance's pair ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md), [DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)):

- each write or removal compares and updates the slot in one step across writers [[storage-66](#storage-66)], reporting a mismatch to the writer, preserving the other slots [[storage-74](#storage-74)] and removing the file with the last pair;
- a writer holds the file's lock [[storage-69](#storage-69)] for that step alone, and one that cannot take it or no longer holds it fails without a change, telling the person another Spex process is changing the file;
- a malformed entry for that instance is refused by every read and write, except that a sign-out which could not read it removes it in one step, the other slots preserved [[storage-74](#storage-74)], unless a well-formed pair stands there by then, which stays;
- a file of another format, or with no hosts map, is refused and left as it is, no refusal, diagnostic or warning repeating the file's content and the format named only where it is a number;
- no credential enters a tracked file.

### storage-74

When Spex writes or removes a credential in one slot [[storage-19](#storage-19)], it shall preserve every other slot as it stands at that change, including its absence or its access secret, expiry and refresh secret, even if another writer changed it after the first writer's original read.

### storage-66

While a credential slot [[storage-19](#storage-19)] differs from the writer's original read in whether a pair is present or in its access secret, access expiry or refresh secret, when the writer tries to store or remove a pair, Spex shall leave the credential file untouched, whether the slot changed before the writer compared it or after ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)).

### storage-69

When a writer replaces a file under the version it read, changes the home file [[storage-2](#storage-2)] or changes a credential slot [[storage-19](#storage-19)], the shared file library shall make its comparison and its replacement or removal as one step under a lock on that file, `<file>.lock` beside it, recording host, process ID and creation time ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

| Lock found | Outcome |
| --- | --- |
| its process no longer runs on this machine, or it was made before this machine last started | taken over |
| its process runs on this machine | kept, however long it is held |
| another machine's, or one naming no process | taken over ten minutes after it was made |

- A writer waits for up to one second, then fails with the file unchanged and an error, code `file_busy` or for the credential file `credentials_busy`, that another Spex process is changing it.
- A writer checks that it still holds the lock immediately before replacing or removing the file, and otherwise fails in the same way.
- A versioned write whose folder is missing fails as a changed file does and makes no folder.
- The writer's own lock is gone after a success, a conflict or a failure.
- A write under no version takes no lock.

### storage-73

While something other than a file stands at a file's lock [[storage-69](#storage-69)], a folder stands at the file or, for a removal or a write under its version, an entry that is neither a file, a folder nor a link, or a link to such an entry, does, when a writer takes that lock or replaces or removes that file, the shared file library shall fail leaving both as they are, with an error of code `wrong_entry` that holds the path, what stands there and that a file belongs there, its message advising to move it aside.

### storage-71

When callers in any number of processes ask for the refresh lock of a credential slot [[storage-19](#storage-19)], the credential store shall grant it to one caller at a time until that caller's step ends ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

- the lock file is `local/refresh-<digest>.lock`, where `<digest>` is the lowercase hexadecimal SHA-256 of the slot's key, and records the holder's process ID, its hostname and when it took the lock, never a credential;
- each slot has its own lock, separate from the credential file's, so other slots' refreshes and every credential write proceed while it is held;
- a lock whose holder no longer runs on this machine or has held it for 60 seconds is taken over;
- a caller that cannot take the lock within 45 seconds fails without running its step, telling the person another Spex process is changing the credential file.

### storage-57

The shared file library shall create `local/`, each file an item names owner-only and, on Windows, the home's root owner-only, and admit an existing entry whatever its permissions, checking them only where an item names the private-storage check ([DR-223](../decisions/223-windows-storage-checks-what-macos-checks.md)):

| | POSIX | Windows |
| --- | --- | --- |
| Created owner-only | `local/` `0700`, such a file `0600` | the home's root, `local/` and such a file under a protected descriptor granting the current user, LocalSystem and built-in Administrators, whatever the folder holding it grants |
| The private-storage check admits | the current user's entry with no group or other permission bit | an entry one of those principals owns whose descriptor grants no other principal a right to change the entry, its contents, its descriptor or its owner, read, execute and synchronize grants admitted |

- The store promises no other entry owner-only: a new one takes what its folder gives it — on POSIX the process's umask, on Windows the folder's inheritable descriptor — so beneath a folder another tool widened it is as wide.
- The check refuses an entry whose owner and descriptor cannot be read whole.
- An environment's `spex.yaml`, `spex.lock` and `.spex/`, the global records repository's among them, are written as ordinary files of their folder [[environments-49](environments.md#environments-49)].

### storage-51

The shared registry account metadata store shall keep only each registry's canonical origin, display name and public account identity in owner-only `local/registry-accounts.json`, with registry credentials exclusively in their own slots [[storage-19](#storage-19)], never creating or modifying an instance in `home.yaml` [[storage-2](#storage-2)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md)).

## Verification

### storage-65

When an integration suite signs in at a registry through the published package, in a scratch home where an earlier version signed in to a Space at the same origin, and changes the registry credential, it shall verify the shared files from disk:

- the selected home holds the account and package paths under the specified root [[storage-63](#storage-63)], the home file keeps its bytes, and in format 2 and in format 3 a change to another field preserves the creation origin and every instance [[storage-2](#storage-2)], and the public registry metadata holds no secret [[storage-51](#storage-51)];
- the registry credential is stored under its own slot, the Space's stays as it was and an unknown credential format stays byte-identical [[storage-19](#storage-19)], and a replaced pair survives a stale write [[storage-66](#storage-66)];
- the credential file is readable only by the admitted principals on the platform [[storage-57](#storage-57)].

### storage-67

When `spex verify` checks credential writes and removals, it shall find that only a writer whose original read still matches can change the file [[storage-66](#storage-66)] in these cases:

- permitted — first sign-in: a sign-in reads an empty slot and stores a pair while the slot is still empty.
- permitted — current refresh: a refresh reads a pair and replaces it while all three fields still match.
- permitted — current sign-out: a sign-out reads a pair and removes it while all three fields still match.
- permitted — late refresh: a refresh reads a pair, a sign-out removes it and the refresh leaves the file untouched.
- permitted — same pair again: a request reads a pair, a sign-out removes it and a sign-in restores the identical pair before the registry refuses the request, so the refusal removes it.
- permitted — a rival is kept out: a refresh reads a pair, and a sign-in tries to store another pair while the refresh, having compared the slot, is about to change the file and has held the file's lock for an hour; the sign-in changes nothing and the refresh replaces the pair.
- permitted — a rival is kept out once the slot is compared: a refresh reads a pair, and a sign-in tries to store another pair just after the refresh has read the slot to compare it; the sign-in changes nothing and the refresh replaces the pair.
- forbidden — a rival's pair is overwritten: the steps of a rival is kept out, with the sign-in storing its pair and the refresh then writing to the file.
- forbidden — a rival's pair is removed: the steps of a rival is kept out by a sign-out, with the sign-in storing its pair and the sign-out then removing it.
- forbidden — a pair stored after the comparison is overwritten: the steps of a rival is kept out once the slot is compared, with the sign-in storing its pair and the refresh then writing to the file.
- forbidden — sign-in overwrites a new pair: a sign-in reads an empty slot, another sign-in fills it and the first sign-in overwrites that pair.
- forbidden — refresh undoes sign-out: a refresh reads a pair, a sign-out removes it and the refresh stores a pair.
- forbidden — access secret changed: a refresh reads a pair, another writer changes only the access secret and the refresh writes to the file, even briefly.
- forbidden — expiry changed: a sign-out reads a pair, a new sign-in changes only the access expiry and the sign-out removes the pair.
- forbidden — refresh secret changed: a request reads a pair, a new sign-in changes only the refresh secret and the registry's refusal of the earlier request removes the new pair.

### storage-75

When `spex verify` checks credential changes, it shall find that each change preserves the other slots [[storage-74](#storage-74)], reading the rule by these cases:

- permitted — two purposes at one origin: a registry refresh leaves the Space pair at the same origin and a second registry's pair unchanged;
- forbidden — a Space grant disappears: the same refresh drops the Space pair;
- permitted — another refresh stands: after the first registry's read, the second registry refreshes its pair. The first registry signs out and the second registry's new pair stands;
- forbidden — a refresh is rolled back: the same sign-out restores the second registry's old pair;
- permitted — another sign-out stands: after the first registry's read, the second registry signs out. The first registry refreshes its pair and the second slot stays empty;
- forbidden — a grant returns: the same refresh restores the second registry's removed pair;
- permitted — a malformed sign-out: clearing an unreadable first registry entry at sign-out leaves a second registry's pair untouched;
- forbidden — cleanup loses another login: the same cleanup removes the second pair.

### storage-68

When an integration suite changes one credential of a scratch home from this process and from another, it shall verify the credential file's lock:

- a second process's removal attempted while a refresh publishes fails without a change, and that removal of the replaced pair, tried again, changes nothing [[storage-19](#storage-19)] [[storage-66](#storage-66)];
- a lock left by a process of this machine that no longer runs, or made before this machine last started, is taken over and the write takes effect [[storage-19](#storage-19)] [[storage-69](#storage-69)];
- a lock a running process has held for longer than ten seconds is kept, and the write fails with the file unchanged [[storage-69](#storage-69)];
- a store or removal whose lock another writer took after the read leaves the file and that lock unchanged [[storage-69](#storage-69)];
- a lock a running process has just taken ends the write with the message that another Spex process is changing the file, the file unchanged and the lock kept [[storage-19](#storage-19)].

### storage-70

When an integration suite runs several processes changing one file, and leaves locks beside it, it shall verify the shared file lock:

- versioned writes, each read again after a conflict, all stand in the file, those that begin at one ended holder's lock included [[storage-69](#storage-69)];
- a second process's versioned write attempted while the first replaces the file fails as busy [[storage-69](#storage-69)];
- home file changes made at once by several processes keep every instance [[storage-2](#storage-2)];
- each lock the table names is taken over or kept as it says, a kept one leaving the file unchanged and the error naming it [[storage-69](#storage-69)];
- a removal refuses a file that changed or is locked, a writer that lost its lock changes nothing, and a write under no version succeeds beside a lock [[storage-69](#storage-69)];
- no lock remains after a success, a conflict or a failure, and no missing folder is made [[storage-69](#storage-69)];
- a folder, a pipe or a link to a pipe at the file, and a folder or a link at its lock, fails each write and removal that meets it, named and kept [[storage-73](#storage-73)].

### storage-72

When an integration suite asks for refresh locks in one scratch home from this process and from another, it shall verify their coordination [[storage-71](#storage-71)]:

- a second caller for a slot runs its step only after the first caller's step ends, while another slot's refresh lock and a write to the first slot proceed [[storage-71](#storage-71)];
- the lock file stands at its slot's path and records its holder without a credential [[storage-71](#storage-71)];
- a lock left by a process of this machine that no longer runs, or held for longer than 60 seconds, is taken over [[storage-71](#storage-71)];
- a lock a running process has just taken ends another caller's wait after 45 seconds with the message that another Spex process is changing the file, its step not run and the lock kept [[storage-71](#storage-71)].
