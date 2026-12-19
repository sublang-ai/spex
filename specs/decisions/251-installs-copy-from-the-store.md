<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-251: Installs Copy from the Store

## Status

Accepted (2026-11-25); revised (2026-12-18).
Amends [DR-104](104-spec-package-format-and-client-environments.md), [DR-165](165-one-package-manager-hosted-by-the-cli-and-the-app.md).
Amended by [DR-266](266-spec-package-format-3.md).

## Context

Hard links share bytes and permissions.
An edit through one link could change every environment and the cache, and identical content could not be installed with two modes from one stored file.
On Windows the read-only mark is shared too, so clearing it to delete an installed file also makes the cache writable.

A cache of verified bytes still lets the built-in package install offline from its seed, an update fetch only missing files and an environment rebuild from local content.

## Decision

Write each distinct file once, under its digest at `store/<sha256>` under the home.
The lock records executability per path.
Install independent writable copies, `0755` for an executable and `0644` otherwise, regardless of the umask.

Verify fetched bytes before storing them and hash the bytes again as they are copied to the staged tree [[1]].
The store writes files read-only as a precaution.
If either check fails, name the file and fail the install with the old tree intact.
Remove a corrupt stored file so the next install fetches it again.

### Existing installations and collection

- Removal clears read-only marks as needed on Windows and follows no links.
- The install record uses format 3 under [DR-266](266-spec-package-format-3.md).
  A record in an earlier format cannot establish a current installation.
  Keep the old tree intact until the next successful install replaces it whole.
- Where the store lacks a digest, an install can reuse a verified copy from `store/x/<sha256>`.
- Collection retains files selected by any known environment’s lock, even a stale lock or one whose folder is absent.
  Before removing `store/x/`, it adopts missing selected files after verification.
  A digest mismatch discards that copy.
  An I/O failure during adoption leaves it for a later collection and is reported.

## Consequences

An edit or removal in one installed tree leaves the cache and other environments untouched.
Even so, `.spex/` is generated.
An install checks the install record and the presence of files, so an edit can persist until the lock changes or the tree is deleted and installed again.

## References

[1]: https://docs.npmjs.com/cli/v11/commands/npm-cache "npm cache: data verified for integrity on insertion and extraction"
