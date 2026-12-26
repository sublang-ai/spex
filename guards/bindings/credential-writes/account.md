<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

## Held

### H1 Home and registry
A command resolves trimmed nonempty SPEX_HOME or uses the user's default Spex home. A library caller supplies a home and address. One home shares one local credential collection. The selected registry comes from a command option, project settings or the public default. A locked release also carries its source registry. The home's list of Spaces and cached registry names do not select the grant.

### H2 Collection
There may be no collection. The reader accepts a YAML object with numeric format 1 and a non-null, non-array hosts object. Each key holds an arbitrary parsed value until selected. Registry keys start with `registry:` followed by the canonical origin. Bare origins, including Space grants, and all other keys travel with the collection. Extra top-level properties are dropped on rewrite.

### H3 Pair and comparison copy
A selected slot is absent, malformed or contains access and refresh strings (including empty strings) and a finite numeric access expiry in Unix milliseconds. A read returns a new object containing just those three values. Writers carry an expected pair or absence and a proposed pair or absence. Equality means both absent or strict equality of all three values. There is no generation number, account ID or record of intervening changes. A service token accepts strings or finite numbers converted to text and uses the client's current time plus a positive finite lifetime in seconds times 1,000, defaulting to 3,600 seconds.

### H4 Whole collection lock and pending replacement
One adjacent lock per collection records host name, process ID and ISO creation time. A writer holds a handle and the store retains its current ownership check. Each rewrite uses a separate randomly named temporary copy beside the destination.

### H5 Refresh lock
One lock target per home and SHA-256 hex digest of the full registry key carries host, process ID and ISO creation time. It spans asynchronous work and is independent of H4.

### H6 Client and request state
A client holds its service address, registry scope, client ID (default spex), device label, store, transport, clock, time limits, optional sign-out listener, rate-limit deadline, one active sign-in marker and one shared refresh result in progress. A sign-in retains its starting pair, completion state and either browser state and verifier or device codes, polling interval and expiry. A request can retain the whole pair it presented. Logout also tracks which access secret to revoke, which pair to remove and whether revocation was confirmed. Forced replacement can leave a second copy in memory for revocation.

## Operations

### O1 Choose the destination
Account commands read the home description, allowing absence, then take an explicit registry or search upward for the nearest eligible project settings, falling back to https://spex.sublang.ai. Package commands use their environment, with an override for publication and recorded origins for installed releases. Invalid inputs or unreadable required settings can end the command before a credential read. Constructing a store derives H2's key without loading it.

### O2 Read one pair
The store's read takes no lock itself. It reads the entire collection as UTF-8. O8–O10 also use this loader under H4 for changes. Missing storage means absence. Other read errors propagate. YAML parse failure, a non-object, unsupported or missing format, or invalid hosts stops the read. The parser logs at error level and the code substitutes its own parse error. Only a numeric unsupported format is printed as a value. Copy the hosts, select I2, return absence or H3, or throw for malformed contents. No change.

### O3 Test presence
A client answers whether O2 returned a pair. It does not contact the registry or inspect expiry. Read errors propagate.

### O4 Confirm continuity
A caller proposing equal values, including absence to absence, gets one unlocked O2 and a boolean comparison with the expectation. The client's empty-slot inquiry uses this path. Read errors propagate. No directory creation, write or lock.

### O5 Take the collection lock
For each changing attempt or probe, prepare the local directory. Non-Windows requests recursive creation with mode 0700. Windows checks parents for links, creates missing directories privately, tolerates concurrent creation and rejects a link or non-directory at the destination. Existing permissions are not reset.
1. Request H4 with a one-second elapsed-time budget and randomized retries from 5 to 50 ms, factor 1.2. Apply O6 to contested locks.
2. Retry a stale-lock error within the budget. Timeout or exhausted stale retries become credentials busy. A wrong entry type or other error propagates. No slot was changed by this attempt.
3. On acquisition set the store's ownership check, run the requested synchronous work and release in a finally step, including on mismatch and errors. A failed ownership check becomes credentials busy. Directory creation can stand after failure. Release errors occur after the work.

