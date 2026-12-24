<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# git-host: The Sign-In Client

## Intent

The shared client signs in to a package registry, reads the account and keeps its credential current for the command line and its library consumers.
Each origin supplies its own account and grants.

## External Behavior

### Sign-In

#### git-host-1

When the library creates `home.yaml` [[storage-2](storage.md#storage-2)], it shall record there, as the origin the home is created with, the origin of a nonempty `SPEX_HOST_URL` environment variable at that one moment, else `https://spex.sublang.ai` ([DR-127](../decisions/127-a-home-signed-in-to-several-instances.md)):

- the recorded origin is read from `home.yaml` on every start; the variable changes an existing home's never;
- a variable holding a URL the origin rule refuses [[storage-2](storage.md#storage-2)] refuses creating the home naming the variable, writing no `home.yaml`.

#### git-host-40

When a caller starts a device sign-in, the shared client shall send the device label and public client ID `spex` to the registry's origin, return its user code, verification URI, expiry and poll interval, and poll the token endpoint [[git-host-31](#git-host-31)]:

- it prefers the verification URI completed with the user code when provided, uses the specified interval and backs off on slow-down;
- the pair is stored only after a token and the corresponding account have been read and the starting pair is still current [[storage-66](storage.md#storage-66)]; denial, expiry or cancellation stores nothing.

### Registry purpose

#### git-host-31

The shared sign-in client shall name the `registry` scope in each authorization, device, token, refresh and revoke request and keep each credential in the registry slot of its canonical origin [[storage-19](storage.md#storage-19)] ([DR-216](../decisions/216-registry-and-space-accounts-stay-apart.md), [DR-272](../decisions/272-accounts-are-registry-accounts.md)):

- sign-in reads its account through the registry account API and changes no entry of `home.yaml`;
- an unexpected or malformed device, token or account reply retains its HTTP status for diagnosis and does not invalidate a stored credential;
- HTTP 429 and server failures use their status even with an absent or malformed error body, preserve the stored pair and retain the rate limit's `Retry-After` hold; HTTP 501 without an `internal_error` or `provider_unavailable` service error remains an unexpected reply identifying an unsupported endpoint;
- sign-out sends nothing while the credential file's lock cannot be taken [[storage-69](storage.md#storage-69)], and fails with the credential unchanged. Once revocation was asked, it tries the removal for 20 seconds, then fails saying that the sign-in is still on this computer;
- sign-out otherwise removes the local credential even when revocation fails and reports confirmed revocation to callers requesting the outcome only on a final HTTP 204 from the revoke endpoint;
- an entry keyed by the origin alone, as an earlier version stored for a Space, is never read as the registry's credential, sent, refreshed or removed;
- refresh, refusal and sign-out use the complete pair that the call used [[storage-66](storage.md#storage-66)], including when a caller reports a refusal.

#### git-host-43

When a call or sign-out needs a pair stored in the home refreshed, the shared client shall send a refresh secret only while holding that credential's refresh lock [[storage-71](storage.md#storage-71)], and only the secret the credential holds when read under the lock ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

- where the pair is still the one the caller read, the client refreshes it and stores the new pair before releasing the lock [[storage-66](storage.md#storage-66)];
- where another pair stands, a call uses it, first refreshing it if its access secret expires within a minute, while a sign-out sends no refresh and leaves that pair stored [[storage-66](storage.md#storage-66)];
- where no pair stands, nothing is sent and a call ends as signed out;
- nothing is sent while the credential file's lock cannot be taken [[storage-69](storage.md#storage-69)], and the call fails with the credential unchanged;
- a new pair that cannot be stored because another process holds the credential file's lock is tried again for 20 seconds, after which a call fails saying that the renewed sign-in could not be saved, while a sign-out asks revocation with the new access secret and removes the pair it read [[git-host-31](#git-host-31)];
- a rate limit is waited out before the refresh lock is taken, and a refresh without an answer is abandoned after 30 seconds;
- a call that cannot take the refresh lock fails with the credential unchanged, while a sign-out that gets no new pair still attempts revocation and removal with the pair it read [[git-host-31](#git-host-31)].

#### git-host-44

When a service refuses a call's access secret with an answer that signs the device out, the shared client shall remove the pair that call used only while holding the credential's refresh lock [[storage-71](storage.md#storage-71)], so a pair stored by a refresh already in progress stays [[storage-66](storage.md#storage-66)] ([DR-111](../decisions/111-the-core-coordinates-as-git-does.md)):

- a call whose pair was replaced meanwhile fails as changed, leaving the device signed in;
- a call that cannot take the lock fails with the credential unchanged.

## Verification

#### git-host-32

When a real shared-client integration runs against an HTTP service fixture at one origin, it shall verify the following account behavior:

- Each auth request carries the registry scope, and sign-in asks only the registry's account API [[git-host-31](#git-host-31)].
- An entry an earlier version stored for a Space at that origin signs no one in, is never sent and stands unchanged after a sign-in, refresh, refusal and sign-out [[git-host-31](#git-host-31)].
- Unexpected account and refresh replies preserve the pair. Only a confirmed revoke, including one after refresh, reports remote sign-out [[git-host-31](#git-host-31)].
- HTML and empty HTTP 429 and server failures preserve the pair and status, rate limits hold subsequent requests for `Retry-After`, and device polling recovers after a temporary server failure; an HTML HTTP 501 remains an unexpected reply [[git-host-31](#git-host-31)] [[git-host-40](#git-host-40)].
- Through the device endpoint, approval returns the account and stores its pair, while denial or expiry stores nothing [[git-host-40](#git-host-40)].

#### git-host-42

When the shared client creates a new home through the package in a scratch directory and reopens it with another origin configured, the integration suite shall verify that the creation origin comes from the valid setting or the default and remains unchanged on reopening [[git-host-1](#git-host-1)].

#### git-host-45

When real processes sharing a scratch home call an HTTP service fixture that retires a pair on refresh and revokes the device if a refresh secret is used twice, the integration suite shall verify:

- several calls starting together with an expired pair all succeed after one refresh request, with the device unrevoked and the resulting pair stored [[git-host-43](#git-host-43)];
- a call that waited for the lock and finds another pair expiring within a minute refreshes that pair once and succeeds [[git-host-43](#git-host-43)];
- while a sign-out that refreshed awaits its revocation answer, another process's call uses the pair that refresh stored without a refresh request [[git-host-43](#git-host-43)];
- while one process awaits its refresh answer, another process's sign-out sends no second refresh and leaves the resulting pair stored [[git-host-43](#git-host-43)];
- a pair removed while a call waits for the lock ends that call as signed out without a refresh request [[git-host-43](#git-host-43)];
- while another running process holds the credential file's lock, a call that needs a refresh and a sign-out fail with no request sent and the pair unchanged [[git-host-43](#git-host-43)] [[git-host-31](#git-host-31)];
- a refresh answered while that lock is held stores its pair once the lock is free, three seconds later, after one refresh request, while a lock kept ends the call, and a sign-out already answered, after 20 seconds with what could not be stored named, and one kept only until a sign-out's own refresh gives up leaves the device revoked with the new access secret and no pair stored [[git-host-43](#git-host-43)] [[git-host-31](#git-host-31)];
- a call waiting out a rate limit leaves the lock free, and an unanswered refresh releases it with the pair unchanged [[git-host-43](#git-host-43)];
- while one process awaits its refresh answer, another process's call refused for the retired access secret fails as changed and leaves the resulting pair stored [[git-host-44](#git-host-44)];
- with a separate home for each operation and another running process having just taken each lock, operations started together end after one shared wait: a call that needs a refresh and a refused call fail with the pair unchanged, and a sign-out that needs a refresh still attempts revocation and removes the pair [[git-host-43](#git-host-43)] [[git-host-44](#git-host-44)].
