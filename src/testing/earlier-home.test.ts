// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// What an earlier version left in a home where it signed in to a Space:
// a credential under the Space's bare origin and an entry in
// `home.yaml`. This version writes neither (DR-272).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse, stringify } from "yaml";

import { credentialsPath, type StoredCredential } from "../lib/git-host.js";

/** Store a Space's pair beside whatever the credential file holds. */
export function storeSpaceSignIn(home: string, origin: string, pair: StoredCredential): void {
  const file = credentialsPath(home);
  const hosts = existsSync(file) ? (parse(readFileSync(file, "utf8")) as { hosts: Record<string, unknown> }).hosts : {};
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, stringify({ format: 1, hosts: { ...hosts, [origin]: { ...pair } } }), { mode: 0o600 });
}

/** The Space's pair as the credential file holds it, null where none is. */
export function spaceSignIn(home: string, origin: string): StoredCredential | null {
  const file = credentialsPath(home);
  if (!existsSync(file)) return null;
  return (parse(readFileSync(file, "utf8")) as { hosts: Record<string, StoredCredential> }).hosts[origin] ?? null;
}

/** `home.yaml` listing a Space signed in to as @reader, in the format an
 * earlier version wrote: 3 once the Space had reported its Git address. */
export function writeSpaceHome(home: string, origin: string, format: 2 | 3 = 3): string {
  const text = `# kept as it stands
format: ${format}
device: 00000000-0000-4000-8000-000000000000
origin: ${origin}
instances:
  - origin: ${origin}
    clientId: spex
    account: {id: person, login: reader, displayName: Reader}
    displayName: Space${format === 3 ? "\n    gitOrigin: https://git.example" : ""}
own: reader
folders: []
`;
  mkdirSync(home, { recursive: true });
  writeFileSync(join(home, "home.yaml"), text);
  return text;
}
