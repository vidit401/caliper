export type VerdictStatus = "accepted" | "refused" | "holes" | "limit" | "error" | "unchecked";

export type NativeVerifyStatus = "verified" | "failed" | "unavailable";

export type SyncStatus = "synced" | "drifted";

export interface SyncMismatch {
  kind: "constant" | "struct" | "function" | "expression" | "branch";
  symbol: string;
  rtSnippet: string;
  anttSnippet: string;
  reason: string;
}

export interface SourceSpecSyncResult {
  status: SyncStatus;
  rtSha256: string;
  anttSha256: string;
  checkedConstants: number;
  checkedStructs: number;
  checkedFunctions: number;
  mismatches: SyncMismatch[];
}

export interface ContractClause {
  id: string;
  fnName: string;
  kind: "requires" | "ensures";
  rtLineStart: number;
  rtLineEnd: number;
  clauseText: string;
  theorem: string;
  anttLineStart: number;
  anttLineEnd: number;
  tactic: "omega" | "grind" | "refl" | "simp" | "rw";
  unfolds: string[];
}

export interface PolicyParameter {
  key: string;
  label: string;
  unit: string;
  defaultValue: number;
  currentValue: number;
  min: number;
  max: number;
  safeMax: number;
  step: number;
  rtPattern: string;
  anttPattern: string;
}

export interface FaultMutation {
  id: string;
  name: string;
  severity: "critical" | "high" | "medium";
  targetTheorem: string;
  description: string;
  find: string;
  replace: string;
}

export interface EvaluatorInputDef {
  key: string;
  label: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
}

export interface EvaluatorConfig {
  inputs: EvaluatorInputDef[];
  probeTemplate: string;
  probeType: string;
  supplyTemplate: string;
}

export interface CrateFileEntry {
  relPath: string;
  label: string;
  language: "rattle" | "antt" | "bazel" | "docker" | "json";
  editable: boolean;
  content: string;
  lineCount: number;
}

export interface UnfoldingGraphNode {
  id: string;
  label: string;
  kind: "param" | "spec" | "theorem" | "fn";
  tactic?: string;
}

export interface UnfoldingGraphEdge {
  from: string;
  to: string;
}

export interface KernelMeta {
  id: string;
  name: string;
  domain: string;
  crateName: string;
  target: string;
  summary: string;
  clauses: ContractClause[];
  parameters: Omit<PolicyParameter, "currentValue">[];
  mutations: FaultMutation[];
  evaluator: EvaluatorConfig;
}

export interface KernelLastVerdict {
  status: VerdictStatus;
  exitCode: number;
  durationMs: number;
  checkedAt: string;
  sha256: string;
  rtSha256?: string;
  anttSha256?: string;
  stale: boolean;
  theoremCount: number;
}

export interface KernelSummary {
  id: string;
  name: string;
  domain: string;
  crateName: string;
  target: string;
  summary: string;
  clauseCount: number;
  mutationCount: number;
  parameterCount: number;
  rtLines: number;
  anttLines: number;
  syncStatus: SyncStatus;
  syncMismatchCount: number;
  rtSha256: string;
  anttSha256: string;
  lastVerdict: KernelLastVerdict | null;
}

export interface KernelDetail extends KernelSummary {
  clauses: ContractClause[];
  parameters: PolicyParameter[];
  mutations: FaultMutation[];
  evaluator: EvaluatorConfig;
  files: CrateFileEntry[];
  sync: SourceSpecSyncResult;
  graph: {
    nodes: UnfoldingGraphNode[];
    edges: UnfoldingGraphEdge[];
  };
}

export interface VerifyDiagnostic {
  severity: "error" | "goal" | "info";
  message: string;
  line?: number;
  column?: number;
}

export interface NativeVerifyOutput {
  status: NativeVerifyStatus;
  exitCode: number | null;
  durationMs: number;
  command: string | null;
  message: string;
  stdout: string;
  stderr: string;
}

export interface VerifyResult {
  kernelId: string;
  status: VerdictStatus;
  exitCode: number;
  durationMs: number;
  command: string;
  stdout: string;
  stderr: string;
  sha256: string;
  rtSha256: string;
  anttSha256: string;
  theoremCount: number;
  diagnostics: VerifyDiagnostic[];
  sync: SourceSpecSyncResult;
  nativeVerification: NativeVerifyOutput;
  checkedAt: string;
  auditId: string;
}

export interface ProbeResult {
  kernelId: string;
  symbol: string;
  exitCode: number;
  durationMs: number;
  typeOutput: string;
  stderr: string;
}

export interface EvaluateResult {
  kernelId: string;
  inputs: Record<string, number>;
  primaryExpr: string;
  primaryNormalForm: string;
  secondaryExpr: string;
  secondaryNormalForm: string;
  durationMs: number;
  exitCode: number;
  stderr: string;
  auditId: string;
}

export interface MutationResult {
  kernelId: string;
  mutationId: string;
  mutationName: string;
  targetTheorem: string;
  caughtByKernel: boolean;
  exitCode: number;
  durationMs: number;
  stdout: string;
  stderr: string;
  counterexampleLines: string[];
  auditId: string;
}

export interface CertificateResult {
  kernelId: string;
  theorem: string;
  exitCode: number;
  durationMs: number;
  sha256: string;
  rtSha256: string;
  anttSha256: string;
  syncStatus: SyncStatus;
  standaloneTerm: string;
  typeSignature: string;
  stderr: string;
  generatedAt: string;
  auditId: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: "verify" | "mutate" | "evaluate" | "synthesize" | "certificate" | "reset";
  kernelId: string;
  kernelName: string;
  status: VerdictStatus | "caught" | "escaped";
  exitCode: number;
  durationMs: number;
  sha256: string;
  rtSha256?: string;
  anttSha256?: string;
  syncStatus?: SyncStatus;
  detail: string;
}

export interface ToolchainInfo {
  anttAvailable: boolean;
  anttPath: string;
  anttVersion: string;
  nativeRattleAvailable: boolean;
  nativeRattleReason: string;
  readOnlyMode: boolean;
  authEnabled: boolean;
  hostArch: string;
  hostPlatform: string;
  rattleTarget: string;
  stdLibReady: boolean;
  nativeLibReady: boolean;
}
