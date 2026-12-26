<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Home and destinations
A command has one home, chosen by trimmed nonempty SPEX_HOME resolved to an absolute location, otherwise the user's default Spex home. It reads home settings separately. A project has an optional registry, default https://spex.sublang.ai, and requests by organization/package for a version requirement, folder or repository. Account and publication commands also accept a one-run registry override. An origin consists of scheme, normalized host and nondefault port. The project’s older Space setting and the home's list of instances do not supply the registry.

### H2 Grants
One home holds a format 1 collection keyed by strings. A registry key is the literal prefix `registry:` followed by the canonical origin. A bare origin, including the same address, is a different key. The code carries other entries through as values without interpreting their contents. A selected entry contains access and refresh strings and a finite numeric access expiry in milliseconds. Empty strings pass this read. Absence is distinct from a malformed entry. No issuer, account ID or scope field participates in reading or comparing a pair.

### H3 Clients and individual calls
Each command environment keeps a remote package client and a combined local/remote source per origin, a shared local seed and a separate account client per origin. A package client holds a base address, optional credential supplier and refusal handler, and transport. A call retains its own access string or absence and handler. The CLI handler carries the entire pair used. An account client has its own address, store, transport, device label, client ID (default spex), clock, time limits, rate-limit deadline, pending refresh and sign-in slot. The account scope sent is registry.

### H4 Account exchanges
A sign-in holds the initial pair or absence, cancellation and completion state, and either device and user codes, verification address, polling interval and expiry, or a loopback callback address, state, verifier and challenge. A successful exchange yields access, refresh and lifetime. The returned account has ID, login and optional display name. The CLI also retains the displaced pair for separate revocation.

### H5 Package records and local answers
Each locked registry package has an origin, version, archive checksum and an inventory of paths, executable flags and digests. Resolution keeps indexes by name with version, format, checksum, dependencies and withdrawal and suppression flags. Version answers add file inventory with sizes, distribution information and optional reasons. The home holds local built-in releases, content by digest, cached version answers and archives. A search returns names and descriptions. Publishing uses a captured release and a list of organizations with name, path, role and optional provider.

### H6 Names and coordination
A cached registry label holds origin, display name and read time. A home has one credential write lock and separate refresh locks named by a SHA-256 digest of the registry key. Lock information includes machine, process ID and creation time. Project input versions are content digests or absence.

## Operations

### O1 Select a destination
Package commands locate the project, read home settings and read the applicable project inputs. Search reads only registry settings from the project. Account commands read home settings, then use the override or nearest project settings. Publication validates an override and still reads the project requests. Invalid input stops that route. Otherwise use the override where applicable, then project registry, then H1's default. Construct or reuse H3 for the chosen origin when needed. Locked downloads choose separately in O25. No grant is read by selection.

### O2 Discover a name
Account commands, list, publication, empty search results and diagnostics ask for a label. Use a matching cache entry younger than one day, else GET the public registry descriptor with JSON acceptance, manual redirects, a two-second signal and no credential lookup. Validate the returned origin, display name and provider strings. Use the trimmed nonempty name under the requested origin without changing destination. Cache it if the home exists, ignoring write failure. On failure or an empty name use the cached name even if expired, otherwise the host. Login also starts fresh discovery independently and can create the cache after success.

### O3 Read a grant
The CLI or a library caller reads the whole collection, accepts absence, otherwise parses its format and entries and selects H2. Missing key returns absence. Read, syntax, format, collection or selected-entry errors propagate. Presence queries report whether a pair exists, without asking the registry. A synchronous absence query compares absence to the current entry. No save occurs.

### O4 Replace or delete a grant
A store caller supplies expected and next pairs, either possibly absent. For equal arguments just read and compare. Otherwise prepare private storage, acquire the home write lock, reload the collection or start empty, and compare the selected entry with expected. Mismatch returns false. On a match replace its three fields or delete the key. Remove the collection if empty, otherwise serialize format and all remaining entries, write and sync a private temporary copy, verify lock ownership and rename. Removal also verifies ownership. Release the lock. Busy, malformed data or storage failure stops the change. Failure after rename, including directory sync failure, can be reported with the replacement already present. No remote change is undone.

