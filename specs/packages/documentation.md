<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# documentation: User Documentation

## Intent

Readers can follow the README and guides from the revision they are using ([DR-263](../decisions/263-documentation-follows-the-source.md)).

## External Behavior

### documentation-1

The README and guides shall describe the behavior of their own revision, including the commands, prerequisites and expected results.

### documentation-2

When a pull request changes documented behavior, it shall update the affected documentation in the same pull request.

### documentation-3

Where a documented workflow depends on functionality missing from the default release, its entry point shall identify that dependency and direct readers to a compatible build before setup.

### documentation-4

The upgrade guide shall explain how to migrate from earlier releases.

## Verification

### documentation-5

When reviewing a pull request, the reviewer shall check the affected workflows against the proposed revision:

- Compare the documented commands, prerequisites and results with that revision [[documentation-1](#documentation-1)].
- Check that the change includes all affected instructions and examples [[documentation-2](#documentation-2)].
- For unreleased functionality, follow the setup notice to a build that supports the workflow [[documentation-3](#documentation-3)].
- For a change requiring migration, check the steps in the upgrade guide [[documentation-4](#documentation-4)].