### O6 Decide collection lock takeover
On each recovery inquiry read creation time or fall back to the lock's modification time. No time means keep it. For another host or no positive safe integer process ID, allow takeover only after more than ten minutes. For a local ID allow takeover before the last system start, or for the current ID before this process started. For another local ID probe the process and allow takeover only on a no-such-process result. Request removal only if unchanged. Acquisition then continues under O5.

### O7 Probe writability
Where supported, run O5 with no read or write inside it before an ordinary renewal exchange and once before a present-pair logout's service work. O28 does not probe again. Success releases the lock immediately. Failure stops that attempt before the exchange or revocation.

### O8 Store a pair
A direct writer, sign-in or renewal supplies its expected value and next pair. Equal values use O4. Otherwise take O5, reload H2 as in O2, substituting an empty collection if missing, and compare the selected H3 with the expectation. On mismatch return false. On read error throw. Neither publishes. On match assign just the proposed three fields to the copied hosts without another input validation and run O11. Return true on completion.

### O9 Remove a pair
A caller supplies an expected pair and absence. An absent expectation uses O4. Otherwise take O5, reload as in O8 and compare. Error or mismatch ends as in O8. On match delete the selected key from the copy and run O11 if keys remain or O12 otherwise. A save asked to delete a missing key returns true without publication.

### O10 Clear an unreadable slot
After a failed logout read, where supported, take O5 and reload the collection. Failure to load or parse the collection propagates. Missing collection or absent slot returns true without writing. A readable pair returns false. A malformed selected value is deleted from the copy regardless of the earlier error or its earlier contents, followed by O11 or O12.

### O11 Publish remaining entries
1. Serialize format 1 and the copied hosts, including the other entries as parsed. Create an exclusive temporary copy with mode 0600 or use private creation on Windows.
2. Write, set mode 0600, sync and close. Check the held lock. No whole-collection version was passed and there is no further slot read.
3. Rename the temporary copy over the destination. On failure before successful rename after opening, attempt forced temporary removal and propagate the error. Preparation failures leave the destination as found by this writer.
4. Outside Windows open, sync and close the containing directory. Errors here or on subsequent release can be reported with the new contents already in place. Abrupt termination skips remaining cleanup steps.

### O12 Remove the last entry
With no keys left, check lock ownership, then request forced removal of the destination. No second contents read or directory sync follows. Absence is accepted. Removal errors propagate. Successful removal stands through subsequent release.

### O13 Enter a refresh or refusal
Where supported prepare the directory as in O5 and request H5 with a 45-second timeout. For another safe integer process ID on this host, a no-such-process result allows immediate recovery. Otherwise use parsed creation time or modification time, retaining the lock if that lookup fails. Age greater than 60 seconds allows recovery even for a running holder. Request removal only if unchanged. Run the supplied work under the library lock until it settles. Translate lock timeout to credentials busy, propagating other errors. A store without this facility runs the work directly.

### O14 Retry a service outcome
For renewal storage or explicit logout removal, set a 20-second elapsed-time deadline. Attempt O8 or O9 with the saved expectation. Only credentials busy causes another attempt, after 100 ms if the deadline has not been reached when caught. An attempt can fail to take H4 before comparing. Each changing attempt that takes H4 reloads and compares anew if the read succeeds. At exhaustion report the unsaved renewal or failed local removal. Return false immediately on mismatch. On success call any removal callback synchronously and return true. Other errors propagate, including callback errors after success.

### O15 Start browser sign-in
A library caller claims the client's sign-in marker or gets busy, then saves O2 as the expectation. Read or listener startup failure releases the marker. Listen on loopback, generate state and a verifier, and return the authorization address, completion and cancel control. Timeout defaults to ten minutes. Ignore other routes, methods and concurrent answers with 404. The first accepted callback stops the timer. Reject wrong state, refusal, denial or missing code. Exchange the code with the verifier. A successful response proceeds to O17. Cancellation or expiry settles the flow and releases the marker, with late results discarded. No earlier step stores a pair.