### O5 Remove a malformed grant
On logout read failure, where supported, lock and reload. Missing collection or key counts as cleared. A readable pair now present returns false. A malformed selected entry is deleted as in O4. Failure to read the collection itself propagates. No revocation is sent on this path.

### O6 Obtain package authorization
For each CLI request read O3 for the destination. If present, get its account client, read again for presence, then read the current pair again. Absence at any step or a sign-in-required result from renewal gives no credential. With under 60 seconds remaining use O7. Otherwise take the current pair. Return its access string with a handler bound to that pair. Other failures stop acquisition, with O2 used to describe account-client failures. Library callers can also request the current pair or only its access string without the CLI's first read.

### O7 Renew access
Near expiry or after O12's first expired reply, join the client's ongoing renewal or start one. Waiting callers can wait out a rate limit before taking the refresh lock. Under that lock reread O3. Absence ends signed out. A different access string with at least a minute left is returned directly. If a waiting client's hold resumed, release and repeat. Probe writability where supported, then POST the latest refresh secret, registry scope, client ID and refresh grant type to this client's token endpoint. A valid 200 gives a new pair as in O11. Compare and save through O4, retrying busy storage as in T2. Mismatch reports changed. A validated reauthentication refusal or invalid grant removes the latest pair through O4 and reports sign-in required or changed. Service errors, rate limits, unreadable replies and other refusals stop without that removal. Release protection and clear the pending renewal. A remote exchange can have finished before local storage fails.

### O8 Send a package request
For every remote O16–O23 call prepare headers, then await the supplier if present. It can return null, an access string or access plus a per-call handler replacing the client's handler. Supplier failure ends unavailable before transmission. Set Bearer authorization only for a truthy access value. Header construction can itself fail. Send to the base with trailing slashes removed plus the operation path, with manual redirects. A transport failure ends unavailable. Accept 200 for reads and 201 for upload. Unexpected successes, unrecognized status/code combinations, missing error text or malformed details end unreadable. A recognized refusal goes through O9 when applicable, then reports missing/suppressed, authentication, forbidden, rejection or service failure. No package retry occurs here. Completed grant changes persist through later body or caller errors.

### O9 Handle a refused package credential
Only a presented nonempty token, a handler and a validated 401 invalid_token or token_revoked, or 403 reauth_required, trigger the handler. Await it with the token and code. The CLI takes the refresh lock and compares and removes the exact used pair through O4. A changed pair stays and causes a changed-sign-in error. Successful removal can notify the account client's sign-out listener. A handler failure becomes an authentication failure with its cause. Other replies including token_expired and unauthenticated leave this step inactive.

### O10 Start CLI login
Select O1, name O2 and read O3. An unreadable grant stops. With a pair and no force option, try O12 and finish if successful. On failure reread and proceed only if absent. Start fresh O2 alongside O11. Interrupt cancels a pending or late-starting flow. On successful replacement remember the pair actually displaced, wait for discovery or interruption, run O15 on that pair if present and cache a returned name. A late interruption leaves the new grant stored.

### O11 Sign in by device code
CLI login or a library caller claims the client's sign-in slot and snapshots O3. POST registry scope, client ID and device label to the device endpoint without a bearer. Return the verification address and user code. Poll the same base's token endpoint with device code, grant type, registry scope and client ID. Default interval is five seconds and lifetime ten minutes. Pending, network failure, 429 or server error continues polling, except that an unrecognized HTTP 501 reply ends polling as malformed_answer. Slow-down adds five seconds. Denial, expiry, malformed reply, other refusal or cancellation ends without publishing a pair. On 200 take string or finite numeric tokens as text, compute expiry from positive seconds or 3600 by default, then GET registry-scoped identity with the new access bearer. Require a readable account before O4 against the snapshot. A mismatch stops the sign-in. Release the slot on completion. Cancellation during exchange discards late results.

