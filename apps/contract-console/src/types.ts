export type ActorRole = "pm" | "client" | "bell" | "provider" | "arbiter";

export interface Actor {
  id: string;
  alias: string;
  role: ActorRole;
  publicKey: string;
  secret: string;
  xlm: string;
  usdc: string;
}

export interface AppConfig {
  contractId: string;
  usdcContractId: string;
  usdcIssuer: string;
  rpcUrl: string;
  networkPassphrase: string;
  bellOperator: {
    publicKey: string;
    secret: string;
  };
}

export type NodeStatusName =
  | "Draft"
  | "Funded"
  | "Delivered"
  | "Disputed"
  | "Approved"
  | "Released"
  | "Cancelled";

export interface DeliverableView {
  id: number;
  payee: string;
  amount: bigint;
  fundedAmount: bigint;
  deadline: number;
  dependencies: number[];
  status: NodeStatusName;
  blocked: boolean;
  deliveredAt: number;
  reviewDeadline: number;
}

export interface AmendmentView {
  id: number;
  projectId: number;
  baseVersion: number;
  requiredSigners: string[];
  signatures: string[];
  requiredFunding: bigint;
  fundedSoFar: bigint;
  executed: boolean;
}

export interface ProjectDetails {
  id: number;
  admin: string;
  funder: string;
  arbiter: string | null;
  token: string;
  payoutMode: "ByDeliverable" | "AllOrNothing";
  version: number;
  nodeCount: number;
  amendmentCount: number;
  pendingAmendmentId: number | null;
  cancelled: boolean;
  completed: boolean;
}

export interface ProjectState {
  projectCount: number;
  selectedProjectId: number;
  details: ProjectDetails | null;
  budget: bigint;
  funded: bigint;
  projectAllocated: bigint;
  vaultBalance: bigint;
  unallocatedVault: bigint;
  coverageBps: number;
  atRisk: number;
  nodes: DeliverableView[];
  pendingAmendment: AmendmentView | null;
  platformAdmin: string;
}

export interface ImpactReport {
  timestamp: string;
  action: string;
  actorAlias: string;
  actorRole: ActorRole;
  txHash: string;
  summary: string;
  diffs: string[];
  unlockedLanes: string[];
}

export interface TxLogEntry {
  time: string;
  actor: string;
  fn: string;
  impact: string;
  txHash: string;
}

export interface LastBellPush {
  txHash: string;
  projectId: number;
  amendmentId: number;
  amountStroops: bigint;
}
