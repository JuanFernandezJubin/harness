import fs from "node:fs";
import path from "node:path";
import { writeAtomic } from "./fsutil.js";
import { ensureDir } from "./paths.js";
import { collectMetrics, type ProjectMetrics } from "./metrics.js";
import { createStory, resolveProjectPath, type UserStory } from "./story.js";

export interface ImprovementProposal {
  schema_version: string;
  id: string;
  project_id: string;
  created_at: string;
  status: "proposed" | "accepted" | "rejected" | "converted";
  title: string;
  rationale: string;
  source_signals: string[];
  suggested_story: {
    title: string;
    user_story: string;
    priority: "critical" | "high" | "medium" | "low";
    acceptance: string;
  };
  story_id?: string | null;
}

function proposalsDir(projectPath: string): string {
  return path.join(projectPath, "reports", "improvements");
}

function nextProposalId(dir: string): string {
  ensureDir(dir);
  let max = 0;
  for (const file of fs.readdirSync(dir)) {
    const m = /^IMP-(\d+)\.json$/.exec(file);
    if (!m) continue;
    max = Math.max(max, Number(m[1]));
  }
  return `IMP-${String(max + 1).padStart(4, "0")}`;
}

function buildProposalsFromMetrics(
  projectId: string,
  metrics: ProjectMetrics,
): Array<Omit<ImprovementProposal, "schema_version" | "id" | "created_at" | "status">> {
  const out: Array<
    Omit<ImprovementProposal, "schema_version" | "id" | "created_at" | "status">
  > = [];

  if (metrics.stories.blocked.length) {
    out.push({
      project_id: projectId,
      title: "Clear or escalate blocked stories",
      rationale: `There are ${metrics.stories.blocked.length} blocked stories that stall delivery.`,
      source_signals: metrics.stories.blocked.map((b) => `${b.id}: ${b.reason}`),
      suggested_story: {
        title: "Unblock stalled stories",
        user_story:
          "Como mantenedor del harness, quiero resolver o escalar historias bloqueadas para recuperar flujo de entrega.",
        priority: "high",
        acceptance:
          "Cada historia bloqueada tiene resolución documentada o sigue bloqueada con dueño y próximo paso explícito",
      },
      story_id: null,
    });
  }

  if (metrics.validations.failed > 0) {
    out.push({
      project_id: projectId,
      title: "Stabilize failing validation profile",
      rationale: `${metrics.validations.failed} validation report(s) failed.`,
      source_signals: metrics.validations.recent_failures.map(
        (f) => `${f.id} (${f.status})`,
      ),
      suggested_story: {
        title: "Fix failing validation checks",
        user_story:
          "Como mantenedor del harness, quiero que el perfil de validación por defecto pase de forma fiable para confiar en los gates de done.",
        priority: "high",
        acceptance:
          "adh validate <project> termina con passes=true en el perfil default o el fallo queda explicado con issue conocida",
      },
      story_id: null,
    });
  }

  if (metrics.stories.stale_in_progress.length) {
    out.push({
      project_id: projectId,
      title: "Reconcile stale in_progress stories",
      rationale: "Stories left in_progress without recent updates may be interrupted work.",
      source_signals: metrics.stories.stale_in_progress.map(
        (s) => `${s.id} age=${s.age_hours}h`,
      ),
      suggested_story: {
        title: "Recover interrupted story work",
        user_story:
          "Como mantenedor del harness, quiero reconciliar historias in_progress abandonadas para retomar o cerrar el trabajo sin perder evidencia.",
        priority: "medium",
        acceptance:
          "Cada historia stale tiene sesión reconciliada, rework/resume documentado o cierre explícito con motivo",
      },
      story_id: null,
    });
  }

  if (metrics.sessions.open > 0) {
    out.push({
      project_id: projectId,
      title: "Close or resume open sessions",
      rationale: `${metrics.sessions.open} session(s) still open.`,
      source_signals: metrics.sessions.open_ids,
      suggested_story: {
        title: "Close orphan sessions",
        user_story:
          "Como mantenedor del harness, quiero cerrar o retomar sesiones abiertas para mantener el estado de progreso auditable.",
        priority: "low",
        acceptance:
          "No quedan sesiones open sin dueño; cada una se cerró con summary o se marcó para resume",
      },
      story_id: null,
    });
  }

  return out;
}

export function proposeImprovements(
  projectId: string,
  opts: { home?: string; staleHours?: number } = {},
): { metrics: ProjectMetrics; proposals: ImprovementProposal[] } {
  const root = resolveProjectPath(projectId, opts);
  const metrics = collectMetrics(projectId, opts);
  const dir = proposalsDir(root);
  const drafts = buildProposalsFromMetrics(projectId, metrics);
  const proposals: ImprovementProposal[] = drafts.map((draft) => {
    const id = nextProposalId(dir);
    const proposal: ImprovementProposal = {
      schema_version: "1.0",
      id,
      created_at: new Date().toISOString(),
      status: "proposed",
      ...draft,
    };
    writeAtomic(
      path.join(dir, `${id}.json`),
      `${JSON.stringify(proposal, null, 2)}\n`,
    );
    return proposal;
  });
  return { metrics, proposals };
}

export function listProposals(
  projectId: string,
  opts: { home?: string } = {},
): ImprovementProposal[] {
  const root = resolveProjectPath(projectId, opts);
  const dir = proposalsDir(root);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.startsWith("IMP-") && f.endsWith(".json"))
    .map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")) as ImprovementProposal)
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function convertProposalToStory(
  projectId: string,
  proposalId: string,
  opts: { home?: string } = {},
): { proposal: ImprovementProposal; story: UserStory } {
  const root = resolveProjectPath(projectId, opts);
  const file = path.join(proposalsDir(root), `${proposalId}.json`);
  if (!fs.existsSync(file)) throw new Error(`proposal not found: ${proposalId}`);
  const proposal = JSON.parse(fs.readFileSync(file, "utf8")) as ImprovementProposal;
  if (proposal.project_id !== projectId) {
    throw new Error(`proposal ${proposalId} belongs to ${proposal.project_id}`);
  }
  if (proposal.status === "converted" && proposal.story_id) {
    throw new Error(`proposal already converted to ${proposal.story_id}`);
  }
  const story = createStory(
    projectId,
    {
      title: proposal.suggested_story.title,
      user_story: proposal.suggested_story.user_story,
      priority: proposal.suggested_story.priority,
      acceptance_criteria: [
        {
          id: "AC-1",
          then: proposal.suggested_story.acceptance,
          required: true,
        },
      ],
      created_by: "harness-improver",
    },
    opts,
  );
  proposal.status = "converted";
  proposal.story_id = story.id;
  writeAtomic(file, `${JSON.stringify(proposal, null, 2)}\n`);
  return { proposal, story };
}