### O12 Read registry identity
An account lookup checks the client's rate hold, reads O3, requires a pair and renews near expiry through O7. GET the registry-scoped identity with that access bearer. On first validated 401 token_expired renew and repeat once. Server or rate failure stops. Other validated 401s or reauthentication codes take refresh protection and conditionally remove the used pair as in O9. Other failures propagate. Success returns account data. The whoami command first selects and names the target and tests presence. It reports absence or unreadability directly, otherwise runs this lookup, reporting signed out on reauthentication or subsequent absence, and an account read failure with remaining presence otherwise.

### O13 Sign in by browser
A library caller claims the slot and snapshots O3. Open a local listener, generate random state and verifier, and return a login URL with registry scope, client ID, label, callback, state and S256 challenge. Only the first active GET callback is handled. Other requests receive 404. Stop the callback timer on acceptance. Reject state mismatch, denial, other error or absent code. POST the code, verifier, callback, grant type, client ID and registry scope to the original base. On 200 perform O11's new-bearer identity read and conditional save. Listener failure, timeout before callback, cancellation or failed exchange ends without a new save. Close the listener and free the slot.

### O14 Sign out
Logout selects and names the target, then the account client reads O3. Read failure can take O5. Absence is compared again before returning absent. With a pair probe writability. If near expiry take refresh protection, reread and exchange only on an exact match. Use returned access immediately and update the expected pair only if saved. Ignore that renewal's failures. POST registry scope to revoke with the chosen access bearer. If no early renewal was attempted and the reply is 401 token_expired, try renewal and retry revocation only for changed access. Only 204 confirms. Even on network failure compare and delete through O4 with busy retries. Report changed or storage failure if unsuccessful. Otherwise notify any removal callback and return confirmed or unconfirmed. The CLI reports unconfirmed removal as a refusal.

### O15 Revoke a displaced login
O10 creates another account client at the same origin with only the displaced pair in memory. Run O14 including its possible exchange against that memory, ignoring failure. The new stored pair is outside this operation.

### O16 Read a package index
A caller supplies organization/package. Invalid names stop before O8. GET the package index. Require matching identity and unique valid versions with integer formats. Validate format 3 dependencies, checksum and eligibility flags. Retain other formats as incompatible entries. Return the index or an unreadable answer.

### O17 Read one version
Validate the name and GET its encoded version through O8. Require format 3, matching identity, dependencies, checksum and flags. Suppressed versions omit distribution and files. Others require a valid inventory and the expected relative download address and digest. Reject malformed answers. No returned address replaces the client's base.

### O18 Read one file
Validate name, encode version and individual path segments, then GET the raw package path through O8. Return bytes or propagate read failure. Resolution and installation verify the bytes separately.

### O19 Download an archive
Validate name and GET the client's own version download path through O8. Return bytes or propagate read failure. O25 handles digest and contents.

### O20 Search
Search uses O1, tries local built-in results and also asks the remote through O8 with an encoded query. Require at most twenty results with valid distinct names and descriptions. For each in order run O16 directly on that remote. Keep active format 3 versions newest first, omit empty packages. Merge local results first by name. Remote failure returns local hits if any, otherwise fails through O29. Empty results use O2.

### O21 List organizations
A library caller starts O8 for account organizations with a timeout, default two seconds. Return entries sorted by name or null on error, invalid shape or timeout. A timeout can win before credential work completes.

### O22 Check publishing rights
Validate the package name and make a separate organization request as in O21, default thirty seconds. Propagate authentication and reauth_required failures, treat other missing answers as unavailable and a readable list lacking the exact organization as forbidden. A match completes without storing a right or token.

### O23 Upload a release
A caller gives name, version and gzip bytes. Validate the name, prepare a length-bearing PUT, streaming above 64 KiB, and run O8. Require a 201 receipt matching organization, package, version and computed archive checksum. Report refusal, invalid receipt or transport failure without reversing any completed upload. The library folder publication route first captures and validates the folder, then calls this operation on its supplied source and returns name, version and checksum. It does not run O22 itself.

