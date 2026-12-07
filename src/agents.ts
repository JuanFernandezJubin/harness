export type AgentRoleId =
  | "orchestrator"
  | "product"
  | "researcher"
  | "architect"
  | "planner"
  | "implementer"
  | "reviewer"
  | "qa"
  | "docs"
  | "harness_maintainer";

export interface AgentContract {
  id: AgentRoleId;
  title: string;
  may: string[];
  may_not: string[];
  /** Permissions the harness enforces when known */
  permissions: {
    write_code: boolean;
    approve_own_work: boolean;
    mark_architecture_approved: boolean;
    push_or_merge: boolean;
    deploy: boolean;
  };
  default_task: string;
}

export const AGENT_CONTRACTS: Record<AgentRoleId, AgentContract> = {
  orchestrator: {
    id: "orchestrator",
    title: "Orchestrator / Project Lead",
    may: [
      "triage requests",
      "prioritize stories",
      "assign work",
      "prepare human decisions",
      "prepare assisted packs",
    ],
    may_not: [
      "invent requirements",
      "approve human decisions",
      "implement by default",
      "self-approve implementation",
      "merge or deploy",
    ],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "story",
  },
  product: {
    id: "product",
    title: "Product / User Story Analyst",
    may: ["write user stories", "propose priority", "draft acceptance criteria"],
    may_not: ["decide architecture", "implement code"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "story",
  },
  researcher: {
    id: "researcher",
    title: "Researcher",
    may: ["investigate with sources", "compare alternatives", "write research reports"],
    may_not: ["approve decisions", "implement code"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "research",
  },
  architect: {
    id: "architect",
    title: "Architect",
    may: ["propose ADRs", "map risks and contracts", "draft designs"],
    may_not: ["self-approve architecture", "implement by default"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "implementation",
  },
  planner: {
    id: "planner",
    title: "Backlog & Story Planner",
    may: ["split stories", "order delivery", "draft vertical-slice plans"],
    may_not: ["invent requirements", "change approved priorities"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "story",
  },
  implementer: {
    id: "implementer",
    title: "Implementer",
    may: [
      "claim a story",
      "implement the vertical slice",
      "run validation",
      "write implementation reports",
    ],
    may_not: ["approve own work", "expand scope unilaterally", "push/merge/deploy"],
    permissions: {
      write_code: true,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "implementation",
  },
  reviewer: {
    id: "reviewer",
    title: "Reviewer",
    may: ["review against story and evidence", "request changes", "approve independently"],
    may_not: ["edit code in the same review pass", "review own implementation"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "implementation",
  },
  qa: {
    id: "qa",
    title: "QA / Verification Agent",
    may: ["design and run acceptance checks", "record real command evidence"],
    may_not: ["mark passed without running commands"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "implementation",
  },
  docs: {
    id: "docs",
    title: "Documentation / Memory Steward",
    may: ["update docs and durable reports", "propose memory consolidations"],
    may_not: ["alter approved decisions"],
    permissions: {
      write_code: false,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "story",
  },
  harness_maintainer: {
    id: "harness_maintainer",
    title: "Harness Maintainer",
    may: ["improve harness via the same story process", "propose schema/workflow changes"],
    may_not: ["weaken security policies without human approval", "self-approve"],
    permissions: {
      write_code: true,
      approve_own_work: false,
      mark_architecture_approved: false,
      push_or_merge: false,
      deploy: false,
    },
    default_task: "implementation",
  },
};

export function listAgentContracts(): AgentContract[] {
  return Object.values(AGENT_CONTRACTS);
}

export function getAgentContract(role: string): AgentContract {
  const key = role as AgentRoleId;
  const contract = AGENT_CONTRACTS[key];
  if (!contract) {
    throw new Error(
      `unknown agent role: ${role}; known: ${Object.keys(AGENT_CONTRACTS).join(", ")}`,
    );
  }
  return contract;
}

/** Assisted runtime: prepare a handoff; never auto-executes another agent. */
export interface RuntimeHandoff {
  runtime: "assisted";
  role: AgentContract;
  instructions: string[];
  note: string;
}

export function buildAssistedHandoff(role: AgentRoleId | string): RuntimeHandoff {
  const contract = getAgentContract(role);
  return {
    runtime: "assisted",
    role: contract,
    instructions: [
      `Act as ${contract.title}.`,
      `You may: ${contract.may.join("; ")}.`,
      `You may not: ${contract.may_not.join("; ")}.`,
      "Do not invent human approvals, push, merge, or deploy.",
      "Persist evidence under reports/ and story verification fields.",
    ],
    note: "No delegated sub-agent API assumed. Human or separate session executes the pack.",
  };
}
