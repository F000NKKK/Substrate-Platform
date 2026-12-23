/// <reference types="node" />
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { BranchInfo, FileChange, RemoteOp, RepoStatus } from "./gitApi";

const ui = vi.hoisted(() => ({ dialog: vi.fn(), notify: vi.fn(), report: vi.fn() }));
vi.mock("../../widgets/Dialog/Dialog", () => ({ showDialog: ui.dialog, confirmDialog: vi.fn(), promptDialog: vi.fn() }));
vi.mock("../../widgets/Notifications/Notifications", () => ({ notify: ui.notify }));
vi.mock("../../output/outputSources", () => ({ PLATFORM_OUTPUT: { git: "git" }, setOutputSource: vi.fn() }));
vi.mock("../../output/reportError", () => ({ reportError: ui.report }));
vi.mock("../../infra/i18n/i18n", () => ({ t: (key: string) => key }));
vi.mock("../../infra/i18n/errorText", () => ({ errorText: String }));
vi.mock("./gitApi", () => ({
  gitApi: {
    status: async (root: string) => status(root),
    branches: async (root: string) => branches(root),
    stashList: async () => [],
    log: async (root: string, rev: string) => [{ hash: git(root, "rev-parse", rev) }],
    remote: async (root: string, operation: RemoteOp) => {
      operations.push(operation);
      if (operation === "fetch") git(root, "fetch", "--all", "--progress");
      else if (operation === "push") git(root, "push", "--progress");
      else throw new Error("Unqualified pull should not be used by a tracking branch");
    },
    integrate: async (root: string, operation: string, target: string) => {
      operations.push(operation);
      git(root, "merge", "--no-edit", target);
    },
  },
}));
import { gitState, onMergeConflicts, refreshGit, remote, setGitRoot } from "./gitStore";

let directory = "";
let local = "";
let peer = "";
let bare = "";
let operations: string[] = [];
const env = { ...process.env, GIT_CONFIG_GLOBAL: join(tmpdir(), "substrate-test-empty-gitconfig"), GIT_CONFIG_NOSYSTEM: "1", GIT_AUTHOR_NAME: "Test", GIT_AUTHOR_EMAIL: "test@example.com", GIT_COMMITTER_NAME: "Test", GIT_COMMITTER_EMAIL: "test@example.com" };

function git(root: string, ...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env }).trim();
}

function status(root: string): RepoStatus {
  const branch = git(root, "branch", "--show-current") || null;
  const upstream = git(root, "rev-parse", "--abbrev-ref", "@{upstream}");
  const [ahead, behind] = git(root, "rev-list", "--left-right", "--count", "HEAD...@{upstream}").split(/\s+/).map(Number);
  const conflicted = git(root, "diff", "--name-only", "--diff-filter=U").split("\n").filter(Boolean).map((path): FileChange => ({
    path, origPath: null, kind: "conflicted", absPath: join(root, path),
  }));
  return {
    repoRoot: root, branch, head: git(root, "rev-parse", "HEAD"), upstream, ahead, behind, conflicted,
    operation: existsSync(join(root, ".git", "MERGE_HEAD")) ? "merge" : null,
    staged: [], unstaged: [], stashes: 0,
  };
}

function branches(root: string): BranchInfo[] {
  return git(root, "for-each-ref", "--format=%(refname:short) %(objectname:short) %(refname)", "refs/heads", "refs/remotes").split("\n").map(line => {
    const [name, hash, ref] = line.split(" ");
    return { name, hash, remote: ref.startsWith("refs/remotes/"), current: false, upstream: null, ahead: 0, behind: 0, gone: false, date: 0, subject: "" };
  });
}
function commit(root: string, file: string, content: string): void {
  writeFileSync(join(root, file), content);
  git(root, "add", file);
  git(root, "commit", "-m", file);
}
async function diverge(conflict: boolean): Promise<void> {
  commit(local, conflict ? "shared" : "local", "local\n");
  commit(peer, conflict ? "shared" : "peer", "peer\n");
  git(peer, "push");
  await refreshGit(); // stale local tracking ref on purpose: only fetch discovers divergence.
  expect(gitState().status?.behind).toBe(0);
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), "substrate-git-pull-"));
  bare = join(directory, "remote");
  local = join(directory, "local");
  peer = join(directory, "peer");
  git(directory, "init", "--bare", "--initial-branch=main", bare);
  git(directory, "clone", bare, local);
  commit(local, "shared", "base\n");
  git(local, "push", "--set-upstream", "origin", "main");
  git(directory, "clone", bare, peer);
  vi.resetAllMocks();
  operations = [];
  setGitRoot(local);
  await refreshGit();
});
afterEach(() => {
  setGitRoot(null);
  rmSync(directory, { recursive: true, force: true });
});

