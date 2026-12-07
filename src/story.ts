import fs from "node:fs";
import path from "node:path";
import { writeAtomic, withFileLock } from "./fsutil.js";
import { ensureDir } from "./paths.js";
import { findProject, loadRegistry } from "./registry.js";
import { validateOrThrow } from "./schema.js";
import type { Priority, StoryStatus } from "./types.js";

export interface AcceptanceCriterion {
  id: string;
  given?: string;
  when?: string;
  then: string;
  required: boolean;
}

export interface StoryReport {
  schema_version: string;
  story_id: string;
  project_id: string;
  updated_at: string;
  agent: string | null;
  summary: string;
  changed_paths: string[];
  commands: Array<{ command: string; exit_code: number | null; notes?: string }>;
  known_issues: string[];
}

export interface ReviewRecord {
  by: string;
  verdict: "approved" | "changes_requested";
  at: string;
  notes?: string;
}

export interface UserStory {
  schema_version: string;
  id: string;
  project_id: string;
  title: string;
  user_story: string;
  status: StoryStatus;
  priority: Priority;
  created_at: string;
  updated_at: string;
  created_by?: string | null;
  assigned_to?: string | null;
  depends_on?: string[];
  acceptance_criteria: AcceptanceCriterion[];
  scope?: { included?: string[]; excluded?: string[] };
  implementation?: {
    approach?: string;
    plan?: unknown[];
    changed_paths?: string[];
  };
  verification?: {
    profile?: string;
    required_checks?: unknown[];
    report?: unknown;
    review?: ReviewRecord | null;
  };
  blocker?: { reason: string; since: string } | null;
  result?: { summary?: string | null; known_issues?: string[] };
}

const TRANSITIONS: Record<StoryStatus, StoryStatus[]> = {
  pending: ["in_progress"],
  in_progress: ["review"],
  review: ["done", "rework"],
  rework: ["in_progress"],
  done: [],
};

function storiesDir(projectPath: string): string {
  return path.join(projectPath, "backlog", "stories");
}

export function storyPath(projectPath: string, storyId: string): string {
  return path.join(storiesDir(projectPath), `${storyId}.json`);
}

function reportPath(projectPath: string, storyId: string): string {
  return path.join(projectPath, "reports", "implementation", `${storyId}.json`);
}

export function resolveProjectPath(
  projectId: string,
  opts: { home?: string } = {},
): string {
  const project = findProject(loadRegistry(opts), projectId);
  if (!project) throw new Error(`unknown project id: ${projectId}`);
  return path.resolve(project.path);
}

function saveStory(projectPath: string, story: UserStory): void {
  validateOrThrow("story.schema.json", story);
  writeAtomic(storyPath(projectPath, story.id), `${JSON.stringify(story, null, 2)}\n`);
}

export function listStories(
  projectId: string,
  opts: { home?: string; status?: StoryStatus; priority?: Priority } = {},
): UserStory[] {
  const root = resolveProjectPath(projectId, opts);
  const dir = storiesDir(root);
  if (!fs.existsSync(dir)) return [];
  const stories = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      validateOrThrow("story.schema.json", raw);
      return raw as UserStory;
    })
    .filter((s) => (opts.status ? s.status === opts.status : true))
    .filter((s) => (opts.priority ? s.priority === opts.priority : true));

  const rank: Record<Priority, number> = {
    critical: 0,
    high: 1,
    medium: 2,
    low: 3,
  };
  return stories.sort((a, b) => {
    const pr = rank[a.priority] - rank[b.priority];
    if (pr !== 0) return pr;
    return a.id.localeCompare(b.id);
  });
}

export function getStory(
  projectId: string,
  storyId: string,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  if (!fs.existsSync(file)) throw new Error(`story not found: ${storyId}`);
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  validateOrThrow("story.schema.json", raw);
  return raw as UserStory;
}

function nextStoryId(projectPath: string): string {
  const dir = storiesDir(projectPath);
  ensureDir(dir);
  let max = 0;
  for (const file of fs.readdirSync(dir)) {
    const m = /^US-(\d+)\.json$/.exec(file);
    if (!m) continue;
    max = Math.max(max, Number(m[1]));
  }
  return `US-${String(max + 1).padStart(4, "0")}`;
}

export function assertDependenciesMet(
  projectId: string,
  dependsOn: string[] | undefined,
  opts: { home?: string } = {},
): void {
  if (!dependsOn?.length) return;
  for (const dep of dependsOn) {
    const story = getStory(projectId, dep, opts);
    if (story.status !== "done") {
      throw new Error(`dependency not done: ${dep} is ${story.status}`);
    }
  }
}

export function createStory(
  projectId: string,
  input: {
    title: string;
    user_story: string;
    priority: Priority;
    acceptance_criteria: AcceptanceCriterion[];
    created_by?: string;
    scope?: UserStory["scope"];
    depends_on?: string[];
  },
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  if (input.depends_on?.length) {
    for (const dep of input.depends_on) getStory(projectId, dep, opts);
  }
  const now = new Date().toISOString();
  const story: UserStory = {
    schema_version: "1.0",
    id: nextStoryId(root),
    project_id: projectId,
    title: input.title,
    user_story: input.user_story,
    status: "pending",
    priority: input.priority,
    created_at: now,
    updated_at: now,
    created_by: input.created_by ?? "orchestrator",
    assigned_to: null,
    depends_on: input.depends_on ?? [],
    acceptance_criteria: input.acceptance_criteria,
    scope: input.scope ?? { included: [], excluded: [] },
    implementation: { approach: "vertical_slice", plan: [], changed_paths: [] },
    verification: {
      profile: "default",
      required_checks: [],
      report: null,
      review: null,
    },
    blocker: null,
    result: { summary: null, known_issues: [] },
  };
  saveStory(root, story);
  return story;
}