### O16 Start device sign-in
Claim the same marker and take a new O2 expectation. Release on read or device request failure. Return the user code, verification address and controls. Wait between polls (default five seconds), checking expiry before each send (default lifetime ten minutes). Pending, missing replies, rate limits and service failures can continue polling. Slow-down adds five seconds. Malformed responses, denial, expiry, other refusals or cancellation end the flow without publication. A successful token reply enters O17. Cancellation wakes a sleeper and settled flows ignore late results. Completion releases the marker.

### O17 Finish either sign-in
Decode H3 and ask for the account using that new access secret directly. Require a successful reply with readable ID and login. Failure ends without storing or clearing the original. If still active, attempt O8 once against the starting expectation. Success returns the account. False or busy ends as stopped. Other errors are translated to sign-in errors. No cleanup of an issued grant is requested here.

### O18 Log in from the command line
After O1 read O2 or refuse. With a pair and no force option call O21. Success reports already signed in. On failure read O2 again, treating read failure as still held, and continue only on absence. Force skips this account call.
Start a public name lookup and O16. Interrupt cancels even a late start. The wrapper delegates reads and replacement and remembers the expectation of a successful replacement. On success wait for the name or an interrupt, run O19 for a remembered pair, cache an available name and report success or interruption. Interruption after storage leaves it stored.

### O19 Revoke the displaced grant
Create a separate client holding only the remembered pair in memory. Run O27 there and ignore errors. Its reads return the held value. Replacement accepts object identity or equal JSON serialization and assigns the next value, otherwise returns false. No disk locks or persistent changes occur in this step.

### O20 Send an account or authorization request
With a standing rate limit, refuse immediately or, for opted-in calls, wait until the deadline, repeating if extended. Aborting a rate-limit wait stops that send. A waiting account call passes its signal to the account send, but a renewal it needs can still wait and send without that signal. Send with manual redirects and a default 30-second timeout, capped at 30 seconds for refresh. Read the response and validate account, device and token replies before acting. Transport and invalid replies throw. A 429 with a positive delay or future HTTP date extends the client hold up to the configured cap (default 120 seconds per answer). This step alone makes no local pair change.

### O21 Look up the account
Refuse an active hold first for nonwaiting calls. Use O22 and send O20 with its access secret. On the first validated 401 token_expired, run O23 and retry once with its result. Service errors and rate limits fail. A remaining accepted 401 or reauthentication code goes to O24. Other refusals or unreadable account fields fail. Success returns the account. Earlier refresh effects stand.

### O22 Select a current pair
Read O2. Absence raises signed out. With less than 60 seconds remaining run O23, otherwise return the read pair. No additional comparison precedes use.

### O23 Renew for use
Join any refresh already running on this client. Otherwise start one and clear the shared result when finished.
1. For waiting calls wait out the hold before O13. Inside O13 reread O2. Absence raises signed out. A different access secret with at least 60 seconds left returns that pair directly. If a waiting caller now sees a hold, leave O13 and restart.
2. Run O7. Send the reread refresh secret through O20. On 200 decode H3 and run O14 against the **reread** pair. Return the new pair on success or raise changed on false.
3. A validated reauthentication refusal or invalid_grant invokes O24 inside the same lock. Rate limits, service failures, other errors and unreadable answers end without this removal. A service exchange can finish before local storage fails.

### O24 Clear a refused account or renewal
For an account refusal acquire O13. For a renewal refusal continue inside O13. Attempt O9 once against the pair actually used. False returns a changed error. Success calls the optional signed-out listener with reauthentication, ignores listener exceptions and returns the refusal to throw. Storage errors propagate without that notification.

### O25 Provide a whole credential
A library caller first reads O2. Absence returns null. Otherwise run O22, returning null for reauthentication errors and propagating other failures. The second read supplies O22's expiry decision. O23 can instead return a replacement read under H5, renew a pair or share a renewal already in progress.