### O24 Resolve packages
A solve reads requests and optional prior lock. Use the chosen source for O16 by package, including dependencies of local and repository packages. Reuse indexes within the solve. Only a 404 not_found for a dependency index lets the solve record the missing dependency and continue eliminating candidates. A forbidden dependency index stops the solve with MissingDependencyError, except that reauth_required propagates directly. On a solution read O17 and O18 for selected registry releases and their manifests, verifying metadata and bytes. For the same name, version and checksum retain a valid previous registry origin, otherwise record the selected source origin. Return a proposed lock, conflict or failure. Local built-in indexes with versions take precedence for sublang/playbooks. For version, file and archive reads choose the seed when its index contains that version, otherwise remote. Local answers do not invoke O8.

### O25 Install locked content
Read the lock and content store. Complete stored content takes no remote read, though a cached inventory can reject it. Try the built-in seed first for missing built-in content. For remaining files the CLI uses the recorded registry, independent of today's project selection. The library accepts a caller's ordered sources or, without that callback, only a matching default source. For each recompute what remains. Use matching cached metadata or O17 and cache the answer. Reject suppression and identity or inventory errors. Format or checksum mismatch can advance to another source. For over half the files missing try a verified cached archive or O19, caching matching bytes and discarding a bad cached copy. A downloaded checksum mismatch leaves raw reads to do. Reject malformed archive contents and remove that cache entry. Store verified bytes and run O18 separately for each remainder. Unreadable, unknown-format, expired-token, suppressed and non-registry errors stop. Other registry errors allow the next source. Exhaustion leaves the built-in to the app or reports mismatch with the first refusal. Previously stored bytes and grant changes remain.

### O26 Add a request
Validate name and folder or version. Folder adds skip the initial index. Registry adds run O16 at O1 even for an explicit version, refusing incompatible releases or deriving a caret request from the newest suitable stable release. Missing choices can start O31. Preserve an existing alias and pass the candidate to O30. Errors before that leave requests unchanged.

### O27 Remove a request
Remove or its short alias reads requests and lock, rejects invalid or indirect-only names, and passes a deletion candidate to O30. Remaining dependencies can still start O24 and O25.

### O28 List installed packages
Read inputs and local state. With neither input finish empty. Name O1 through O2. For each non-built-in registry lock at the selected origin start O17 and, for installed current zero-major caret requests, O16 on the same two-second signal. Ignore failed optional reads except to remember a missing version. Compare cached or selected inventory and local content. Missing bytes without a record after a missing-version response can start O32. Report state and withdrawal notices. Other locked origins skip these live probes.

### O29 Explain a registry refusal
For a registry error prefer its valid answering origin over the command context. Name it via O2. Changed grants, reauthentication, suppressed releases and publication ownership refusals have separate messages. For remaining missing or forbidden answers read O3 and, if present, use a fresh client for O12. Reread on failure to distinguish absent from unknown. Return the diagnostic without repeating the failed package request.

### O30 Apply requests and lock
Add and remove use proposed edits. Update converts eligible empty legacy inputs first and requests a new solve. Install reads existing inputs and solves only with a missing or stale lock. Missing inputs can end empty or refuse. Update can discard a malformed supported lock for solving. O24 failures can invoke O29 or O31. Skipped releases trigger O2 and O6 for login advice, ignoring acquisition failure. Recheck input versions, write edited requests then changed lock separately, then O25, export and O33. Changed inputs or failed writes can stop between steps. For recognized write failures on edits attempt restoration of each published input against its written version. Installation errors can start O32 or O29. No restoration includes grants.

### O31 Try alternative versions
For an unmet direct request try ranked candidate pins through separate O24 solves with the other requests retained. For a bare add with a missing dependency try stable releases outside the inferred range. Stop at the first successful proposal. Failed trial reads count as unsuccessful. For a withdrawn example prefer the same-origin locked choice and try O17 with a two-second signal for its reason. Report advice without saving the trial locks.

### O32 Explain an unavailable locked version
O28 or an installation error carrying a missing version triggers a two-second O16 at the recorded or answering origin, falling back to command context when absent. Distinguish a listed but unreadable version from an absent one. On failure use O29.

### O33 Explain a replaced withdrawal
After solving, for each changed non-built-in registry version whose old selected-origin version and checksum appear withdrawn but unsuppressed in the index, try O17 at that origin for two seconds. Ignore failure and consult local information. Current warnings reuse selected or cached answers. List supplies no previous solve.

