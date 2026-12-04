export type SubsystemId =
  | 'power'
  | 'memory_cpu'
  | 'display'
  | 'storage'
  | 'os_software'
  | 'thermal'
  | 'network';

export type DeviceType = 'Desktop PC' | 'Laptop' | 'Workstation' | 'Any';
export type OperatingSystem = 'Windows 11/10' | 'Linux' | 'macOS' | 'BIOS / Pre-Boot' | 'Any';
export type SeverityLevel = 'Critical' | 'High' | 'Moderate' | 'Low';

export interface Symptom {
  id: string;
  label: string;
  subsystem: SubsystemId;
  domainType: 'Hardware' | 'Software';
  description: string;
}

export interface DiagnosticRule {
  id: string;
  title: string;
  subsystem: SubsystemId;
  domainType: 'Hardware' | 'Software';
  requiredSymptoms: string[];
  optionalSymptoms: string[];
  deviceConstraint: DeviceType;
  osConstraint: OperatingSystem;
  errorKeywords: string[];
  certaintyFactor: number; // 0.0 to 1.0
  severity: SeverityLevel;
  diagnosis: string;
  explanation: string;
  recommendedActions: string[];
  safetyPrecaution: string;
  estimatedMinutes: number;
  active: boolean;
  fireCount: number;
}

export interface TroubleshootingCase {
  id: string;
  title: string;
  subsystem: SubsystemId;
  domainType: 'Hardware' | 'Software';
  deviceType: Exclude<DeviceType, 'Any'>;
  os: Exclude<OperatingSystem, 'Any'>;
  symptoms: string[];
  errorCode: string;
  rootCause: string;
  solutionApplied: string;
  adaptationNotes: string;
  outcome: 'Resolved' | 'Partial' | 'Escalated';
  resolutionMinutes: number;
  resolvedBy: string;
  recordedDate: string;
}

export interface DiagnosticQuery {
  symptoms: string[];
  deviceType: DeviceType;
  os: OperatingSystem;
  subsystemHint: SubsystemId | 'all';
  errorCode: string;
  notes: string;
}

export interface InferenceTraceStep {
  stepNumber: number;
  phase: 'Working Memory' | 'Rule Matching' | 'Conflict Resolution' | 'Conclusion';
  detail: string;
}

export interface FiredRuleResult {
  rule: DiagnosticRule;
  matchedRequired: string[];
  matchedOptional: string[];
  missingRequired: string[];
  coverage: number; // 0..1
  effectiveCertainty: number; // 0..1
  exactMatch: boolean;
}

export interface RuleInferenceOutput {
  firedRules: FiredRuleResult[];
  partialCandidates: FiredRuleResult[];
  nextSuggestedSymptoms: { symptomId: string; label: string; reason: string }[];
  trace: InferenceTraceStep[];
}

export interface CaseMatchResult {
  caseRecord: TroubleshootingCase;
  totalSimilarity: number; // 0..1
  breakdown: {
    symptomScore: number;
    subsystemScore: number;
    deviceScore: number;
    osScore: number;
    errorScore: number;
  };
  sharedSymptoms: string[];
  adaptationSteps: string[];
}

export interface TestScenario {
  id: string;
  name: string;
  description: string;
  query: DiagnosticQuery;
  expectedRuleId: string;
  expectedSubsystem: SubsystemId;
}

export interface TestEvaluationFeedback {
  id: string;
  evaluatorName: string;
  role: 'Instructor' | 'Lab Technician' | 'Student Tester' | 'Group Member';
  scenarioTested: string;
  accuracyRating: number; // 1-5
  usabilityRating: number; // 1-5
  appropriateness: 'Appropriate' | 'Partially Appropriate' | 'Needs Refinement';
  limitationsObserved: string;
  feedbackNotes: string;
  recordedDate: string;
}

export interface GroupMember {
  slot: number;
  fullName: string;
  studentId: string;
  primaryRole: string;
  caseMethodStage:
    | 'System Development'
    | 'Case Library Development'
    | 'System Operation'
    | 'Database Mining'
    | 'Project Management'
    | 'Knowledge Transfer'
    | 'Testing & Evaluation';
  assignedModule: string;
}

export interface ProjectMeta {
  university: string;
  school: string;
  department: string;
  course: string;
  projectTitle: string;
  submissionDate: string;
  groupName: string;
  instructorName: string;
}

export interface DiagnosticLogEntry {
  id: string;
  timestamp: string;
  deviceType: DeviceType;
  os: OperatingSystem;
  symptomIds: string[];
  topRuleId: string | null;
  topCaseId: string | null;
  subsystem: SubsystemId | 'unknown';
  confidence: number;
}

export interface KnowledgeStore {
  projectMeta: ProjectMeta;
  groupMembers: GroupMember[];
  rules: DiagnosticRule[];
  cases: TroubleshootingCase[];
  evaluations: TestEvaluationFeedback[];
  diagnosticLogs: DiagnosticLogEntry[];
}
