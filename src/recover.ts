import fs from "node:fs";
import path from "node:path";
import { listStories, resolveProjectPath, storyPath, type UserStory } from "./story.js";

export interface RecoveryItem {
  kind: "stale_story" | "open_session" | "lock_file";
  id: string;
  detail: string;
  recommended: string;
}

export interface RecoveryReport {
  project_id: string;
  checked_at: string;
  items: RecoveryItem[];
  note: string;
}

/** Detect interrupted work without assuming failure or auto-closing it. */
export function inspectRecovery(
  projectId: string,
  opts: { home?: string; staleHours?: number } = {},
): RecoveryReport {
  const root = resolveProjectPath(projectId, opts);
  const staleHours = opts.staleHours ?? 24;
  const now = Date.now();
  const items: RecoveryItem[] = [];

  const stories = listStories(projectId, opts);
  for (const story of stories) {
    if (story.status !== "in_progress" && story.status !== "rework") continue;
    const age = (now - Date.parse(story.updated_at)) / 36e5;
    if (age >= staleHours) {
      items.push({
        kind: "stale_story",
        id: story.id,
        detail: `${story.status} updated ${age.toFixed(1)}h ago; assigned_to=${story.assigned_to ?? "null"}`,
        recommended:
          "Inspect git diff and reports, then resume, move to rework, or ask the user before changing status",
      });
    }
    const lock = `${storyPath(root, story.id)}.lock`;
    if (fs.existsSync(lock)) {
      items.push({
        kind: "lock_file",
        id: story.id,
        detail: `lock present: ${lock}`,
        recommended:
          "If no process holds the lock, remove it manually after confirming no writer is active",
      });
    }
  }

  const sessionsDir = path.join(root, "reports", "sessions");
  if (fs.existsSync(sessionsDir)) {
    for (const file of fs.readdirSync(sessionsDir)) {
      if (!file.endsWith(".json")) continue;
      const full = path.join(sessionsDir, file);
      try {
        const session = JSON.parse(fs.readFileSync(full, "utf8")) as {
          session_id?: string;
          status?: string;
          story_id?: string | null;
          started_at?: string;
        };
        if (session.status !== "open") continue;
        items.push({
          kind: "open_session",
          id: session.session_id ?? file,
          detail: `open since ${session.started_at ?? "unknown"}; story=${session.story_id ?? "-"}`,
          recommended: `adh session end ${projectId} ${session.session_id ?? ""} --summary "recovered" (only with user intent)`,
        });
      } catch {
        // ignore malformed
      }
    }
  }

  return {
    project_id: projectId,
    checked_at: new Date().toISOString(),
    items,
    note: "Recovery never auto-closes stories/sessions. Reconcile with evidence, then act explicitly.",
  };
}

export function activeStories(projectId: string, opts: { home?: string } = {}): UserStory[] {
  return listStories(projectId, opts).filter((s) =>
    ["in_progress", "review", "rework"].includes(s.status),
  );
}