describe("IDE pull from real divergent repositories", () => {
  it("asks before merging, and cancel leaves HEAD, worktree and configuration unchanged", async () => {
    await diverge(false);
    const head = git(local, "rev-parse", "HEAD");
    const config = git(local, "config", "--local", "--list");
    ui.dialog.mockImplementation(async (options) => {
      expect(options.buttons.map((b: { id: string }) => b.id)).toEqual(["cancel", "merge"]);
      expect(options.buttons[0].default).toBe(true);
      expect(operations).toEqual(["fetch"]);
      expect(ui.report).not.toHaveBeenCalled();
      return { button: "cancel", value: "" };
    });
    expect(await remote("pull")).toBe(false);
    expect(git(local, "rev-parse", "HEAD")).toBe(head);
    expect(git(local, "status", "--porcelain")).toBe("");
    expect(git(local, "config", "--local", "--list")).toBe(config);
    expect(existsSync(join(local, ".git", "MERGE_HEAD"))).toBe(false);
    expect(ui.report).not.toHaveBeenCalled();
  });

  it("merges the fetched commit when explicitly chosen", async () => {
    await diverge(false);
    ui.dialog.mockResolvedValue({ button: "merge", value: "" });
    expect(await remote("pull")).toBe(true);
    expect(operations).toEqual(["fetch", "merge"]);
    expect(git(local, "show", "-s", "--format=%P", "HEAD").split(" ")).toHaveLength(2);
    expect(git(local, "status", "--porcelain")).toBe("");
  });

  it("reveals a real unresolved merge without reporting a fatal error or pushing", async () => {
    await diverge(true);
    const revealed = vi.fn();
    const unsubscribe = onMergeConflicts(revealed);
    try {
      ui.dialog.mockResolvedValue({ button: "merge", value: "" });
      expect(await remote("sync")).toBe(false);
      expect(operations).toEqual(["fetch", "merge"]);
      expect(gitState().status?.operation).toBe("merge");
      expect(gitState().status?.conflicted.map(f => f.path)).toEqual(["shared"]);
      expect(revealed).toHaveBeenCalledOnce();
      expect(ui.report).not.toHaveBeenCalled();
    } finally { unsubscribe(); }
  });

  it("does not merge if local HEAD changed during confirmation", async () => {
    await diverge(false);
    ui.dialog.mockImplementation(async () => {
      commit(local, "late", "late\n");
      return { button: "merge", value: "" };
    });
    expect(await remote("pull")).toBe(false);
    expect(operations).toEqual(["fetch"]);
    expect(git(local, "log", "-1", "--format=%s")).toBe("late");
    expect(ui.report).not.toHaveBeenCalled();
  });

  it("does not merge a changed upstream while the confirmation is open", async () => {
    await diverge(false);
    ui.dialog.mockImplementation(async () => {
      commit(peer, "late-remote", "late\n");
      git(peer, "push");
      git(local, "fetch", "--all");
      return { button: "merge", value: "" };
    });
    expect(await remote("pull")).toBe(false);
    expect(operations).toEqual(["fetch"]);
    expect(ui.report).not.toHaveBeenCalled();
  });

  it("does not merge if the user switches projects and comes back during the prompt", async () => {
    await diverge(false);
    ui.dialog.mockImplementation(async () => {
      setGitRoot(peer);
      setGitRoot(local);
      await refreshGit();
      return { button: "merge", value: "" };
    });
    expect(await remote("pull")).toBe(false);
    expect(operations).toEqual(["fetch"]);
    expect(ui.report).not.toHaveBeenCalled();
  });

  it("only pushes after the explicitly selected merge completes during Sync", async () => {
    await diverge(false);
    ui.dialog.mockResolvedValue({ button: "merge", value: "" });
    expect(await remote("sync")).toBe(true);
    expect(operations).toEqual(["fetch", "merge", "push"]);
    expect(git(local, "rev-parse", "HEAD")).toBe(git(bare, "rev-parse", "main"));
  });

  it("reports actual merge failures only after the user chose Merge manually", async () => {
    await diverge(false);
    writeFileSync(join(local, "peer"), "untracked collision\n");
    ui.dialog.mockResolvedValue({ button: "merge", value: "" });
    expect(await remote("pull")).toBe(false);
    expect(operations).toEqual(["fetch", "merge"]);
    expect(ui.report).toHaveBeenCalledOnce();
    expect(existsSync(join(local, ".git", "MERGE_HEAD"))).toBe(false);
  });

  it("fast-forwards a merely behind branch without a dialog", async () => {
    commit(peer, "peer", "peer\n");
    git(peer, "push");
    expect(await remote("pull")).toBe(true);
    expect(ui.dialog).not.toHaveBeenCalled();
    expect(git(local, "rev-parse", "HEAD")).toBe(git(peer, "rev-parse", "HEAD"));
  });
});
