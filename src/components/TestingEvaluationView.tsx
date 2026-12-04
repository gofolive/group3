import { useMemo, useState } from 'react';
import { CheckCircle2, Play, XCircle } from 'lucide-react';
import { runCaseReasoning, runRuleInference } from '../engine/inference.ts';
import { SUBSYSTEM_META, TEST_SCENARIOS } from '../engine/seedData.ts';
import type {
  DiagnosticRule,
  TestEvaluationFeedback,
  TroubleshootingCase,
} from '../types/knowledge.ts';

interface TestingEvaluationViewProps {
  rules: DiagnosticRule[];
  cases: TroubleshootingCase[];
  evaluations: TestEvaluationFeedback[];
  onAddEvaluation: (
    payload: Omit<TestEvaluationFeedback, 'id' | 'recordedDate'>
  ) => Promise<void>;
}

interface ScenarioRunResult {
  scenarioId: string;
  name: string;
  description: string;
  expectedRuleId: string;
  actualRuleId: string | null;
  actualCertainty: number;
  topCaseId: string | null;
  topCaseSim: number;
  passed: boolean;
}

export function TestingEvaluationView({
  rules,
  cases,
  evaluations,
  onAddEvaluation,
}: TestingEvaluationViewProps) {
  const [hasRunSuite, setHasRunSuite] = useState(true);
  const [evaluatorName, setEvaluatorName] = useState('');
  const [role, setRole] = useState<TestEvaluationFeedback['role']>('Lab Technician');
  const [scenarioTested, setScenarioTested] = useState('');
  const [accuracyRating, setAccuracyRating] = useState(5);
  const [usabilityRating, setUsabilityRating] = useState(5);
  const [appropriateness, setAppropriateness] =
    useState<TestEvaluationFeedback['appropriateness']>('Appropriate');
  const [limitationsObserved, setLimitationsObserved] = useState('');
  const [feedbackNotes, setFeedbackNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const scenarioResults: ScenarioRunResult[] = useMemo(() => {
    if (!hasRunSuite) return [];
    return TEST_SCENARIOS.map((sc) => {
      const ruleRes = runRuleInference(sc.query, rules);
      const caseRes = runCaseReasoning(sc.query, cases);
      const topRule = ruleRes.firedRules[0] ?? null;
      const topCase = caseRes[0] ?? null;
      const actualRuleId = topRule ? topRule.rule.id : null;

      return {
        scenarioId: sc.id,
        name: sc.name,
        description: sc.description,
        expectedRuleId: sc.expectedRuleId,
        actualRuleId,
        actualCertainty: topRule ? topRule.effectiveCertainty : 0,
        topCaseId: topCase ? topCase.caseRecord.id : null,
        topCaseSim: topCase ? topCase.totalSimilarity : 0,
        passed: actualRuleId === sc.expectedRuleId,
      };
    });
  }, [hasRunSuite, rules, cases]);

  const passedCount = scenarioResults.filter((r) => r.passed).length;
  const accuracyPct =
    scenarioResults.length > 0
      ? Math.round((passedCount / scenarioResults.length) * 100)
      : 0;

  const avgAccuracyRating =
    evaluations.length > 0
      ? (evaluations.reduce((s, e) => s + e.accuracyRating, 0) / evaluations.length).toFixed(1)
      : '0.0';
  const avgUsabilityRating =
    evaluations.length > 0
      ? (evaluations.reduce((s, e) => s + e.usabilityRating, 0) / evaluations.length).toFixed(1)
      : '0.0';

  const handleSubmitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evaluatorName.trim() || !scenarioTested.trim()) return;
    setSubmitting(true);
    try {
      await onAddEvaluation({
        evaluatorName: evaluatorName.trim(),
        role,
        scenarioTested: scenarioTested.trim(),
        accuracyRating: Number(accuracyRating),
        usabilityRating: Number(usabilityRating),
        appropriateness,
        limitationsObserved: limitationsObserved.trim() || 'None reported.',
        feedbackNotes: feedbackNotes.trim() || 'Recommended actions verified.',
      });
      setEvaluatorName('');
      setScenarioTested('');
      setLimitationsObserved('');
      setFeedbackNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Evaluation Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Scenario Test Accuracy</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {passedCount}/{scenarioResults.length} ({accuracyPct}%)
          </div>
          <div className="mt-1 text-xs text-slate-500">Automated benchmark suite</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Participant Accuracy Score</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {avgAccuracyRating} / 5.0
          </div>
          <div className="mt-1 text-xs text-slate-500">Mean tester rating</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Participant Usability Score</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {avgUsabilityRating} / 5.0
          </div>
          <div className="mt-1 text-xs text-slate-500">Mean UX clarity rating</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Recorded Evaluations</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {evaluations.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Verified participant sessions</div>
        </div>
      </div>

      {/* Automated Verification Suite */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Automated Scenario Verification Suite
            </h2>
            <p className="text-xs text-slate-500">
              Executes live IF–THEN forward chaining and CBR retrieval against 8 benchmark fault
              scenarios
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHasRunSuite(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Re-Run All 8 Scenarios
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="px-4 py-2.5">Test ID</th>
                <th className="px-4 py-2.5">Scenario</th>
                <th className="px-4 py-2.5">Subsystem</th>
                <th className="px-4 py-2.5">Expected Rule</th>
                <th className="px-4 py-2.5">Actual Rule</th>
                <th className="px-4 py-2.5 text-right">CF</th>
                <th className="px-4 py-2.5">Top CBR Match</th>
                <th className="px-4 py-2.5">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scenarioResults.map((res, idx) => (
                <tr key={res.scenarioId} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono font-semibold text-slate-700 whitespace-nowrap">
                    {res.scenarioId}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-slate-900">{res.name}</div>
                    <div className="text-[11px] text-slate-500">{res.description}</div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">
                    {SUBSYSTEM_META[TEST_SCENARIOS[idx].expectedSubsystem].shortLabel}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700 whitespace-nowrap">
                    {res.expectedRuleId}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-blue-700 whitespace-nowrap">
                    {res.actualRuleId ?? 'None'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                    {(res.actualCertainty * 100).toFixed(0)}%
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                    {res.topCaseId ?? '—'} ({(res.topCaseSim * 100).toFixed(0)}%)
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {res.passed ? (
                      <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pass
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-red-700">
                        <XCircle className="h-3.5 w-3.5" />
                        Fail
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* System Limitations & Participant Feedback */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Identified System Limitations (Section 4.D)
          </h3>
          <ul className="space-y-2.5 text-xs leading-relaxed text-slate-700">
            <li>
              <strong className="text-slate-900">1. Manual Symptom Entry:</strong> The system relies
              on user or technician observation rather than reading live motherboard POST telemetry or
              Windows Event Viewer logs directly.
            </li>
            <li>
              <strong className="text-slate-900">2. Compound Multi-Fault Isolation:</strong> If
              two independent hardware failures occur simultaneously (e.g., damaged PSU and corrupted
              OS boot sector), rules resolve sequentially after the primary power fault is cleared.
            </li>
            <li>
              <strong className="text-slate-900">3. Board-Level Micro-Soldering Scope:</strong>{' '}
              Diagnoses identify component-level faults (e.g., blown backlight fuse) and appropriately
              escalate schematic micro-soldering to an electronics bench.
            </li>
            <li>
              <strong className="text-slate-900">4. Knowledge Base Maintenance:</strong> Newly
              released OS builds or proprietary OEM beep patterns require periodic rule authoring by
              knowledge curators.
            </li>
          </ul>
        </div>

        <div className="space-y-5 rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Test Participant Evaluation & Feedback Log
            </h3>
            <p className="text-xs text-slate-500">
              Record feedback from instructors, lab technicians, or student testers
            </p>
          </div>

          <form
            onSubmit={handleSubmitEvaluation}
            className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Participant Name
                </label>
                <input
                  type="text"
                  required
                  value={evaluatorName}
                  onChange={(e) => setEvaluatorName(e.target.value)}
                  placeholder="e.g., Abebe Kebede"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as TestEvaluationFeedback['role'])}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="Instructor">Instructor</option>
                  <option value="Lab Technician">Lab Technician</option>
                  <option value="Student Tester">Student Tester</option>
                  <option value="Group Member">Group Member</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Appropriateness
                </label>
                <select
                  value={appropriateness}
                  onChange={(e) =>
                    setAppropriateness(
                      e.target.value as TestEvaluationFeedback['appropriateness']
                    )
                  }
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="Appropriate">Appropriate</option>
                  <option value="Partially Appropriate">Partially Appropriate</option>
                  <option value="Needs Refinement">Needs Refinement</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Scenario Tested
                </label>
                <input
                  type="text"
                  required
                  value={scenarioTested}
                  onChange={(e) => setScenarioTested(e.target.value)}
                  placeholder="e.g., Dead Desktop PSU Test"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Accuracy (1–5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={accuracyRating}
                  onChange={(e) => setAccuracyRating(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Usability (1–5)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={usabilityRating}
                  onChange={(e) => setUsabilityRating(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={limitationsObserved}
                onChange={(e) => setLimitationsObserved(e.target.value)}
                placeholder="Observed limitations (optional)"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={feedbackNotes}
                onChange={(e) => setFeedbackNotes(e.target.value)}
                placeholder="Participant comments & verdict"
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="rounded-md bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
              >
                {submitting ? 'Recording...' : 'Record Participant Feedback'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100">
            {evaluations.map((ev) => (
              <div key={ev.id} className="py-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-slate-900">
                    {ev.evaluatorName}{' '}
                    <span className="font-normal text-slate-500">
                      · {ev.role} · {ev.recordedDate}
                    </span>
                  </div>
                  <div className="font-mono text-slate-700 tabular-nums">
                    Accuracy {ev.accuracyRating}/5 · Usability {ev.usabilityRating}/5 ·{' '}
                    <span className="font-sans font-medium text-emerald-700">
                      {ev.appropriateness}
                    </span>
                  </div>
                </div>
                <div className="mt-1 font-medium text-slate-800">
                  Tested: {ev.scenarioTested}
                </div>
                <p className="mt-1 text-slate-600">{ev.feedbackNotes}</p>
                {ev.limitationsObserved && ev.limitationsObserved !== 'None reported.' && (
                  <p className="mt-0.5 text-[11px] text-amber-800">
                    Limitation noted: {ev.limitationsObserved}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
