// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex logout [--registry <url>]` (cli-11, git-host-31, DR-272): revoke
// and remove this computer's sign-in at this folder's registry, or at the
// registry named, reporting whether the registry confirmed revocation.
// `home.yaml` and every other stored sign-in stay as they are.

import { authTarget } from "./auth-target.js";
import { CredentialChanged } from "../lib/git-host.js";
import { clientOf, credentialsOf, homeDir, hostCause, readHome, registryName } from "./home.js";
import { options, Refusal, type Command } from "./run.js";

export const logout: Command = async (args) => {
  const values = options("logout", args, { registry: { type: "string" } });
  const dir = homeDir();
  readHome(dir);
  const origin = authTarget(values.registry);
  const name = await registryName(dir, origin);

  let result;
  try {
    result = await clientOf(origin, credentialsOf(dir, origin)).signOutWithResult();
  } catch (error) {
    if (error instanceof CredentialChanged) throw new Refusal(`your sign-in at ${name} changed meanwhile — spex logout again`);
    throw new Refusal(`not signed out at ${name}: ${hostCause(error, name, "spex logout again")}`);
  }
  if (result === "absent") {
    console.log(`Already signed out at ${name}.`);
    return;
  }
  if (result !== "revoked") {
    throw new Refusal(`signed out on this computer, but ${name} did not confirm revocation — sign out this device at ${origin}/account/devices?scope=registry`);
  }
  console.log(`Signed out at ${name}.`);
};