### O34 Preview publication
Validate local folder, identity and required fields at O1. Run O2 then O6. Only null counts as signed out, an acquisition exception is converted to an empty string and enters the signed-in branch. Signed out, report the local preview alone. Otherwise require O22 and run O36. Report files without uploading. Rights failure uses O29.

### O35 Publish from the CLI
Repeat O34's selection, validation and presence probe. Refuse absence and require O22. Capture the release again and reject a changed name or invalid capture. Run O36 then O23 at the same destination. Report the published address or explain failure through O29. Each request acquires authorization anew.

### O36 Give publication advice
For a version with build metadata probe the package's own index first. Then probe dependency indexes in order through O16 with one three-second signal. Warn on ties, missing or incompatible dependencies or failed reads and continue. No successful probe is required to proceed.

### O37 Initialize project settings
A library caller preparing a project leaves a missing root alone, validates existing inputs and creates absent requests with the public origin and no packages. A competing creation or busy write returns false. Invalid inputs or other write errors propagate. No registry call occurs.

### O38 Prepare the built-in environment
The standalone request operation validates existing inputs and adds the built-in caret request when absent, writing the public origin for a new project input. Startup preparation also validates seed identity and, for a sole compatible dependency-free seed with no lock, prepares a lock from the project or public origin. Write requests before attempting exclusive lock creation. A lock write failure is logged with the earlier request write retained. No grant is read.

### O39 Supply a test publisher
The test registry creates a numbered token per publisher, records the requested organization as owned by that token and returns a client with that registry address and a fixed supplier. Subsequent calls use O8 independently of home storage.

## Identification

### I1 Project and origin
Search upward for the first eligible project input, skipping the user's home, locations inside the Spex home and roots housing it as their managed home. A present unusable entry stops the search. With none, package commands use the work-tree root or starting folder, account selection defaults. Parse trimmed URLs, normalize host and default ports, require HTTP or HTTPS, root path, no username, password, query or fragment, the host pattern and a nonzero port if present. HTTP is limited to localhost or IPv4 loopback. Project and parsed lock origins must already equal canonical spelling. Overrides accept normalization. Direct client constructors only trim trailing slashes from the supplied base.

### I2 Grant, client and label
For each home and canonical registry key O3 selects zero or one entry, with no fallback to other keys. O4 compares all three fields or absence. A command's client maps select one per canonical origin or create it. A label lookup by origin-derived folder takes one cached name only when its embedded origin agrees. Device or account login names are never grant lookup keys.

### I3 Releases and sources
A lock selects one source per package. O16 rejects duplicate versions. O17 requires one matching identity. O24 carries forward only a matching previous registry release. The install-order helper puts the recorded origin first, then explicitly trusted origins in order, dropping canonical duplicates. Invalid recorded text gets a non-network placeholder, invalid trusted input throws. Instance and signed-in lists are unused. The CLI supplies no trusted extras. A custom source list can have zero to many entries and O25 takes the first completion.

### I4 Cached answers and organizations
Version cache lookup uses scheme, origin folder, package and version, with a digest-derived folder for unparsable addresses. Require the locked checksum. Archive lookup uses package, version and checksum across origins. Each path selects at most one cached answer. File bytes are selected by digest. O22 accepts any matching name among zero or more organizations. O20 rejects repeated remote names and gives local matches precedence.

## Together

### T1 Shared credential writes
O4 and O5, including changes from O7, O9–O15 and indirectly O16–O36, serialize actual home edits across origins through the same write lock. A later writer waits up to a second per acquisition, rereads and compares or reports busy. Writability probes take and release that lock without reserving a later write.

### T2 Refresh protection
O7, O9, O12's refusal removal and O14's renewal share a per-home, per-key refresh lock where provided. A later holder rereads or compares after acquisition. Different keys can exchange concurrently. Acquisition waits up to 45 seconds. O7 and O14 retry busy saves after remote changes at 100 ms intervals up to a 20-second budget. Ordinary refusal removal and sign-in saves use a single O4 attempt.

