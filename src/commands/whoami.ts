// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex whoami [--registry <url>]` (cli-12, DR-272): the account at this
// folder's registry, or at the registry named: its name as cli-22 names
// it, and `@<login>` as its account API answers or `signed out`. No
// secret is printed.

import { authTarget } from "./auth-target.js";
import { HostError } from "../lib/git-host.js";
import { clientOf, credentialsOf, homeDir, hostCause, readHome, registryName } from "./home.js";
import { options, Refusal, type Command } from "./run.js";

/** The registry's line: its name and the login its account API names,
 * or signed out; a registry that cannot say leaves its cause. */
async function registryLine(dir: string, origin: string): Promise<{ row: string[]; cause?: string }> {
  const name = await registryName(dir, origin);
  const client = clientOf(origin, credentialsOf(dir, origin));
  let held: boolean;
  try { held = await client.signedIn(); }
  catch (error) { return { row: ["Registry", name, "sign-in unreadable"], cause: `your sign-in at ${name} cannot be read: ${(error as Error).message} — spex logout, then spex login` }; }
  if (!held) return { row: ["Registry", name, "signed out"] };
  try {
    return { row: ["Registry", name, `@${(await client.me()).login}`] };
  } catch (error) {
    // A sign-in the registry refused is gone: signed out.
    if (error instanceof HostError && error.kind === "reauth") return { row: ["Registry", name, "signed out"] };
    if (!(await client.signedIn().catch(() => true))) return { row: ["Registry", name, "signed out"] };
    return { row: ["Registry", name, "signed in"], cause: hostCause(error, name) };
  }
}

export const whoami: Command = async (args) => {
  const values = options("whoami", args, { registry: { type: "string" } });
  const dir = homeDir();
  readHome(dir);
  const { row, cause } = await registryLine(dir, authTarget(values.registry));
  console.log(row.join("  "));
  if (cause !== undefined) throw new Refusal(cause);
};