### O26 Provide only the access secret
A library caller runs O25 and returns its access string or null. Renewal or removal during O25 remains in effect.

### O27 Sign out with a result
Read O2. On any read exception use O10 if available, otherwise rethrow. False means changed. True calls the removal callback and returns unconfirmed without contacting the service.
For a present pair run O7. If less than 60 seconds remain, try O28. Send O20 to revoke the chosen access secret. If no early refresh was attempted and a 401 token_expired arrives, try O28 and repeat revocation once only if the access string changed. Only 204 confirms revocation. Exceptions during these service attempts are swallowed.
Run O14 to remove the current logout expectation even after failed revocation, also for initial absence. False raises changed. Success returns absent, revoked or unconfirmed. Earlier successful renewal stands if removal stops before changing it.

### O28 Renew during sign-out
Under O13 read O2 and compare all fields against the original logout pair. On difference skip exchange. Otherwise exchange its refresh secret through O20. Without a new pair leave the expectation alone. With one, select its access secret for revocation **before** trying O14. Only successful storage advances the removal expectation to the new pair. Ignore exceptions and return whether the access string differs from the original. This path does not run O24.

### O29 Sign out without a result
The library wrapper runs O27 with the caller's callback, discards the result and propagates errors.

### O30 Log out from the command line
After O1 run O27. Report absent or confirmed revocation as success, unconfirmed local sign-out as a refusal, changed as a retry and other failures with their cause. No further local removal follows.

### O31 Show the signed-in person
After O1 run O3. Report unreadable or absent immediately. Otherwise run O21. Report login on success or signed out on reauthentication. For other failures repeat O3, reporting signed out if absent and signed in with a diagnostic otherwise, including a failed reread.

### O32 Prepare a package request
Read O2 for the origin. On absence return null. Otherwise get or create the environment's account client for that origin and run O25. Return null or the access string with a refusal action retaining the full returned pair. Errors stop preparation. This also runs for some command decisions without sending a package request.

### O33 Send a package request
For each remote request obtain O32 when connected by the CLI. Library callers can instead supply no provider, a string provider or their own grant and refusal action. Preparation failure ends as unavailable. Send a nonempty access string as bearer, otherwise send anonymously. Manual redirects apply. Accept 200 for reads and 201 for upload. Transport, unexpected success or invalid error format fails without clearing. For a validated 401 invalid_token or token_revoked or 403 reauth_required with a presented token and handler, await O34 before failing. Other errors, including token_expired and unauthenticated, fail without this handler. Earlier credential changes stand through all response processing.

### O34 Report a refused package pair
A library caller supplies the used pair, captured by O32 for the CLI. Enter O13 and perform the same single O9 and listener step as O24. Return true on removal, false on mismatch. The CLI action converts false into changed. O33 wraps handler errors as authentication failures with the cause.

### O35 Describe a missing or forbidden package
For a registry error reaching account-specific explanation, after separate handling for changed, reauthentication, suppression and publication rights, read O2. Absence gives no login and read failure gives unknown. With a pair run O21 on a fresh client. On failure reread O2, returning no login for absence or unknown otherwise. This diagnosis can itself renew or clear a pair.

### O36 Search
The search command combines built-in results with a remote query through O33. Each valid remote result triggers O37 for available versions. A failed remote request can still leave local results. A surfaced refusal can lead to O35.

### O37 Read a package index
Given a package name, a remote index read uses O33 and parses the versions or fails. Selecting a built-in index locally skips O33. Search, addition, dependency solving, notices, failure explanations and publication advice can each initiate fresh reads.

### O38 Read a release
Given a package and version, a remote record read uses O33 then validates the returned record or fails. Solving, installation, listing and notices can request it independently. A local built-in answer skips O33.

### O39 Fetch a single entry
For a package, version and path, a remote fetch uses O33 then reads bytes. This includes release metadata during solving and individual missing contents during installation. A local answer skips O33. Later verification failure does not reverse credential changes.

