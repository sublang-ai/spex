<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# IR-000: SPDX Headers

## Status

Pending

## Intent

Apply [[licensing-1](../packages/licensing.md#licensing-1)], [[licensing-2](../packages/licensing.md#licensing-2)], [[licensing-5](../packages/licensing.md#licensing-5)] to in-scope files, using the project's own header format [[licensing-9](../packages/licensing.md#licensing-9)].

## Deliverables

- [ ] `licensing-9` of [`packages/licensing.md`](../packages/licensing.md) names the project's copyright holder and, if applicable, its license
- [ ] Add SPDX headers to in-scope files missing them

## Tasks

1. Identify the project's license files [[licensing-7](../packages/licensing.md#licensing-7)] and the files in scope [[licensing-6](../packages/licensing.md#licensing-6)].

2. Confirm the copyright holder in `licensing-9`. If the project has a license, confirm its SPDX identifier with the owner when unclear. Otherwise leave `<license>` unresolved. Never infer the project's license from a template header.

3. Add the required SPDX lines to each file's first comment block after any shebang. Use the file's native comment syntax and omit the license line for project files without a license.

## Verification

- No placeholder appears in a file header.
- [[licensing-3](../packages/licensing.md#licensing-3)], [[licensing-4](../packages/licensing.md#licensing-4)] pass on all in-scope files.