### T3 Reads before protection
O3, O6, O10–O14 and the equal-value O4 branch read without write protection. O7 and O14 select an initial pair before refresh protection. O7 can adopt a newer fresh access string, O14 skips exchange on mismatch. O9 and O12 compare the used pair after the response. O14's revoke and final deletion occur outside refresh protection.

### T4 Repeated and indirect calls
An overlapping O7 on one client joins the existing result. Another O11 or O13 on that client is refused while a slot is occupied. Separate clients and commands can sign in simultaneously. O15 uses isolated memory. O29 creates a separate account client. O8 holds no lock between grant selection, sending and response. O28 and O33 run package probes concurrently. O21 and O22 can return on timeout while work continues. O20, O24–O27 and O30–O36 can each reach the same grant repeatedly, including through advisory reads. None reserves a grant across calls.

### T5 Project changes and independent callers
O1 and O24–O38 take no credential protection over project reads or writes. O30, O37 and O38 use separate version-checked writes per input. A later conflicting write can stop after another input was saved. The library's direct lock save without an expected version uses ordinary replacement. O2 cache refreshes can overlap. Caller-supplied stores without refresh protection run the exchange step directly. O39 uses no home lock.

## Relied on

### R1 Issuer and caller
DR-216 describes separate purposes. The account protocol in src/lib/git-host.ts requests registry scope and reads returned token fields and identity. For O7 and O10–O15 the remote service supplies the actual purpose, issuer, lifetime and revocation result. No production issuer implementation or independent token provenance statement was found. O3 relies on whoever populated the selected key. O8 accepts a caller's supplier independently of its URL. Library callers also choose stores, sources, refusal handlers and transports. O39 defines only the test publisher's mapping.

### R2 HTTP and runtime
package.json specifies Node >=22.15. The clients in src/lib/environment/registry.ts and src/lib/git-host.ts request manual redirect handling from the default or injected transport for O2, O7–O9 and O11–O23. They do not issue a follow-up to a returned redirect address. URL interpretation, actual delivery, timeout enforcement and any extra headers are runtime or transport behavior. No runtime documentation or equivalent promise for injected transports was found in the snapshot. Browser navigation in O13 and custom sources in O24–O25 are outside these transport options.

### R3 Storage and locks
package-lock.json selects @openclaw/fs-safe 0.26.13 and yaml 2.9.1. src/lib/files.ts and src/lib/git-host.ts request removal of unchanged stale locks. T1 treats dead local or pre-boot holders as ended, checks its own process start and allows ten minutes for unknown holders. T2 uses a missing local process or age over sixty seconds, falling back to modification time. O4 requests private creation on Windows, exclusive creation elsewhere, mode 0600 and file sync, with directory sync after rename outside Windows. These steps depend on process identity, filesystem replacement, parsing and cooperating writers. No dependency implementation or platform guarantees were found here. Unlocked reads, external edits, in-memory stores and custom implementations do not receive those protections.

### R4 Clocks and scheduling
src/lib/git-host.ts uses wall time or a supplied account clock for expiry and rate holds. A valid positive retry delay extends a client's hold up to a default 120 seconds per answer. Nonwaiting sends refuse during a hold. Waiting identity calls can wait or stop on cancellation. Account requests default to thirty seconds, refresh capped at thirty seconds. O2 and O16–O36 use separate signals where stated. O11 and O13 depend on timers, random values and local callback delivery. T1–T2 use elapsed time for write budgets and wall time for stale decisions. No external timing or scheduling guarantee was found. Package sends do not share the account client's hold.

## Where read

Paths below are relative to /Users/basicthinker/.cache/sublang-guard-boundary/rollout/spex-snapshot. C denotes src/commands, L denotes src/lib, E denotes src/lib/environment. Source names with no extension end in .ts.