### O40 Fetch an archive
For a package and version, remote installation can run O33 for a compressed download and then read and verify the bytes. Local availability can avoid the download. Failure leaves earlier grant changes in place.

### O41 Resolve packages
For new or changed requests or a fresh solve, consult O37, O38 and O39 as needed for dependencies. A conflict or missing dependency can trigger another trial solve for a suggested pin. Skipped versions trigger O32 to decide whether to suggest login, ignoring errors. Refusals can reach O35. Saving project inputs or restoring them after a later failure does not restore credentials.

### O42 Add a package
A bare registry name can first trigger O37 to choose a release. Resolve the proposed addition with O41 and install through O45 on success. An early lookup failure can reach O35. A failed bare addition can try older releases through O41 without installing them.

### O43 Remove a package
A direct removal or its short alias proposes dropping the request, runs O41 on what remains and proceeds to O45 on success. Invalid or missing requests can stop before these calls. Removing a package itself does not delete its registry grant.

### O44 Update packages
The update command requests O41 afresh, then O45 for a resulting selection. No requests can end this path early. Old release notices can reach O47.

### O45 Install packages
Install or its alias resolves through O41 if the selection is missing or stale. A current selection skips that solve. For each needed registry release use cached or built-in data where available, otherwise the recorded origin for O38, O40 or O39. Missing releases can lead to O47 and O35. Failure or later project recovery leaves completed credential operations in place.

### O46 List packages
For non-built-in registry selections at the selected origin, list or its alias requests O38 even for stale selections. It also starts O37 concurrently for installed zero-major caret requests under a current selection. Failed notice requests can be ignored. A missing unavailable release can trigger O47. Listing does not undo request effects.

### O47 Explain a release or notice
A missing locked release can trigger a two-second index request O37 at its source, followed by O35 on error. A replaced yanked release can trigger a two-second O38 for the old version, with failure ignored. On that branch the old version is requested before consulting the cache. Cached data and already fetched notices can serve other branches.

### O48 List authorized organizations
The library requests the account's organizations through O33, races a timeout and validates and sorts the result. Timeout, malformed data or failure returns null to the listing caller. Timing out the outer wait does not cancel an ongoing credential exchange.

### O49 Check publishing rights
Run the organization request underlying O48 with a default 30-second timeout. Propagate authentication refusals, reject an unavailable list or an organization absent from it, otherwise continue.

### O50 Preview publication
Validate local inputs then probe O32, treating only null as signed out and an exception as proceeding to rights lookup. Signed out skips rights and advice. Otherwise require O49 then run O52. No upload follows. Credential changes persist on success or failure.

### O51 Publish
Validate and probe as in O50. Refuse absence. Require O49, capture the release, recheck its name, run O52 then upload through O33 and validate the receipt. Local or service failures stop publication processing without undoing completed credential changes.

### O52 Give publication advice
For build metadata look up the package itself, then look up dependencies with O37 under a shared three-second signal. Warn and continue on errors. Each request obtains credentials separately.

### O53 Seed a Space in tests
A test helper reads existing hosts if present, creates the directory and writes format 1 with a supplied bare origin and pair merged into those hosts directly. It requests mode 0600 on creation. Errors propagate without a restoration step.

### O54 Read a Space in tests
A test helper checks existence, reads and parses if present and returns the bare-origin value or null. It performs no H3 validation. Read and parse failures propagate.

### O55 Set up malformed test data
A registry integration test writes a fresh format 1 collection with one empty registry entry directly, runs O30 and later removes its scratch tree. This setup bypasses O8.

### O56 Simulate competing writers in tests
Tests seed scratch grants through O8, launch other clients, attempt O9 during rename, substitute lock contents during a read, or create locks with selected holder details and times. These changes to H4 or H5 precede or overlap normal store attempts. Scratch cleanup removes test storage independently of slot comparisons.

## Identification

