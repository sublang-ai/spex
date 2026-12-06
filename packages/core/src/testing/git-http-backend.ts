// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 SubLang International <https://sublang.ai>

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { signalProcessGroup } from "../process-tree.js";

/** The Git CGI processes owned by one fixture's HTTP server. */
export class GitHttpBackend {
  private readonly children = new Map<ChildProcessWithoutNullStreams, Promise<void>>();
  private closing?: Promise<void>;

  start(req: IncomingMessage, res: ServerResponse, env: NodeJS.ProcessEnv): ChildProcessWithoutNullStreams | undefined {
    if (this.closing || req.socket.destroyed) return;
    // Git starts http-backend, which can start receive-pack with the same pipes.
    const child = spawn("git", ["http-backend"], { env, stdio: "pipe", detached: process.platform !== "win32", windowsHide: true });
    const disconnected = () => {
      if (!res.writableFinished && !this.closing) this.stop(child);
    };
    this.children.set(child, new Promise<void>((resolve) => {
      child.once("close", () => {
        res.off("close", disconnected);
        this.children.delete(child);
        resolve();
      });
    }));
    res.once("close", disconnected);
    child.stdin.on("error", () => {}); // Git can exit before the end of the request.
    child.stderr.resume();
    req.pipe(child.stdin);
    return child;
  }

  close(server: Server): Promise<void> {
    if (!this.closing) {
      const closed = new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      });
      this.closing = Promise.all([closed, ...this.children.values()]).then(() => {});
      for (const child of this.children.keys()) this.stop(child);
    }
    return this.closing;
  }

  private stop(child: ChildProcessWithoutNullStreams): void {
    signalProcessGroup(child, "SIGKILL");
    child.stdin.destroy();
    child.stdout.destroy();
    child.stderr.destroy();
  }
}
