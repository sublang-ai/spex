<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Environment inputs

Each root has optional format 2 requests and a separate optional lock. Requests hold language, registry (default https://spex.sublang.ai), and direct requirements by organization/package, from a registry, folder or Git. An older Space setting is accepted and dropped from the parsed choices. The original text still contributes to the requests digest. Each input has a version equal to the SHA-256 of its bytes or null for absence. A working folder, global records root or no local root determines where live folders are read.

### H2 Locked selections

One format 2 lock holds the requests digest and one selection per organization/package, direct or indirect. A selection has sorted distinct parent names, ordered public paths and an inventory of paths, SHA-256 values and executable flags. A registry selection holds its own canonical origin, exact version and archive SHA-256. A Git selection names a repository and commit with optional subfolder. A live folder has a path, version and dependencies and an empty inventory. The in-memory selection and the expected on-disk version are separate inputs.

### H3 Install clients and attempts

Each call has a default registry client, optionally a mapping from a locked registry selection to an ordered list of clients, an optional seed, a Git provider and optional credential supplier. A client advertises an address and supplies operations for metadata and bytes. The CLI keeps one remote and one combined local/remote client per canonical origin per environment object. Each package attempt holds an initial missing list, a remaining subset, accumulated explanations and the first eligible refusal. The run keeps omitted package names separately.

### H4 Home and accounts

A home can hold instance addresses and accounts, and separately a format 1 collection of grants. A registry grant has a purpose-prefixed canonical origin key, access secret, finite expiry time and refresh secret. Bare-origin entries coexist. The CLI also retains account clients by canonical origin and display names with origin and read time. No list of signed-in accounts is included in the CLI install order.

### H5 Version answers

A registry index lists versions with format, eligibility, checksum and dependencies. A release answer identifies organization, package and version, format, dependencies, checksum, yank and suppression status and optional reasons. An unsuppressed answer includes file sizes, paths, digests, executable flags and distribution path and digest. The home caches one version answer per registry, name and version. Resolution also retains answers and indexes in memory by package for notices.

### H6 Archives and individual bytes

The archive cache is shared across origins by package, version and archive digest. A home's store holds individual bytes by lowercase SHA-256 alone, including a separate former location for executable copies. Package, path, origin, mode and account do not enter this key. Temporary writes have random identifiers.

### H7 Built-in releases

The seed serves sublang/playbooks. Each local record holds format 1, name, version, manifest, inventory, archive checksum and size. A host can also supply a shipped folder and version. The CLI supplies the home store and cache alone.

### H8 Installed state

Each root has a package tree with a format 3 record of non-folder selections by name, source, ordered public paths and path-sorted inventory. The run remembers the tree's initial inode or absence. Staging and discarded trees have per-run identifiers. Placements and their records are separate from the tree. The host can supply engine preparation and a callback before replacement.

## Operations

### O1 Install from the command line

Install and its short alias accept no arguments. Locate the root and home, read the home, require readable requests, then read requests again and read the lock. Invalid inputs including a noncanonical locked origin stop here. Construct the selected registry client without sending a package request. Compare request text and available folder declarations with the lock. Missing lock or stale inputs lead to O5. A current lock goes directly to O6 with its read version, request text, local seed and O10 mapping. A missing second read with neither input ends without work. A stale report ends without placement. On success run O22 and O23 and print package states, omissions and warnings. On failure use O20–O21 where applicable.

### O2 Update all packages

Update rejects a package argument. First try O31. Read requests and the lock, retaining the byte version even for a malformed or legacy lock that can be replaced. Unknown incompatible formats and missing requests stop the command. Force O5 even with a current lock, then follow O6 and O22–O23. An earlier conversion remains if later work fails.

### O3 Add or change a direct request

Read the current requests and proposed name and source. Read the lock strictly before validating a folder locally or consulting a registry. For a registry addition read the selected registry's index even for an explicit valid requirement. For a bare addition choose a compatible release requirement or report failure. Form the edited requests in memory, read the lock strictly again, then force O5 and install and place the result as in O1. A failed bare addition can try alternative pins by resolving at the selected registry for advice. Those trials publish no lock.

### O4 Remove a direct request

Remove and its alias reject versions, invalid names and absent requests. Read the lock. For an indirect package traverse parents in a current lock to report direct dependents and stop. Otherwise delete the direct request in memory and run O5, O6 and O22–O23 for the remaining set, including any retained dependencies.

### O5 Resolve and publish inputs

1. For proposed or stale requests, load fixed sources and ask the selected client for indexes as requirements are explored. Resolve dependencies and read chosen registry versions and manifest bytes. O13 applies to the combined client. Conflicts, service failures and invalid releases can stop before publication. Conflict advice can make additional selection or version reads.
2. For each selected registry package keep the previous canonicalizable registry if name, registry source kind, version and checksum match. Otherwise use the resolving client's canonical origin. Build a new lock with the new requests digest. The registry used to resolve and the one next used to install can differ.
3. Recheck both input versions even on resolution failure. For a changed edit check again, save requests against their prior version, then update the expected digest. For changed lock text check both again and save the lock against its prior version. Identical text skips that write. Pass the resulting in-memory lock and expected version to O6. A conflict stops the sequence. O21 describes partial writes. Library resolution alone returns a result without these CLI saves.

### O6 Begin a library install

Accept H1–H3 and H8 from the host. Invoke lock parsing if format differs from 2. A supplied format 2 object skips this initial parse. Find missing live folders. Use supplied requests text including explicit absence, or read it at the root. Parse, check applicable folder restrictions and compare the requests digest and available folder identity, version, dependencies and public paths. Missing live manifests alone are skipped. Staleness returns unchanged with reasons. Check portable paths, arrange engine exclusions if requested, check confined sources and the local installation directory, then sample the tree identity. Building the installation record checks each non-folder source and rejects invalid or noncanonical registry origins before O7 or any download. Errors stop before downloads. O7 can finish here. Otherwise visit non-folder packages sequentially in sorted name order through O8. A failure stops later packages. After omissions try O7 again on the reduced set, otherwise run O19.

### O7 Reuse installed packages

Read the installation record with statSync and readFileSync, which can follow a link to the record. Compare the complete serialized record, then examine each required directory and regular file without accepting links in those paths. Hash the installed manifests against the lock and parse matching bytes. Other installed files receive presence and type checks here. Missing evidence or a manifest that fails its digest check or cannot be parsed causes rebuilding. A match leads to a requirements and parent check against the original lock and requests. Disagreement stops. Link applicable path playbooks and prepare installed artifacts in place if requested, logging individual preparation failures. Return unchanged with any omissions. The first successful reuse precedes all store and registry work. The reduced-tree attempt follows the downloads.

### O8 Find missing bytes

For each locked file test store existence. If absent, try reading and storing a former copy through O18. Adoption errors count as missing. With nothing missing, for an ordinary registry package read only the recorded registry's matching cached answer. Compare unsuppressed inventory by paths, digests and modes. Disagreement stops, absence of usable metadata permits staging. Git and built-in selections skip this metadata read. With missing bytes send Git to O9, the built-in first to O12 if supplied, and other registry work to O10 or O11 then O14.

### O9 Fill from Git

Ask the optional repository credential supplier, fetch the locked commit, compare the returned commit and confine the subfolder to the checkout. Capture and compare the release inventory, then store missing bytes individually through O18. Errors stop with earlier writes retained. Later registry packages can find those same digests in O8.

### O10 Build an explicit order

When a mapping is present call it with the registry selection and use its returned list as supplied, including an empty list. The CLI uses the ordering helper with the selected origin, recorded address and an empty sign-in list. The helper adds the canonical recorded origin first or an unasked entry for an invalid address, then canonicalizes and appends supplied trusted origins in order, skipping repeated canonical origins. Invalid trusted input throws. The instance, sign-in list and independence flag do not affect the result. The CLI supplies no trusted additions. It wraps each remote with O13. An unasked substitute rejects package reads locally. The installer itself neither sorts nor filters a host's returned clients.

### O11 Use only the default client

With no mapping, canonicalize the recorded registry and default client's advertised address. Equal origins yield that one client. A difference or parsing exception yields an empty list. No new client is constructed from the locked address here.

### O12 Try the seed directly

For missing built-in bytes ask the seed for the locked version. Require unsuppressed format 3, exact identity and version, equal inventory length and distinct paths matching every digest and mode. Ignore archive checksum. Recheck store existence per file and fetch and store absent bytes in order. Success ends this package. A mismatch or registry exception on a seed read leads to the ordinary client order with earlier writes retained. Other exceptions and failed byte verification stop the install.

### O13 Choose local or remote for one combined call

Advertise the remote address. For a built-in index return a nonempty local index, otherwise ask the remote. For each built-in version, archive or individual file call independently read the local index. If the version occurs, call the local source, otherwise call the remote. An index exception counts as absence here. A failure of the chosen read goes back to its caller. Other package names go directly to the remote. The local source rechecks stored releases and optionally overlays a shipped release, reads bytes from the store or matching shipped folder and can repack an archive locally.

### O14 Attempt clients in order

Before each candidate recheck the initial missing digests against the store. If none remain finish. Otherwise run O15–O17 with that candidate. Success ends the loop. A returned format or checksum difference adds a reason and advances. Registry errors other than unreadable answers, format errors, expired-token codes and suppression codes retain the first refusal, append a reason and advance. Those four exceptions and non-registry failures stop immediately. Earlier cache and store writes remain. With no clients or an exhausted order, omit the built-in and continue, or fail an ordinary package with the reasons and first refusal. No additional default client is appended.

### O15 Obtain the version

Read the candidate's cached answer, parse it for the requested identity and accept it only at the locked checksum. Missing, unreadable, malformed or different entries lead to a version request through O13 or the supplied client. Create the cache directory and write the returned answer when the version is cacheable, before comparing it to the lock. A cache write error stops work. Suppression stops. A returned different format or checksum advances O14. Identity, version or inventory disagreement after those comparisons stops. The HTTP reader itself throws on an unsupported format or malformed identity before returning an answer. A yank alone permits the download.

### O16 Obtain an archive

When more than half the inventory is missing, read the shared cached archive if present. Hash it, use a match or delete a mismatch. On a miss request the archive from this candidate. A wrong downloaded digest leads to O17 for the remaining files. A match is cached where possible. Unpack and compare the complete release with the version answer. Invalid contents or differing inventory remove the cache entry on the explicit disagreement path and stop. Store available missing entries individually and pass any remainder to O17. A thrown registry refusal returns to O14. Local read, write or unpack exceptions propagate.

### O17 Obtain raw files

At or below half missing, or for O16's remainder, request each path in order from the same candidate at the locked version. Store each through O18 before asking for the next. On refusal O14 sees the partial store. A byte mismatch stops without trying another client.

### O18 Store a digest

For a supplied digest and bytes compute SHA-256 first. Reject a difference. If the target exists return it. Otherwise create a private exclusive temporary copy, write, sync, close and mark read-only. Check again, discarding the temporary copy if the target now exists or renaming it into place. A failed write can leave temporary data. No package origin is recorded with the bytes.

### O19 Stage and replace

Copy each retained file from the store to a fresh private tree, hashing again. Delete a mismatching stored entry and stop. Set each writable copy's mode, verify each complete release, version and public paths, then check requirements and parents. Link live sources, prepare artifacts, write the installation record and call the optional observer. Under T1 require the root to exist, the lock bytes to match the expected version, the lock to remain fresh against current requests and live declarations, and the tree inode or absence to match the initial sample. A failed check refuses replacement. Move an old tree aside and rename the staged tree into place, using a nearby move or copy on cross-device failures. On failure attempt restoration and staging cleanup. Cleanup failures are logged, and a failed restoration can leave the old tree aside. Once the new tree stands, failure to remove the obsolete one is logged and success returned. Earlier cache, store and engine work is separate.

### O20 Send one HTTP request

For a package read validate the name, construct the index, version, download or raw path at the client's address, encoding the version and raw path segments. The download address is constructed locally. Obtain O24's grant when configured. A grant exception becomes unavailable before sending. Send a GET with optional bearer access and manual redirects. A transport exception becomes unreachable. Accept 200 and decode JSON for indexes and versions or bytes for downloads and files. Validate version fields, inventory and relative distribution information. An unexpected success status, invalid error envelope or unsupported status/code pair including a redirect becomes unreadable. Recognized errors carry the client address and, for version-specific calls, version. Invalid or revoked tokens and required reauthentication invoke O25 when a token and callback exist. Return the refusal even after that change. There is no automatic repeat of the package request here.

### O21 Explain failure and recover edited inputs

For a recognized local write failure after an edit, attempt to restore changed requests then lock separately against their published versions, removing newly created inputs. Report restoration failures. This does not reverse a tree replacement. Other failures pass to ordinary error handling with prior saves retained. For an InstallError with a package name and a RegistryError cause carrying both not_found and a version, ask the raw registry client for the package index with a two-second signal at the error's registry, using the selected origin if that field is absent. Report whether the version is listed or explain the second refusal. This read does not resume downloading. Other registry explanations use the error's canonicalizable origin or selected context, possibly reading a display descriptor and, for hidden or forbidden packages, the current account. Those latter calls carry no package lookup.

### O22 Place installed entries

After a successful CLI install recheck lock bytes and installed membership except live folders and reported omissions. Under T1 reread current inputs and installation state for placement, then derive project placements and records. Stale or changed inputs, missing required evidence, busy protection or write errors can stop placement after installation. O21 applies to recognized write failures. No registry client is passed to placement.

### O23 Report yanks

After placement or during listing process ordinary registry packages concurrently. For an unchanged exact install there are no fresh resolution answers, so read the recorded origin's matching cached answer for a yank. For a changed version previously at the selected origin, a matching yanked unsuppressed old index entry can prompt a two-second old-version read there. For current releases use selected answers for cache updates only at the same origin. A yanked selected answer from a different origin can supply the notice directly. For matching unsuppressed fresh identity and checksum, update changed yank fields on an unsuppressed cached record or create an absent record for a yanked exact inventory. Notice write failures are ignored. A failed advisory read supplies no fresh answer.

### O24 Obtain or refresh a grant

The CLI checks the candidate's registry entry, then the account client rereads it. Absence or a reauthentication result gives anonymous access. With at least a minute remaining use the stored pair. Otherwise coordinate through T5, reread and use a different sufficiently fresh access secret if present. Else check writability and exchange the latest refresh secret with that origin. Conditionally replace the pair on success. A reauthentication or invalid-grant refusal can conditionally clear it. Server, rate, storage and other failures propagate. Return access and a refusal action bound to the pair used.

### O25 Remove a refused grant

On O20's sign-out codes wait for the origin's refresh protection, compare the complete used pair and remove only a matching entry through O29. A changed pair stays and the refusal carries a credential-change cause. A callback error also returns a refusal. An expired-token package reply alone skips this removal.

### O26 Sign in

Choose explicit registry, nearest project's registry or public default. Read display name and existing grant. With a stored grant and no force option, a successful account read reports the existing account and returns. If the read fails and the grant remains, the command stops. When a new sign-in is needed the CLI starts a device flow. The library also offers a browser flow. Each flow observes the expected entry, obtains a pair and saves conditionally through O29. Cancellation, refusal or changed state can stop the flow. After replacement the command can revoke the prior pair through a separate in-memory holder. A successful saved entry is available to subsequent token reads.

### O27 Sign out

Select the account as in O26. Read the entry, conditionally remove a malformed one, or check writability for a present pair. Try refresh near expiry, request revocation, and on an initial expired reply when no prior refresh was attempted retry after a successful refresh. Attempt conditional local deletion even without confirmed revocation. Return absent, revoked or unconfirmed, or report changed credentials or storage failure.

### O28 Inspect an account

The account command selects as in O26, reads the grant and asks for the account when present. Account reads also occur in O21 and O26. An expired-token reply can trigger one refresh and repeat. A further unauthorized reply or reauthentication code can clear the selected entry. Absence, the returned login or a service error supplies the result. No locked origin is rewritten.

### O29 Save credentials

A library caller comparing identical expected and proposed pairs only reads. Otherwise acquire the home writer protection, reload the collection, compare access, expiry and refresh including absence, and return false on disagreement. Set or delete one registry entry preserving other keys. Remove the collection when empty or publish the private replacement. Malformed-entry removal rereads and declines to delete a now-valid entry. Invalid collections and storage errors stop the change.

### O30 List packages

Read project inputs and local installation evidence. For ordinary registry selections at the selected origin ask for the version, and for installed current zero-major caret requests also start an index read. Use a two-second signal. Other origins skip those fresh reads. For current uninstalled entries inspect store presence, verified former bytes, cached inventory and local manifest. A missing version with missing bytes and no usable record can trigger O21's index diagnosis. Report disagreements and O23 notices without installing or adopting files.

### O31 Convert empty inputs

Update or a host can convert eligible empty old inputs. Read both versions, exclude links and nonempty selections, recheck lock version, write changed requests then changed lock. On second-write failure attempt conditional restoration of the first and report either or both errors. No registry package is selected.

### O32 Save requests directly

A host can serialize requests, edit a document or set or delete one request. These paths read the original document and validate any existing lock, apply the edit, validate requests and folder locations and publish against the read version. A full save preserves the old Space field. A registry setting is canonicalized when set. Subsequent freshness comparisons use the resulting text. Parsing or write errors stop the save.

### O33 Save a lock directly

A library caller serializes the supplied selections and writes against an expected byte version if supplied, otherwise as a working copy without that comparison. Return the text on success. No service lookup or resolution is part of this save.

### O34 Prepare a project

A host preparing an existing root reads and validates any lock and existing requests. Leave existing requests alone or exclusively create empty requests naming the public default. A missing root or competing creation can return unchanged. Other input or storage failures propagate.

### O35 Add the built-in request

A host can read the root, lock and requests and add a missing caret request for the supplied version, naming the public registry on creation. Validate the proposed text and save against the read version. Existing request or absent root yields no change. This operation alone leaves the lock as read.

### O36 Prepare a global environment

Validate the shipped manifest and version, prepare O35 and examine lock existence. An existing lock, additional requests, incompatible requirement or shipped dependencies leave only the request step. Otherwise validate and pack the folder, construct a one-package lock, save the request and try exclusive lock creation. The origin comes from parsed requests or public default, independent of the extra registry argument to this preparation. A direct built-in lock constructor instead strips trailing slashes from its caller's address. A failed initial lock write is logged after the request step.

### O37 Seed a release

A host can select the highest staged version and validate and pack its folder. Read the existing seed record. Matching checksum and all store entries allow immediate return. Otherwise read and store absent bytes one by one and publish the version record last. Failures can leave earlier digests available. Older versions remain.

### O38 Collect stored bytes

A host can union the inventory digests of supplied locks and pass a selection to collection. Try adopting selected former copies before deleting former copies, retaining those with adoption errors other than digest differences. Try removing unselected current digests. A thrown removal ends that loop. Try removing temporary entries older than an hour, ignoring individual stat and removal errors. Report failures accumulated across cleanup steps or return removed digests. Later O8 observes what remains.

### O39 Prepare an existing installation

A host can require current packages, inspect playbooks, arrange exclusions and confinement, prepare installed artifacts and link live ones in place. This reads current selections without performing O14 or replacing their registry origins.

### O40 Search

A separate search uses the selected combined client, merges local and remote results with local names first and can return local matches on remote failure. Remote reads use the selected grant and may change it through O24–O25. Search does not save a lock.

### O41 Preview publication

A preview selects the publication registry, reads the candidate folder and account state, and can ask about organization rights and versions when signed in. It can change grants through shared account handling. It stops without uploading or changing locked selections.

### O42 Publish

Publication also selects a destination for this invocation, checks sign-in and rights, captures the release and obtains version advice. The client asks for a grant anew for each request, including the upload. The grant can change or be absent by then. The upload goes to the selected registry or the command reports failure. Account changes can persist. The command does not rewrite the installed selections.

### O43 Name a registry

For display, canonicalize the address and read the origin-tagged cached name. Use it within 24 hours, otherwise request the public descriptor without a grant and cache a successful name where possible. On failure use the old name or host. An invalid address is returned as given. This operation sends no package name.

### O44 Change home metadata

A library host can create a home with a device identifier, configured or default origin and empty instance and folder lists. Under a home metadata lock, reread or initialize, pass a clone to the caller, return unchanged on null or validate and conditionally save the result. Invalid values or version conflicts stop the save. O1 reads this metadata independently of the grant collection.

## Identification

### I1 Root and inputs

The CLI takes the nearest eligible ancestor including the current directory with a requests document, otherwise the work tree top level or starting directory. It excludes the user's home, roots inside the Spex home and a root holding that home in its project state directory. The home comes from the trimmed home override or the user's default Spex directory. Each root has zero or one of each input. A host can supply a root directly.

### I2 Selections and requirements

Each direct name, dependency or parent looks up zero or one selection by full organization/package in the lock. All incoming requirements refer to that selection. Resolution can consider many matching releases and dependencies. Retention uses the previous selection of that same name only, with both version and checksum equal. Installation iterates all selections, including ones outside the direct requests. Folder lookups use the path relative to the supplied local root, with absence possible.

### I3 Addresses and clients

Trim and parse as a URL. Accept HTTPS or HTTP on localhost or IPv4 loopback, require root path, empty user and password, no query or fragment, accepted host spelling and nonzero port. The runtime normalizes host and default port. The code checks the lowercased ASCII host against its instance-folder pattern, then constructs scheme, host and optional nondefault port. Requests and parsed locks require exact canonical spelling. O10's helper collapses equivalent addresses to the first. An arbitrary mapping can return zero, one or many clients including repeats. O11 yields at most one. The CLI reuses a client only for the same canonical origin.

### I4 Grants and names

One home and purpose-prefixed canonical origin select zero or one registry grant. No search by login, instance membership or bare address occurs. Pair comparison includes expiry. A display cache lookup uses host and port folder spelling and checks the embedded origin, rejecting a different scheme's answer. Home formats 2 and 3 allow several instances with distinct folder keys.

### I5 Release metadata

Use cache root, scheme, host folder with nondefault port or explicit HTTP port 80 when omitted, organization, package and version. An unparsable client address uses an underscore and the first 32 hex digits of its address hash. An invalid version yields no cache path. At most one record is read, accepted for the requested identity and matching archive checksum. O8 uses the locked origin, O15 the current candidate and O23 the locked origin. A diagnostic index may list many releases and O21 tests existence of the exact version.

### I6 Archive and store

One valid version and lowercase archive digest under a package select at most one archive. Invalid keys skip archive caching. Each file digest selects at most one current and one former copy per store. Current existence takes priority. Several inventory paths, packages, locks or registries can select those bytes. Collection uses the union of all supplied digest selections.

### I7 Seed

Scan local records, keeping entries with complete stored data, matching sizes and digests and validated matching manifest. The last accepted record per version wins, then a valid supplied shipped release replaces that version. Sort by version and find the exact built-in version or none. A local file read takes the first matching path. O12 also requires unique inventory paths. Staged discovery takes the highest eligible version or throws.

### I8 Tree and inventory

A root selects one installed tree or absence. O7 compares exact record text for the entire expected set. O22 and O39 inspect individual recorded names and paths. One locked path finds one inventory entry by exact spelling. Duplicate returned paths, absent expected paths, leftovers or mode or digest differences cause disagreement. The local manifest lookup takes the first designated manifest entry, uses matching installed bytes first and can use verified store bytes when a store is supplied.

## Together

### T1 Tree replacement and placement

O1–O4 reach O19 and O22. Standalone host installations and placements use the same per-root tree protection for their synchronous changes. If the state directory is absent, check before creating it. Check again inside protection. A waiting writer can acquire and recheck, or obtain a busy error after a one-second wait or stale-lock error. The writer record carries host, process and creation time. The reclaim test excludes an actively held same-process lock, accepts an unheld same-process or dead local writer immediately and otherwise uses modification age over ten minutes for an identified writer or thirty seconds for an incomplete one.

### T2 Before and between tree changes

O6–O18 and the first part of O19 including its callback run before T1. O7 reads and can prepare in place without T1, as can O39. Two O6 runs can both request the same release. A later swap compares the tree identity with its own initial sample even for the same lock. O22 takes protection anew after O19, with a membership and byte-version read in between. No tree protection spans that gap or O23.

### T3 Input publications

O5, O21 and O31–O36 use separate per-document protection for versioned writes and removals. A later writer compares current bytes or absence against its expectation and can fail on disagreement or contention. O44 locks its own home metadata across read and change. O33 without an expectation bypasses the version lock. Reads by O1–O7, O19, O22, O30 and O39 do not reserve the inputs. Another save can occur between checks of different documents, between publication and download or during an outstanding request. At swap time O19 checks root existence, the expected lock byte version and current freshness, without comparing separate original versions of the requests and each live file. It does not recall requests already sent.

### T4 Shared bytes and answers

O8–O9, O12–O19, O23, O30 and O37–O38 can overlap across roots or repeated runs in one home. No shared store or download lock covers them. O18 rechecks existence before rename. O15 and O16 write directly after awaiting answers. O23 and O37 separately publish replacements. O38 can remove data between existence checks and reads. A subsequent candidate in O14 rechecks missing digests even when an earlier candidate stopped partway. Within one install package visits and raw reads are sequential. O23 and O30 start work for multiple packages together.

### T5 Account changes

O24–O29 use a shared home writer lock for credential changes and a separate per-registry refresh lock for exchanges and refused-pair removal when the store provides it. The same account client shares an outstanding refresh promise. A later exchange rereads the grant under protection. Different origins can exchange concurrently. Conditional changes reload the collection under the writer lock. Identical-pair comparisons and ordinary reads take no writer lock. Busy publication after a remote change has a bounded retry. Custom stores may omit refresh protection.

### T6 Requests during sign-in changes

O3, O5, O13–O17, O20–O21, O23, O26–O28, O30 and O40–O42 can reach the same grant through account or package clients. Network package reads hold neither credential writer protection nor tree protection. A sign-in, sign-out or refresh can intervene between token selection and a refusal or between two reads at one origin. O25 compares the used pair. A new HTTP call asks for a grant again. O43's public display reads and replacements can overlap and use no grant.

### T7 Host calls and repeated attempts

O10 and O11 select anew per package with missing bytes. O12 and O13 can both reach the same seed in one run. O13 reevaluates availability for each call. Host clients, lists, options and lock objects are supplied by reference. No install-wide protection freezes them or coordinates another program using them. A second CLI run constructs its own clients, rereads inputs and can reuse the first run's tree, cache or partial store.

## Relied on

### R1 Host authority and supplied clients

Sources are src/lib/environment/install.ts:100–141,326–418, src/lib/environment/registries.ts:10–49 and src/commands/environment.ts:525–564. The library interface describes the mapping as the recorded and explicitly trusted sources and the seed as device-local. O10 accepts the returned clients directly. O11 compares advertised addresses alone. O12 calls the supplied seed separately. The CLI constructs its own clients and local seed. No independent statement of how an outside host selects equivalents, keeps arguments stable, implements a client or relates its advertised URL to its actual destination was found.

### R2 URL and HTTP runtime

Sources are package.json:83–98, src/lib/instance.ts:84–120 and src/lib/environment/registry.ts:267–389. The project specifies Node 22.15 or newer. O10–O11 and I3 use the runtime URL parser. O20 uses the global fetch implementation or a caller's replacement, passing manual redirect handling for anonymous and authenticated reads. O21 and O30 supply timeout signals for diagnostic reads. The ordinary install reads supply no such signal. The client strips trailing slashes from its configured base and builds paths itself. No runtime implementation or independent promise about injected fetch behavior, proxy routing, name resolution or the service behind an origin was found locally. Other supplied clients need not use this HTTP implementation.

### R3 Service answers

Sources are src/lib/environment/registry.ts:145–230,297–388 and specs/decisions/168-independent-package-registry.md:15–32. The decision describes immutable releases, anonymous public reads and registry-specific grants for private reads. O15–O17 and O20 consume index, version, archive, file and refusal responses. Local validation covers the returned fields and bytes. No server implementation establishing ownership, authorization decisions or continued availability was found. O7, O8, O12 and cache hits can proceed without fresh remote answers.

### R4 Local storage and locking

Sources are package.json:98, src/lib/files.ts:257–310,340–380,404–443 and src/lib/environment/install-record.ts:17–78. The project configures @openclaw/fs-safe 0.26.13 and requests unchanged-only stale recovery for T1. It uses exclusive creation, version comparison, sync and rename for T3. Windows uses private creation for private writes and skips directory sync. Other platforms also sync the containing directory. Cross-device tree moves use O19's separate copy path. No installed dependency implementation or filesystem guarantee for these calls, process identity, inode reuse, external writers or interrupted sequences was found. Direct download cache writes, unversioned replacement and separate reads do not all take these locks.

### R5 Credentials and time

Sources are src/lib/git-host.ts:28–43,257–295,316–428,964–1051 and src/commands/home.ts:116–176. The file store supplies conditional replacement and refresh coordination to O24–O29. A supplied store can lack the latter. The device clock drives the one-minute margin, display lifetime, temporary cleanup and age tests. The registry supplies grants, expiry and revocation decisions. No independent local promise about clock accuracy, remote completion or another store's coordination was found. O20 can also be used with no token supplier or a custom one.

### R6 Digests, temporary names and local data

Sources are src/lib/environment/store.ts:29–195, src/lib/environment/install.ts:210–303,693–776 and src/lib/files.ts:164,404–443. O8, O15–O19, O23 and O37–O38 use digest equality, runtime-generated identifiers and the chosen local roots. Current and former copies and shared archives carry no account or origin test. Version metadata is partitioned as in I5. No independent guarantee was found for the origin of existing local data, exclusive control of these directories, uniqueness of generated names or the host's collection selection.

## Where read

Paths below are relative to the supplied snapshot. C denotes src/commands, E denotes src/lib/environment and L denotes src/lib. The rule is in specs/packages/environments.md:229–231 and cites specs/decisions/216-registry-and-space-accounts-stay-apart.md:1–40 and specs/decisions/168-independent-package-registry.md:1–36.

- H1 — E/requests.ts:35–75,234–306,332–348, L/files.ts:164,311–340, E/install.ts:100–140
- H2 — E/lock.ts:16–27,96–165, E/install.ts:100–109
- H3 — E/install.ts:109–140,326–368, C/environment.ts:314–326,525–564
- H4 — L/home-file.ts:96–145, L/git-host.ts:290–375, C/home.ts:116–176
- H5 — E/registry.ts:145–230, E/install.ts:217–283, C/settle.ts:410–411,453–466
- H6 — E/store.ts:29–112, E/install.ts:228–232,289–303
- H7 — E/builtins.ts:31–48,101–154, C/environment.ts:525–532
- H8 — E/install-record.ts:100–162, E/install.ts:134–140,639–643,693–722
- O1 — src/cli.ts:9–26, C/install.ts:20–55, C/environment.ts:318–340,363–389, C/settle.ts:390–411,525–578
- O2 — C/update.ts:21–52, C/environment.ts:370–383, C/settle.ts:390–411
- O3 — C/add.ts:31–119, C/settle.ts:478–489, C/versions.ts:117–135
- O4 — C/remove.ts:17–43, C/add.ts:30–33
- O5 — C/settle.ts:390–411,439–511, E/resolve.ts:159–249,282–363,452–610, C/versions.ts:117–135,163–212
- O6 — E/index.ts:25–39, E/install.ts:610–691, E/lock.ts:198–229
- O7 — E/install.ts:643–669,683–691,531–548, E/install-record.ts:126–163, E/requirements.ts:16–90
- O8 — E/install.ts:326–345,439–447, E/store.ts:93–113
- O9 — E/install.ts:370–386
- O10 — E/install.ts:351–355,411–418, E/registries.ts:21–49, C/environment.ts:536–564, C/settle.ts:539–550
- O11 — E/install.ts:409–418, L/instance.ts:84–111
- O12 — E/install.ts:342–345,393–407, E/builtins.ts:240–255
- O13 — E/builtins.ts:115–216,379–405
- O14 — E/install.ts:346–369,478–515
- O15 — E/install.ts:217–247,274–284,478–491, E/registry.ts:175–225
- O16 — E/install.ts:289–303,492–513
- O17 — E/install.ts:490–515,305–321
- O18 — E/store.ts:48–91
- O19 — E/install.ts:194–208,466–473,693–777, E/store.ts:126–137, E/requirements.ts:33–90
- O20 — E/registry.ts:128–135,175–230,273–278,297–388
- O21 — C/settle.ts:207–215,414–438,552–573, C/versions.ts:63–72, C/environment.ts:402–489
- O22 — C/settle.ts:555–573, E/exports.ts:1295–1299, E/current.ts:37–94
- O23 — C/versions.ts:76–112, C/settle.ts:575–578, E/install.ts:249–270
- O24 — C/environment.ts:495–523, L/git-host.ts:32,867–875,964–1044
- O25 — E/registry.ts:230,342–349, C/environment.ts:501–506, L/git-host.ts:887–889,1046–1051
- O26 — C/auth-target.ts:12–25, C/login.ts:43–135, L/git-host.ts:549–712,902–939
- O27 — C/logout.ts:19–23, L/git-host.ts:793–843
- O28 — C/whoami.ts:17–37, C/environment.ts:402–408, L/git-host.ts:850–862,939–962
- O29 — L/git-host.ts:290–295,316–417
- O30 — C/list.ts:69–136, E/store.ts:55–70, E/install.ts:439–463
- O31 — C/update.ts:21–49, E/reformat.ts:20–87
- O32 — E/requests.ts:300–307,447–498
- O33 — E/lock.ts:51–88,173–178, L/files.ts:340–345,377–380
- O34 — E/builtins.ts:355–373
- O35 — E/builtins.ts:319–347
- O36 — E/builtins.ts:258–303,325–347
- O37 — E/builtins.ts:52–99
- O38 — E/store.ts:29–37,147–195
- O39 — E/install.ts:801–823, E/current.ts:46–94
- O40 — C/search.ts:20–25, E/builtins.ts:407–418, C/environment.ts:536–553
- O41 — C/publish.ts:121–124,182–209, E/registry.ts:297–357
- O42 — C/publish.ts:191–239, E/registry.ts:297–357,392–425
- O43 — C/home.ts:116–176, E/registry.ts:281–296
- O44 — L/home-file.ts:116–145,157–166,237–256
- I1 — C/environment.ts:65–106, C/home.ts:22–41
- I2 — E/lock.ts:96–165,198–229, E/resolve.ts:219–223,576–610, E/requirements.ts:33–90
- I3 — L/instance.ts:18–32,84–120, E/requests.ts:280–292, E/lock.ts:99–104, E/registries.ts:21–32, E/install.ts:411–418
- I4 — L/git-host.ts:290–295,316–358, C/home.ts:122–135, L/home-file.ts:96–138
- I5 — E/install.ts:210–283, C/versions.ts:63–72, L/instance.ts:112–120
- I6 — E/install.ts:228–232, E/store.ts:29–70,98–113
- I7 — E/builtins.ts:52–56,126–171,240–255
- I8 — E/install-record.ts:116–189, E/install.ts:421–447, E/requirements.ts:16–28
- T1 — E/install-record.ts:17–78, E/install.ts:718–722, E/exports.ts:1295–1299
- T2 — E/install.ts:639–729,801–823, C/settle.ts:555–575
- T3 — L/files.ts:278–311,340–380,404–443, C/settle.ts:414–438,492–510, E/install.ts:194–208, L/home-file.ts:237–256
- T4 — E/store.ts:71–113,126–195, E/install.ts:252–303,351–364,671–679, C/list.ts:86–104, C/versions.ts:94–111, E/builtins.ts:64–80
- T5 — L/git-host.ts:383–428,964–1051
- T6 — C/environment.ts:495–564, E/registry.ts:297–357, C/home.ts:141–176
- T7 — E/install.ts:326–368,393–418,610–679, E/builtins.ts:379–405, C/environment.ts:314–327
- R1 — E/install.ts:100–141,326–418, E/registries.ts:10–49, C/environment.ts:525–564
- R2 — package.json:83–98, L/instance.ts:84–120, E/registry.ts:267–389, C/versions.ts:63–77, C/list.ts:93–104
- R3 — E/registry.ts:145–230,297–388, specs/decisions/168-independent-package-registry.md:15–32
- R4 — package.json:98, L/files.ts:257–310,340–380,404–443, E/install-record.ts:17–78, E/install.ts:733–776
- R5 — L/git-host.ts:28–43,257–295,316–428,964–1051, C/home.ts:116–176, E/store.ts:160–168
- R6 — E/store.ts:29–195, E/install.ts:210–303,693–776, L/files.ts:164,404–443

### Limits of the reading

I could follow the CLI and exported library up to host callbacks, the runtime, the filesystem, imported dependencies and remote service calls. I could not follow an external application's startup, schedules, trusted mappings, injected clients, engine actions, maintenance selections, registry or Space implementations, network routing or device state. I found no CLI operation that creates a Space grant. I did not search project history, guard material, external documentation or installed dependencies. I did not trace tests as runtime callers, unrelated placement formatting, the internals of Git transport, or every file that an arbitrary external writer could change. This was a source reading without executing the project.