### I1 Home and destination
One resolved home selects one credential location, which can be absent. Of multiple eligible ancestor settings the nearest wins. An explicit option takes precedence. A locked installation uses the recorded registry, with an invalid address producing an unasked source. The library can append explicitly trusted origins in order, skipping duplicate normalized origins. The CLI supplies none.

### I2 Registry and slot
Trim and parse an HTTP or HTTPS origin, rejecting user information, non-root paths, query, fragment, unsupported host spelling, port zero and non-loopback HTTP. Canonicalization uses the parsed ASCII lower-case host and omits a default port. Multiple spellings can select one key. Exactly one property or none is taken from the parsed hosts by the prefixed string. No search by secret, login or equivalent spelling of stored keys occurs. O53–O54 use the supplied bare key instead. Raw duplicate-key handling belongs to the parser.

### I3 Expected value
O4 and O8–O9 compare the one selected value with H3. Any number of prior replacements ending with the same three values count as a match. O10 asks only whether the current selection is malformed, valid or missing. O23's early reuse decision compares access and remaining lifetime only. O28 compares all three before exchange.

### I4 Lock and owner
One target per collection for H4, one per derived key within the home for H5. Many contenders ask for the same target. Recovery uses the one observed holder's host, process ID and time. H4 publication asks the acquired handle about ownership. The exact handle identity test is outside this snapshot.

### I5 Client and pending work
The environment takes the one cached client and one registry connection per canonical origin or creates each on first use. Other commands can construct independent clients. A client selects its sole active sign-in by marker identity and its sole pending refresh regardless of the joining caller's pair. Browser callbacks use the first state, error and code parameters. Organization approval accepts any matching organization name.

## Together

### T1 Collection changes
Equal proposals in O8 and O9, including absence to absence, compare without H4 through O4. Changing proposals and O10 share H4 across all slots and hold it from before reload through O11 or O12 and release. A later cooperating attempt waits, recovers under O6 or fails busy. Once admitted it reads then-current hosts. Lock verification and rename or removal are separate operations. O14 releases between attempts.

### T2 Work under the slot lock
O13 groups O23, O24, O28 and O34 on H5 for the same registry and home. A later admitted renewal reads again. A later refusal compares the supplied pair. Other keys can proceed, sharing H4 only when probing or changing. H5 takeover uses its own age rule. The code passes no H5 ownership check to O11 or O12.

### T3 Reads before protection
O15–O18, O21–O23, O25–O28 and O31–O35 can read before a later lock. O7 releases before remote work. O27's revocation and final removal run outside H5. O15–O17 can publish while another client exchanges a refresh secret. O28 releases H5 before logout continues. O10 follows an earlier failed read with a fresh decision.

### T4 Unlocked work
O1–O4 and O20 acquire neither lock themselves. O20 can run under H5 held by O23 or O28. O19 uses only its own memory. O53–O56 include direct test reads, writes, lock substitutions or tree removal outside normal protection. Public discovery does not obtain a credential. No whole-collection version comparison accompanies O11 or O12.

### T5 Repeated starts
A second O15 or O16 on one client gets busy until the matching marker is released. Different clients can both start. Concurrent O23 calls on one client share the first outcome, including errors. O28 does not join that result. Repeated O27 calls retain separate expectations. Repeated equal proposals use O4 even when a writer holds H4.

### T6 Indirect work
O18, O29–O32 and O35 can reach account changes through O21–O28. O36–O52 can reach O23 or O34 through O32–O33, including parallel listing, notice reads, diagnostics and previews. No command-wide credential lock spans these requests. A late answer uses the pair captured for its own request. Project edits, cache updates, remote effects and local credential changes have separate completion points.

## Relied on

### R1 Lock service
The imports and settings in src/lib/files.ts and src/lib/git-host.ts select @openclaw/fs-safe 0.26.13 on all platforms. O5–O6 request synchronous exclusive acquisition, unchanged-only stale removal, handle verification and release. O13 requests asynchronous exclusion through completion with separate recovery settings. No dependency implementation or independent documentation was present for the exact exclusion, identity, retry or release guarantees. Neither API is invoked for O4 or direct fixture writes. The application assumes other persistent writers use the same targets and protocol. No such promise for outside writers was found.

