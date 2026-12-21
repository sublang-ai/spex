<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# documentation: User Documentation

## Intent

Readers can follow the README and guides from the revision they are using ([DR-263](../decisions/263-documentation-follows-the-source.md)).

## External Behavior

### documentation-1

The README and guides shall describe the commands, prerequisites and expected results of their own revision.

### documentation-2

When a pull request changes documented behavior, it shall update the affected documentation in the same pull request.

### documentation-3

Where a workflow needs functionality missing from the default release, its entry point shall explain how to get a compatible CLI before setup, giving the install command for a published version where available and identifying the steps that still need a source build.

### documentation-4

The upgrade guide shall explain how to migrate from earlier releases, including which package sources remain usable, how to republish a converted folder [[cli-24](cli.md#cli-24)] and when a team must upgrade together to share requests and locks [[cli-25](cli.md#cli-25)].

### documentation-6

The README shall link its package search [[cli-7](cli.md#cli-7)] and add [[cli-2](cli.md#cli-2)] examples to the package guide.

## Verification

### documentation-5

When reviewing a pull request, the reviewer shall check the affected workflows against the proposed revision:

- Compare the documented commands, prerequisites and results with that revision [[documentation-1](#documentation-1)].
- Check that the change includes all affected instructions and examples [[documentation-2](#documentation-2)].
- For package setup, follow the README link and try search, add and list with the documented installation [[documentation-1](#documentation-1)], checking that the README examples link to the guide [[documentation-6](#documentation-6)].
- For functionality missing from the default release, check the installed version and follow the setup notice to a compatible build [[documentation-3](#documentation-3)].
- For a change requiring migration, check the steps in the upgrade guide [[documentation-4](#documentation-4)]. For package formats, test an earlier client against the registry and upgraded project files, then convert, review and republish at a new version and install from a fresh project.
