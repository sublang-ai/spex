// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

// `spex remove <org>/<pkg>`, or `spex rm` (cli-3, environments-65): take
// the package out of `spex.yaml`, resolve, install and export what
// remains, and print each package removed. Leave an edited spec in
// `specs/` as the project's own and report it as edited, as `spex list`
// does (environments-41, DR-174). Refuse an unrequested package before
// any write. Remove a built-in request like any other (DR-165).

import { isPackageName, packageNameRefusal } from "../lib/environment/index.js";
import { settleAndTell } from "./add.js";
import { Environment } from "./environment.js";
import { parsed, Refusal, type Command } from "./run.js";

export const remove: Command = async (args) => {
  const { positionals } = parsed("remove", args, {}, { min: 1, max: 1 });
  const [name, version] = positionals[0]!.split("@", 2);
  if (!isPackageName(name)) throw new Refusal(packageNameRefusal(positionals[0]!));
  if (version !== undefined) throw new Refusal(`remove takes no version — spex remove ${name}`);

  const env = new Environment();
  const read = env.readRequests();
  if (!read) throw new Refusal(`no spex.yaml in ${env.root} — spex add <org>/<pkg>`);
  env.readLock();
  if (!Object.hasOwn(read.requests.packages, name)) throw new Refusal(`${name} is not in spex.yaml — spex list shows what is added`);
  await settleAndTell(env, { prior: read, name, request: null });
};