### R2 Local storage and permissions
The Node runtime requirement in package.json and the calls in src/lib/files.ts and src/lib/git-host.ts are the available sources. O2 and O11–O12 rely on filesystem reads, exclusive creation, ordered synchronous calls, same-directory rename and forced removal. Windows uses fs-safe private creation and skips directory sync. Other platforms request Unix modes and sync the directory after rename only. Neither branch verifies existing credential permissions on read. No platform contract for atomic visibility, crash persistence, shared mounts, path aliases or unrelated writes was included.

### R3 Time and process information
O5–O7 and O13 rely on Node host names, process probes, timestamps and uptime. O5 and O14 use elapsed time for budgets. O15–O16 and O20–O28 use runtime timers and a client clock defaulting to wall time, replaceable by library callers. The settings in src/lib/files.ts and src/lib/git-host.ts give the thresholds. No independent promise of clock agreement, unique host names, process ID lifetime or maximum suspension time was found.

### R4 Parsing and identity
package-lock.json selects yaml 2.9.1. O2 and O11 rely on its parsing and serialization of maps and values, with parser logging set to error on the credential read. O53–O54 use default parsing. I2 depends on Node URL normalization, I4 on SHA-256 of the key, O11 on random UUIDs and O15 on random bytes and the browser returning state. No implementation or documentation of duplicate handling, generated value uniqueness or platform variation was included.

### R5 Runtime and callers
The exported interfaces in src/lib/git-host.ts and package.json require a caller-provided store with a read and synchronous conditional replacement. Malformed cleanup, probing and refresh locking are optional. O8–O9 accept caller-supplied values without tracking where they came from. O15–O17 and O23 rely on synchronous execution between asynchronous turns within one client. Other processes do not share those markers. O19 supplies its own memory behavior. O33 may be supplied an independent token or handler. No external caller implementation or assurance that all callers retain unchanged expectations was found.

### R6 Registry
The client protocols in src/lib/git-host.ts and src/lib/environment/registry.ts define the replies consumed by O15–O28 and O32–O52. The client uses returned lifetimes, token rotations, account identity, refusal codes and revocation status. Its account and package endpoints apply different refusal lists. Browser and device exchanges require account confirmation, renewals do not. The transport can be supplied by a caller. No server-side promise about when a grant changes, whether a timed-out request completed or what other devices do was found.

## Where read

Paths below are relative to the supplied snapshot. G denotes src/lib/git-host.ts, F denotes src/lib/files.ts, E denotes src/commands/environment.ts and P denotes src/lib/environment/registry.ts.

