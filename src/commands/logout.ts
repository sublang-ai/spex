// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex logout [--registry <url> | --space <url>]` (cli-11, git-host-31, DR-216): revoke this computer's sign-in for one purpose alone — this
// folder's registry for its packages by default, or the registry or
// Space named — and, for a Space, in the turn its pair is removed, mark
// its entry signed out in `home.yaml`, keeping the entry and every other
// Space's. What the credential slot holds decides, not `home.yaml`: a
// login stopped before it recorded its Space leaves a pair there. Report
// whether the service confirmed revocation.

import { authTarget } from "./auth-target.js";
import { FileBusyError } from "../lib/files.js";
import { CredentialChanged } from "../lib/git-host.js";
import { instanceAt, readHomeFile, updateHomeFile, withSignOut } from "../lib/home-file.js";
import { clientOf, credentialsOf, homeDir, hostCause, hostOf, nameOf, readHome, registryName, signedIn } from "./home.js";
import { options, Refusal, type Command } from "./run.js";

export const logout: Command = async (args) => {
  const values = options("logout", args, { space: { type: "string" }, registry: { type: "string" } });
  const dir = homeDir();
  const home = readHome(dir);
  const { target, scope } = authTarget(home, values);
  const entry = scope === "space" && home ? instanceAt(home, target.origin) : undefined;
  const name = scope === "space" ? nameOf(target) : await registryName(dir, target.origin);

  const client = clientOf(target.origin, credentialsOf(dir, target.origin, scope), undefined, scope);
  let marked = false;
  let markFailure = "";
  let result;
  try {
    // The pair's removal and the Space entry's mark are one step (git-host-31).
    result = await client.signOutWithResult(() => {
      if (scope !== "space") return;
      try {
        // A login may have recorded its account since `home` was read.
        const now = readHomeFile(dir);
        if (!now || !signedIn(instanceAt(now, target.origin))) return;
        updateHomeFile(dir, (current) => withSignOut(current, target.origin));
        marked = true;
      } catch (error) {
        const cause = error instanceof FileBusyError ? `${error.file} is busy — wait for the other writer to finish, then` : `${(error as Error).message} —`;
        markFailure = `home.yaml was not updated: ${cause} spex logout again`;
      }
    });
  } catch (error) {
    if (error instanceof CredentialChanged) throw new Refusal(`your sign-in at ${name} changed meanwhile — spex logout again`);
    throw new Refusal(`not signed out at ${name}: ${hostCause(error, name, "spex logout again", scope)}`);
  }
  if (result === "absent") {
    if (markFailure) throw new Refusal(`signed out on this computer at ${name}, but ${markFailure}`);
    if (scope === "space" && !entry && !marked) throw new Refusal(`Space ${hostOf(target.origin)} is not listed in this home — check the address and SPEX_HOME`);
    console.log(marked ? `Signed out on this computer at ${name}. No stored sign-in to revoke.` : `Already signed out at ${name}.`);
    return;
  }
  if (result !== "revoked") {
    const devices = `${target.origin}/account/devices${scope === "registry" ? "?scope=registry" : ""}`;
    throw new Refusal(`signed out on this computer, but ${name} did not confirm revocation — sign out this device at ${devices}${markFailure ? ". " + markFailure : ""}`);
  }
  if (markFailure) throw new Refusal(`signed out at ${name}, but ${markFailure}`);
  console.log(`Signed out at ${name}.`);
};
