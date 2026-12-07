import fs from "node:fs";
import path from "node:path";
import { listStories, resolveProjectPath, type UserStory } from "./story.js";

export interface ProjectMetrics {
  project_id: string;
  collected_at: string;
  stories: {
    total: number;
    by_status: Record<string, number>;
    blocked: Array<{ id: string; reason: string }>;
    rework: string[];
    in_progress: string[];
    stale_in_progress: Array<{ id: string; updated_at: string; age_hours: number }>;
  };
  validations: {
    total_reports: number;
    failed: number;
    passed: number;
    not_run_or_blocked: number;
    recent_failures: Array<{ id: string; status: string; path: string }>;
  };
  sessions: {
    open: number;
    closed: number;
    open_ids: string[];
  };
  signals: string[];
}

function readJsonFiles(dir: string): Array<{ file: string; data: Record<string, unknown> }> {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const file = path.join(dir, f);
      try {
        return {
          file,
          data: JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>,
        };
      } catch {
        return { file, data: {} };
      }
    });
}

function ageHours(iso: string, now: number): number {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 0;
  return Math.round(((now - t) / 36e5) * 10) / 10;
}

export function collectMetrics(
  projectId: string,
  opts: { home?: string; staleHours?: number } = {},
): ProjectMetrics {
  const root = resolveProjectPath(projectId, opts);
  const now = Date.now();
  const staleHours = opts.staleHours ?? 24;
  const stories = listStories(projectId, opts);

  const by_status: Record<string, number> = {};
  for (const s of stories) {
    by_status[s.status] = (by_status[s.status] ?? 0) + 1;
  }

  const blocked = stories
    .filter((s) => Boolean(s.blocker?.reason))
    .map((s) => ({ id: s.id, reason: s.blocker!.reason }));

  const rework = stories.filter((s) => s.status === "rework").map((s) => s.id);
  const in_progress = stories.filter((s) => s.status === "in_progress");
  const stale_in_progress = in_progress
    .map((s) => ({
      id: s.id,
      updated_at: s.updated_at,
      age_hours: ageHours(s.updated_at, now),
    }))
    .filter((s) => s.age_hours >= staleHours);

  const validationFiles = readJsonFiles(path.join(root, "reports", "validation"));
  let failed = 0;
  let passed = 0;
  let not_run_or_blocked = 0;
  const recent_failures: ProjectMetrics["validations"]["recent_failures"] = [];
  for (const { file, data } of validationFiles) {
    const status = String(data.status ?? "not_run");
    if (status === "passed") passed += 1;
    else if (status === "failed") {
      failed += 1;
      recent_failures.push({
        id: String(data.validation_id ?? path.basename(file)),
        status,
        path: file,
      });
    } else not_run_or_blocked += 1;
  }

  const sessionFiles = readJsonFiles(path.join(root, "reports", "sessions"));
  const openSessions = sessionFiles.filter((s) => s.data.status === "open");
  const closedSessions = sessionFiles.filter((s) => s.data.status === "closed");

  const signals: string[] = [];
  if (blocked.length) signals.push(`${blocked.length} blocked stor(ies)`);
  if (rework.length) signals.push(`${rework.length} stor(ies) in rework`);
  if (stale_in_progress.length) {
    signals.push(`${stale_in_progress.length} stale in_progress (>${staleHours}h)`);
  }
  if (failed) signals.push(`${failed} failed validation report(s)`);
  if (openSessions.length) signals.push(`${openSessions.length} open session(s)`);
  if (!signals.length) signals.push("no active failure/block signals");

  return {
    project_id: projectId,
    collected_at: new Date().toISOString(),
    stories: {
      total: stories.length,
      by_status,
      blocked,
      rework,
      in_progress: in_progress.map((s) => s.id),
      stale_in_progress,
    },
    validations: {
      total_reports: validationFiles.length,
      failed,
      passed,
      not_run_or_blocked,
      recent_failures: recent_failures.slice(-10),
    },
    sessions: {
      open: openSessions.length,
      closed: closedSessions.length,
      open_ids: openSessions.map((s) => String(s.data.session_id ?? path.basename(s.file))),
    },
    signals,
  };
}

export function storiesNeedingAttention(stories: UserStory[]): UserStory[] {
  return stories.filter(
    (s) =>
      Boolean(s.blocker?.reason) ||
      s.status === "rework" ||
      s.status === "in_progress" ||
      s.status === "review",
  );
}
