<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# posix-file-publication: Publishing a File on POSIX

## Intent

This package describes what concurrent callers can observe when one claims a name or publishes a prepared file under POSIX.1-2024.

## External Behavior

- Names are single components in one stable directory on a conforming file system. Across file systems, `rename` can fail with `EXDEV` [[4]].
- A staged file is a regular file distinct from any file at the destination.
- The visibility guarantees apply to the live file system. A crash before the cache reaches storage can leave only part of a rename on disk. The destination can even name the staged file while earlier writes to it are missing [[1]].

### posix-file-publication-1

When callers use `open(name, O_WRONLY | O_CREAT | O_EXCL, mode)` with no other cause of failure, the file system shall test and claim the name in one atomic operation [[2]] [[3]]:

| Entry at that operation | Result |
| --- | --- |
| Absent | Create a regular file and return an open descriptor. The claim does not include subsequent writes. |
| Present, even a dangling symbolic link | Fail with `EEXIST`, leaving the entry in place. |

### posix-file-publication-2

When `rename(staged, destination)` succeeds, the file system shall remove the staging name and give the staged file the destination name in one atomic directory operation [[3]] [[4]]:

| Destination at that operation | What a lookup can observe |
| --- | --- |
| Absent | Absence before publication and the staged file afterwards. |
| Another regular file | Either file throughout replacement, with no gap. The operation does not compare the destination with the result of an earlier lookup. |
| Symbolic link | The staged file replaces the link itself without following it. |

### posix-file-publication-3

While a process has the old file open, when replacement removes its last link, the file system shall defer deletion of the old file's contents until all open references close [[4]].

### posix-file-publication-4

When `rename(staged, destination)` fails for a reason other than `EIO`, the operation shall leave any existing destination file unchanged [[4]].

## Verification

### posix-file-publication-5

When two processes race to create the same absent name exclusively with no intervening removal or unrelated error, the integration test shall observe one descriptor and one `EEXIST` [[posix-file-publication-1](#posix-file-publication-1)].

### posix-file-publication-6

When a process attempts exclusive creation at a dangling symbolic link, the integration test shall observe `EEXIST` with the link intact and its target still absent [[posix-file-publication-1](#posix-file-publication-1)].

### posix-file-publication-7

When a writer attempts to rename a prepared file in a private test directory, the integration test shall check these outcomes using the directory entries and open descriptors:

| Setup | Assertion |
| --- | --- |
| No destination | The staging name disappears and the destination identifies the staged file [[posix-file-publication-2](#posix-file-publication-2)]. |
| A second writer replaced the inspected file before the rename | The prepared file replaces that writer's file [[posix-file-publication-2](#posix-file-publication-2)]. |
| Destination is a symbolic link to another file | The destination becomes the staged file and the other file is unchanged [[posix-file-publication-2](#posix-file-publication-2)]. |
| A reader holds the old file open by its only name | The descriptor still reads the old bytes [[posix-file-publication-3](#posix-file-publication-3)] and a fresh open reads the new bytes [[posix-file-publication-2](#posix-file-publication-2)]. |
| Staging name removed before the call | The missing source causes failure and the destination retains its identity and bytes [[posix-file-publication-4](#posix-file-publication-4)]. |

### posix-file-publication-8

While a writer repeatedly renames freshly prepared copies of two distinct versions over an existing destination, when a reader repeatedly opens that name, the integration test shall observe only complete versions and no missing name [[posix-file-publication-2](#posix-file-publication-2)].

## References

[1]: https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap04.html#tag_04_11 "POSIX.1-2024, 4.11 File System Cache"
[2]: https://pubs.opengroup.org/onlinepubs/9799919799/functions/open.html "POSIX.1-2024, open, O_CREAT and O_EXCL"
[3]: https://pubs.opengroup.org/onlinepubs/9799919799/basedefs/V1_chap04.html#tag_04_04 "POSIX.1-2024, 4.4 Directory Operations"
[4]: https://pubs.opengroup.org/onlinepubs/9799919799/functions/rename.html "POSIX.1-2024, rename"
