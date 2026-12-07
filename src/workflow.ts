import {
  buildAssistedHandoff,
  getAgentContract,
  type AgentRoleId,
} from "./agents.js";
import { buildContextPack } from "./context.js";
import { getMemoryStatus } from "./memory.js";
import { listStories, type UserStory } from "./story.js";

export interface WorkflowStatus {
  project_id: string;
  memory_mode: string;
  in_progress: UserStory[];
  in_review: UserStory[];
  pending: UserStory[];
  next_action: {
    kind: string;
    story_id?: string;
    detail: string;
  };
}

/** Assisted orchestrator: recommends next step; does not auto-implement. */
export function getWorkflowStatus(
  projectId: string,
  opts: { home?: string } = {},
): WorkflowStatus {
  const stories = listStories(projectId, opts);
  const in_progress = stories.filter((s) => s.status === "in_progress");
  const in_review = stories.filter((s) => s.status === "review");
  const pending = stories.filter((s) => s.status === "pending");
  const rework = stories.filter((s) => s.status === "rework");

  let next_action: WorkflowStatus["next_action"];
  if (in_review.length) {
    next_action = {
      kind: "review",
      story_id: in_review[0].id,
      detail: `Independent review for ${in_review[0].id}, then validate/done gates`,
    };
  } else if (rework.length) {
    next_action = {
      kind: "rework",
      story_id: rework[0].id,
      detail: `Resume rework on ${rework[0].id}`,
    };
  } else if (in_progress.length) {
    next_action = {
      kind: "implement_or_validate",
      story_id: in_progress[0].id,
      detail: `Continue ${in_progress[0].id}: implement, report, validate, move to review`,
    };
  } else if (pending.length) {
    next_action = {
      kind: "claim",
      story_id: pending[0].id,
      detail: `Claim next pending story ${pending[0].id}`,
    };
  } else {
    next_action = {
      kind: "story",
      detail: "No active stories. Create or prioritize backlog stories.",
    };
  }

  return {
    project_id: projectId,
    memory_mode: getMemoryStatus().mode,
    in_progress,
    in_review,
    pending: pending.slice(0, 10),
    next_action,
  };
}

export function prepareAssistedWork(
  projectId: string,
  storyId: string,
  opts: { home?: string; task?: string; role?: string } = {},
) {
  const roleId = (opts.role ?? "implementer") as AgentRoleId | string;
  const contract = getAgentContract(roleId);
  const task = opts.task ?? contract.default_task;
  const status = getWorkflowStatus(projectId, opts);
  const pack = buildContextPack(projectId, {
    home: opts.home,
    task,
    storyId,
  });
  const handoff = buildAssistedHandoff(roleId);

  const suggested_commands =
    contract.id === "reviewer"
      ? [
          `adh story show ${projectId} ${storyId}`,
          `adh validate ${projectId} --story ${storyId}`,
          `adh story review ${projectId} ${storyId} --by reviewer-1 --verdict approved`,
        ]
      : [
          `adh story show ${projectId} ${storyId}`,
          `adh session start ${projectId} --task ${task} --story ${storyId}`,
          `adh story claim ${projectId} ${storyId} --agent ${contract.id}-1`,
          `adh validate ${projectId} --story ${storyId}`,
          `adh story transition ${projectId} ${storyId} --to review`,
          `adh story review ${projectId} ${storyId} --by reviewer-1 --verdict approved`,
        ];

  return {
    mode: "assisted" as const,
    note: handoff.note,
    role: contract,
    runtime: handoff,
    workflow: status,
    context: {
      task: pack.task,
      read_now: pack.read_now,
      read_if_needed: pack.read_if_needed,
      active_stories: pack.active_stories,
    },
    suggested_commands,
  };
}
