import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "./fsutil.js";
import { ensureDir } from "./paths.js";
import { buildContextPack } from "./context.js";
import { getMemoryStatus } from "./memory.js";
import { resolveProjectPath } from "./story.js";

export interface SessionRecord {
  schema_version: string;
  session_id: string;
  project_id: string;
  task?: string;
  story_id?: string | null;
  started_at: string;
  ended_at?: string | null;
  status: "open" | "closed";
  memory_mode: string;
  context_roles: string[];
  notes?: string;
  summary?: string;
  open_stories?: string[];
}

function sessionsDir(projectPath: string): string {
  return path.join(projectPath, "reports", "sessions");
}

function sessionFile(projectPath: string, sessionId: string): string {
  return path.join(sessionsDir(projectPath), `${sessionId}.json`);
}

function nextSessionId(projectPath: string): string {
  const dir = sessionsDir(projectPath);
  ensureDir(dir);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return `SES-${stamp}`;
}

export function startSession(
  projectId: string,
  opts: { home?: string; task?: string; storyId?: string; notes?: string } = {},
): SessionRecord {
  const root = resolveProjectPath(projectId, opts);
  const pack = buildContextPack(projectId, {
    home: opts.home,
    task: opts.task ?? "implementation",
    storyId: opts.storyId,
  });
  const memory = getMemoryStatus();
  const session: SessionRecord = {
    schema_version: "1.0",
    session_id: nextSessionId(root),
    project_id: projectId,
    task: opts.task ?? "implementation",
    story_id: opts.storyId ?? null,
    started_at: new Date().toISOString(),
    ended_at: null,
    status: "open",
    memory_mode: memory.mode,
    context_roles: pack.documents.map((d) => d.role),
    notes: opts.notes,
  };
  writeAtomic(
    sessionFile(root, session.session_id),
    `${JSON.stringify(session, null, 2)}\n`,
  );

  const progress = path.join(root, "progress", "current.md");
  const line = `\n- Session ${session.session_id} opened (${session.task}${session.story_id ? ` / ${session.story_id}` : ""}) at ${session.started_at}\n`;
  if (fs.existsSync(progress)) fs.appendFileSync(progress, line, "utf8");

  return session;
}

export function endSession(
  projectId: string,
  sessionId: string,
  opts: {
    home?: string;
    summary?: string;
    openStories?: string[];
  } = {},
): SessionRecord {
  const root = resolveProjectPath(projectId, opts);
  const file = sessionFile(root, sessionId);
  if (!fs.existsSync(file)) throw new Error(`session not found: ${sessionId}`);
  const session = JSON.parse(fs.readFileSync(file, "utf8")) as SessionRecord;
  if (session.project_id !== projectId) {
    throw new Error(
      `session ${sessionId} belongs to ${session.project_id}, not ${projectId}`,
    );
  }
  session.status = "closed";
  session.ended_at = new Date().toISOString();
  session.summary = opts.summary ?? session.summary;
  session.open_stories = opts.openStories ?? session.open_stories;
  writeAtomic(file, `${JSON.stringify(session, null, 2)}\n`);

  const progress = path.join(root, "progress", "current.md");
  const line = `\n- Session ${session.session_id} closed at ${session.ended_at}: ${session.summary ?? ""}\n`;
  if (fs.existsSync(progress)) fs.appendFileSync(progress, line, "utf8");
  return session;
}
