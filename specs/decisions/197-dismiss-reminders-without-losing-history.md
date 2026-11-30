<!-- SPDX-License-Identifier: Apache-2.0 -->
<!-- SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai> -->

# DR-197: Dismiss Reminders Without Losing History

## Status

Accepted (2026-11-02).
Amends [DR-194](194-saved-work-is-a-choice-not-setup-debt.md).
Amended by [DR-214](214-project-navigation-and-contextual-recovery.md), [DR-254](254-sessions-are-a-manifest-and-a-replay-log.md).

## Context

The owner asked to distinguish active reminders from dismissed ones with consistent actions.
Acknowledging a folder reminder removes a reminder without recovering or deleting the saved work.
Keeping dismissed rows among active warnings makes the remaining count hard to understand.

## Decision

- Amends [DR-194](194-saved-work-is-a-choice-not-setup-debt.md) in optional-reminder acknowledgement.
- Use Dismiss for optional folder reminders; replace Not now and For later in the current interface.
- Active items remain visible, with standalone notices separated from Locate project files and its explanation.
- Move dismissed folder reminders into one collapsed Dismissed section with its own item count, excluded from the header warning count.
- A dismissed folder reminder retains its conversations and folder actions; Show again restores it to the active list and warning count.
- An ordinary visit to Files & history ([DR-214](214-project-navigation-and-contextual-recovery.md)) starts with Dismissed collapsed.
- Dismissal is a preference of the core's own home, surviving restart without modifying source files, recovering a conversation or changing execution restrictions.
- No diagnostic offers dismissal; blocking and other diagnostics remain visible.
- A failed dismissal remains visible with its error; a successful dismissal confirms preservation, and dismissed-only review remains reachable at zero.

## Consequences

The same action has the same name and visible destination across optional reminders.
Saved history remains available for later inspection or compatible recovery without repeatedly demanding attention.