export function claimStory(
  projectId: string,
  storyId: string,
  agent: string,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    if (story.blocker?.reason) {
      throw new Error(`story blocked: ${story.blocker.reason}`);
    }
    if (story.status !== "pending" && story.status !== "rework") {
      throw new Error(`cannot claim story in status ${story.status}`);
    }
    if (story.assigned_to && story.assigned_to !== agent) {
      throw new Error(`story already assigned to ${story.assigned_to}`);
    }
    assertDependenciesMet(projectId, story.depends_on, opts);
    assertTransition(story.status, "in_progress");
    story.status = "in_progress";
    story.assigned_to = agent;
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}

export function assertTransition(from: StoryStatus, to: StoryStatus): void {
  if (!TRANSITIONS[from].includes(to)) {
    throw new Error(`invalid transition ${from} -> ${to}`);
  }
}

function assertCanMarkDone(story: UserStory): void {
  const required = story.acceptance_criteria.filter((c) => c.required);
  if (!required.length) {
    throw new Error("cannot mark done without required acceptance criteria");
  }
  const report = story.verification?.report as
    | { passes?: boolean; status?: string }
    | null
    | undefined;
  if (!report) {
    throw new Error("cannot mark done without verification.report evidence");
  }
  if (report.passes !== true) {
    throw new Error("cannot mark done unless verification.report.passes is true");
  }
  const review = story.verification?.review;
  if (!review || review.verdict !== "approved") {
    throw new Error("cannot mark done without independent review approved");
  }
  if (story.assigned_to && review.by === story.assigned_to) {
    throw new Error("implementer cannot approve their own work");
  }
}

export function transitionStory(
  projectId: string,
  storyId: string,
  to: StoryStatus,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    if (story.blocker?.reason && to !== "rework") {
      throw new Error(`story blocked: ${story.blocker.reason}`);
    }
    assertTransition(story.status, to);
    if (to === "done") assertCanMarkDone(story);
    story.status = to;
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}

export function setBlocker(
  projectId: string,
  storyId: string,
  reason: string,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    story.blocker = { reason, since: new Date().toISOString() };
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}

export function clearBlocker(
  projectId: string,
  storyId: string,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    story.blocker = null;
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}

/** Keep a single current implementation report per story (overwrite, no history log). */
export function writeStoryReport(
  projectId: string,
  storyId: string,
  input: {
    agent?: string;
    summary: string;
    changed_paths?: string[];
    commands?: StoryReport["commands"];
    known_issues?: string[];
  },
  opts: { home?: string } = {},
): { story: UserStory; report: StoryReport; path: string } {
  const root = resolveProjectPath(projectId, opts);
  const story = getStory(projectId, storyId, opts);
  const report: StoryReport = {
    schema_version: "1.0",
    story_id: storyId,
    project_id: projectId,
    updated_at: new Date().toISOString(),
    agent: input.agent ?? story.assigned_to ?? null,
    summary: input.summary,
    changed_paths: input.changed_paths ?? [],
    commands: input.commands ?? [],
    known_issues: input.known_issues ?? [],
  };
  const file = reportPath(root, storyId);
  writeAtomic(file, `${JSON.stringify(report, null, 2)}\n`);
  story.result = {
    summary: report.summary,
    known_issues: report.known_issues,
  };
  story.implementation = {
    ...(story.implementation ?? {}),
    changed_paths: report.changed_paths,
  };
  story.updated_at = report.updated_at;
  saveStory(root, story);
  return { story, report, path: file };
}

export function attachVerificationReport(
  projectId: string,
  storyId: string,
  report: unknown,
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    story.verification = {
      ...(story.verification ?? {}),
      report,
    };
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}

export function reviewStory(
  projectId: string,
  storyId: string,
  input: { by: string; verdict: "approved" | "changes_requested"; notes?: string },
  opts: { home?: string } = {},
): UserStory {
  const root = resolveProjectPath(projectId, opts);
  const file = storyPath(root, storyId);
  return withFileLock(`${file}.lock`, () => {
    const story = getStory(projectId, storyId, opts);
    if (story.status !== "review" && story.status !== "in_progress") {
      throw new Error(`cannot review story in status ${story.status}`);
    }
    if (story.assigned_to && input.by === story.assigned_to) {
      throw new Error("implementer cannot review their own work");
    }
    story.verification = {
      ...(story.verification ?? {}),
      review: {
        by: input.by,
        verdict: input.verdict,
        at: new Date().toISOString(),
        notes: input.notes,
      },
    };
    if (input.verdict === "changes_requested" && story.status === "review") {
      assertTransition(story.status, "rework");
      story.status = "rework";
    }
    story.updated_at = new Date().toISOString();
    saveStory(root, story);
    return story;
  });
}