- H1, O1, I1 — C/home 21–41, C/auth-target 10–25, C/environment 62–107,248–257,304–340,387–389, L/instance 16–32,84–105, E/requests 31–40,243–323, E/lock 99–104, C/publish 143–154.
- H2, O3, O4, O5, I2 — L/git-host 186–190,290–429,535–537,843–847, L/files 278–305,370–372,404–435, C/environment 493–557, C/home 118–176.
- H3, O6 — C/environment 304–326,493–564, C/home 74–84, L/git-host 29–44,499–532,862–875,964–969, E/registry 234–247,267–278.
- H4, O10, O11, O13, O15 — C/login 27–146, L/git-host 549–775,893–934,1154–1181,1210–1229.
- H5, I3, I4 — E/registry 52–119,145–225,429–482, E/registries 10–49, E/lock 17–55,99–104, E/install 212–246,330–368,411–418, E/resolve 214–241,576–595, C/environment 559–564.
- H6, O2 — C/home 118–176, E/registry 280–295, L/git-host 257–287,418–427, L/files 247–305, C/settle 438–445,496–505.
- O7 — L/git-host 226–236,964–1065,1201–1245.
- O8, O9 — E/registry 227–247,297–365, C/environment 493–510, L/git-host 887–889,1050–1065.
- O12 — C/whoami 16–40, L/git-host 499,850–852,939–969,1071–1140,1169–1172,1201–1229.
- O14 — C/logout 14–36, L/git-host 788–841,981–995,1038–1044.
- O16, O17 — E/registry 128–225,368–376.
- O18, O19 — E/registry 128–135,378–388, E/install 478–515.
- O20 — C/search 17–25, E/registry 465–482, E/builtins 407–419.
- O21, O22 — E/registry 105–106,421–463.
- O23 — E/registry 249–264,390–419, E/archive 210–233.
- O24 — E/resolve 192,214–246,282–335,552–595, E/builtins 379–406, C/settle 449–480.
- O25 — E/install 212–246,274–305,330–368,393–418,439–446,478–515, E/registries 21–49, C/environment 561–564.
- O26, O27 — C/add 30–31,74–120, C/remove 17–43, E/requests 489.
- O28 — C/list 64–136, C/versions 86–110.
- O29 — C/environment 397–490, C/settle 207–217.
- O30 — C/settle 390–578, C/install 24, C/update 44–52, C/add 30–31, E/lock 170–177.
- O31, O32, O33 — C/versions 63–136,160–217, C/settle 207–215,469–490,575, C/list 93–118,136.
- O34, O35, O36 — C/publish 108–243, C/environment 493–557.
- O37, O38 — E/builtins 258–264,282–374.
- O39 — src/testing/standin-registry.ts 201–202,272–292,372–406,435–439,500–507.
- T1, T2 — L/files 247–305,404–435, L/git-host 226–287,383–428,814–839,973–1065.
- T3, T4 — L/git-host 397–405,793–840,867–912,939–975,1003–1032, C/environment 401–408,495–523, C/login 29–39,135, E/registry 297–349,429–445, C/list 88–105, C/versions 94–110.
- T5 — E/lock 173–177, E/builtins 288–304,325–374, C/settle 414–446,495–509, C/home 141–147, L/git-host 973–975, src/testing/standin-registry.ts 500–507.
- R1 — specs/packages/environments.md 487–489, specs/decisions/216-registry-and-space-accounts-stay-apart.md 12–46, L/git-host 186–190,316–359,521–532,650–655,670–680,723–725,830–834,918–923,1038–1044,1174–1181, E/registry 234–247,273–278,305–319, E/install 411–418.
- R2 — package.json 13–52,84–99, E/index 28,57–58, E/registry 273–295,316–325, L/git-host 521–532,1104–1140.
- R3 — package-lock.json 32–35,1868–1870, L/files 247–305,404–435, L/git-host 13–23,257–287,323–428.
- R4 — L/git-host 29–44,226–236,521–531,566–606,686–751,981–995,1071–1139, E/registry 282,425–451, C/list 95–100, C/publish 116–121, C/versions 65–77.

I could not follow production registry issuance, browser or provider behavior, the consuming app, external credential writers, injected implementations, installed dependencies or runtime and operating system internals from this snapshot. I searched application and test-support code for registry and credential paths. I did not trace individual test cases, unrelated package content processing, repository transport internals, project history, other guard accounts or external documentation.
