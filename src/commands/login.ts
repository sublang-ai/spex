// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex login [--registry <url>] [--force]` (cli-10, git-host-40,
// DR-271): sign this computer in by the device flow at this folder's
// registry, or at the registry named. The library's client keeps the app
// token in `local/credentials.yaml` (storage-19) and the command caches
// the registry's display name (cli-22); `home.yaml` stays as it is.

import { HostError, type CredentialStore, type DeviceSignIn, type HostAccount, type StoredCredential } from "../lib/git-host.js";
import { authTarget } from "./auth-target.js";
import { cacheRegistryName, clientOf, credentialsOf, describedRegistryName, homeDir, hostCause, readHome, registryName } from "./home.js";
import { Interrupted, options, Refusal, type Command } from "./run.js";

/** A sign-in that ended without an account, as one phrase ending in
 * what to do (cli-13). */
function signInCause(error: unknown, name: string, retry: string): string {
  if (!(error instanceof HostError) || error.cause === undefined || error.cause === "unreachable") return `not signed in: ${hostCause(error, name, retry)}`;
  switch (error.cause) {
    case "denied": return `not signed in: the code was denied at ${name} — ${retry}`;
    case "expired": return `not signed in: the code expired at ${name} — ${retry}`;
    case "stopped": return `not signed in: your sign-in at ${name} changed meanwhile — ${retry}`;
    default: return `not signed in: ${name} refused the sign-in${error.words ? ` (${error.words})` : error.code ? ` (${error.code})` : ""} — ${retry}`;
  }
}

/** A store holding one pair in memory alone, for a device revoked
 * through it without writing anything anywhere. */
function heldOnly(pair: StoredCredential): CredentialStore {
  let held: StoredCredential | null = pair;
  return {
    read: async () => held,
    replace: (expected, next) => {
      if (expected !== held && JSON.stringify(expected) !== JSON.stringify(held)) return false;
      held = next;
      return true;
    },
  };
}

export const login: Command = async (args, interrupt) => {
  const values = options("login", args, { registry: { type: "string" }, force: { type: "boolean" } });
  const dir = homeDir();
  readHome(dir);
  const origin = authTarget(values.registry);
  const command = values.registry === undefined ? "spex login" : `spex login --registry ${origin}`;
  let name = await registryName(dir, origin);

  const credentials = credentialsOf(dir, origin);
  let held: StoredCredential | null;
  try {
    held = await credentials.read();
  } catch (error) {
    throw new Refusal(`your sign-in at ${name} cannot be read: ${(error as Error).message} — spex logout, then spex login`);
  }
  if (held && values.force !== true) {
    try {
      const { login } = await clientOf(origin, credentials).me();
      console.log(`Already signed in at ${name} as @${login} — ${command} --force signs in again`);
      return;
    } catch (error) {
      // A sign-in the registry no longer accepts is gone: sign in anew.
      if ((await credentials.read().catch(() => held)) !== null) throw new Refusal(hostCause(error, name));
      held = null;
    }
  }

  // The pair the device flow's successful write replaced: it can change
  // before the flow starts.
  const client = clientOf(origin, {
    read: () => credentials.read(),
    replace(expected, next) {
      if (!credentials.replace(expected, next)) return false;
      held = expected;
      return true;
    },
  });
  // The registry's display name, read while the person approves; a
  // sign-in goes on where it does not answer.
  const described = describedRegistryName(origin);

  const retry = `${command}${values.force ? " --force" : ""} to try again`;
  let flow: DeviceSignIn | undefined;
  let stopped = false;
  // An interrupt ends the wait for the flow's start at once: no token
  // is stored before the flow ends, and a start answered late is
  // cancelled.
  let stop!: () => void;
  const stopping = new Promise<never>((_, reject) => { stop = () => reject(new Error("stopped")); });
  stopping.catch(() => undefined);
  const release = interrupt.hold(() => {
    stopped = true;
    flow?.cancel();
    stop();
  });
  let account: HostAccount;
  try {
    const starting = client.startDeviceSignIn();
    try {
      flow = await Promise.race([starting, stopping]);
    } catch (error) {
      if (stopped) {
        starting.then((late) => late.cancel(), () => undefined);
        throw new Interrupted("interrupted; nothing recorded");
      }
      throw new Refusal(signInCause(error, name, retry));
    }
    if (stopped) {
      flow.cancel();
    } else {
      console.log(`Sign in at ${name} with this code in your browser:`);
      console.log(`  URL:  ${flow.verificationUri}`);
      console.log(`  Code: ${flow.userCode}`);
      console.log(`Waiting for ${name} to confirm (Ctrl-C to stop)…`);
    }
    try {
      account = await flow.done;
    } catch (error) {
      if (stopped) throw new Interrupted("interrupted; nothing recorded");
      throw new Refusal(signInCause(error, name, retry));
    }
  } finally {
    release();
  }

  // The token is stored; an interrupt now stops the wait for the
  // display name alone.
  let skipName!: () => void;
  const nameSkipped = new Promise<null>((resolve) => { skipName = () => resolve(null); });
  const deferred = interrupt.hold(() => skipName());
  try {
    const displayName = await Promise.race([described, nameSkipped]);
    // A forced sign-in replaced the device's former token: that device
    // is revoked at the registry, so it lists this device once.
    if (held) await clientOf(origin, heldOnly(held)).signOut().catch(() => undefined);
    // The registry's own name, kept for every command naming it (cli-22).
    if (displayName !== null) {
      cacheRegistryName(dir, origin, displayName, true);
      name = displayName;
    }
    console.log(`Signed in at ${name} as @${account.login}.`);
    if (interrupt.requested) throw new Interrupted(`interrupted once signed in at ${name} as @${account.login}`);
  } finally {
    deferred();
  }
};