- H1, O1, I1 — src/commands/home.ts 21–40, 74–83, src/commands/auth-target.ts 10–25, E 80–101, 305–335, 387–389, 551–564, src/lib/environment/requests.ts 294–302, src/lib/environment/registries.ts 14–49, src/commands/publish.ts 143–154.
- H2, H3, O2, I2, I3 — G 186–198, 289–359, 397–416, 817–821, 1016–1025, 1146–1181, src/lib/instance.ts 18–32, 84–110.
- H4, O5, O6 — F 76–92, 246–306, 404–436, G 316–322, 383–394.
- H5, O13 — G 224–287, 418–428, 971–975.
- H6, I5 — G 434–476, 499–542, 566–585, 643–649, 686–705, 793–840, 893–914, 1003–1010, E 314–316, 514–545, P 449–462.
- O3, O4 — G 289–293, 397–401, 535–537, 845–847.
- O7 — G 417, 806, 1021.
- O8, O9, O10 — G 323–377, 383–417.
- O11, O12 — G 363–376, F 367–372, 404–436.
- O14 — G 229–251, 977–996.
- O15 — G 34–35, 549–659, 893–914, 1272–1285.
- O16 — G 666–775, 893–914.
- O17 — G 616–626, 734–744, 918–934, 1169–1181, 1245–1270.
- O18, O19 — src/commands/login.ts 17–146, G 788–841.
- O20 — G 37–86, 521–531, 1068–1140, 1201–1243.
- O21, O22 — G 499, 850–852, 939–969, 1169–1172, 1201–1229.
- O23 — G 31–32, 998–1044, 1231–1243.
- O24, O34 — G 887–889, 1027–1031, 1046–1066, E 495–510, P 342–349.
- O25, O26 — G 862–875.
- O27, O28, O29 — G 788–841, 981–996, 1038–1044.
- O30 — src/commands/logout.ts 14–36.
- O31 — src/commands/whoami.ts 16–40.
- O32, O33 — E 493–523, 534–556, P 230–245, 270–355.
- O35 — E 397–409, 431–454.
- O36 — src/commands/search.ts 13–32, P 465–481, src/lib/environment/builtins.ts 407–411.
- O37, O38, O39, O40 — P 359–388, src/lib/environment/builtins.ts 383–406, src/lib/environment/resolve.ts 229–240, 323, src/lib/environment/install.ts 278–296, 399, 514.
- O41 — src/commands/settle.ts 390–510, src/commands/versions.ts 115–130, src/lib/environment/resolve.ts 229–240, 323.
- O42 — src/commands/add.ts 28–31, 98–100, src/commands/settle.ts 480–482.
- O43 — src/commands/remove.ts 12–43, src/commands/add.ts 28–31.
- O44 — src/commands/update.ts 49, src/commands/settle.ts 390–409.
- O45 — src/commands/install.ts 24, src/commands/settle.ts 390–444, 513–552, E 559–564, src/lib/environment/install.ts 278–296, 514.
- O46 — src/commands/list.ts 65–119.
- O47 — src/commands/versions.ts 61–113.
- O48, O49 — P 425–463.
- O50, O51, O52 — src/commands/publish.ts 108–240, P 390–419.
- O53, O54 — src/testing/earlier-home.test.ts 14–27.
- O55 — src/registry-purpose.integration.test.ts 340–352.
- O56 — src/credential-writes.integration.test.ts 16–62, 89–159, 174–227, src/credential-refresh.integration.test.ts 104–151, src/package-commands-fixture.test.ts 288.
- I4 — G 257–287, 418–425, F 257–305.
- T1 — G 363–417, 981–996, F 278–305, 404–436.
- T2 — G 418–426, 814–826, 1012–1065.
- T3 — G 793–840, 867–909, 939–968, 1012–1025.
- T4 — G 323–359, 397–400, P 280–289, src/commands/login.ts 29–39, src/testing/earlier-home.test.ts 15–27, src/registry-purpose.integration.test.ts 340–352.
- T5 — G 398–405, 793–840, 893–914, 1003–1010.
- T6 — src/cli.ts 9–27, E 401–408, 495–545, P 297–349, 429–445, src/commands/list.ts 88–119, src/commands/settle.ts 413–432.
- R1 — F 13–15, 246–306, G 20–22, 257–287, 418–427, package-lock.json 32–40.
- R2 — package.json 83–98, F 76–92, 404–436, G 323–377.
- R3 — F 246–305, G 224–287, 521–532, 606, 686–725, 981–1025, 1068–1139.
- R4 — package-lock.json 1868–1872, G 13–23, 331–348, 375, 421, 567–569, F 407–413, src/lib/instance.ts 84–110.
- R5 — package.json 19–54, G 188–222, 434–453, 893–934, 973–1010, P 239–245, src/commands/login.ts 29–39.
- R6 — G 650–655, 670–680, 723–762, 828–839, 918–923, 947–957, 1022–1044, 1174–1243, P 325–355.

### Limits of the reading
I could not follow the installed lock, private-creation or YAML libraries, runtime and operating-system internals, or a deployed registry and external client implementations from this snapshot. I searched application paths and credential-specific test setup, without tracing every test scenario, arbitrary user-directed filesystem operations against coincident paths or activity outside the project. I did not search project history, other guard material or the network. I did not run the application or tests.
