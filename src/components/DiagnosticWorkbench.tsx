import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  RotateCcw,
  Search,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import {
  getSymptomLabel,
  runCaseReasoning,
  runRuleInference,
} from '../engine/inference.ts';
import { SUBSYSTEM_META, SYMPTOMS, TEST_SCENARIOS } from '../engine/seedData.ts';
import type {
  DeviceType,
  DiagnosticQuery,
  DiagnosticRule,
  OperatingSystem,
  SeverityLevel,
  SubsystemId,
  TroubleshootingCase,
} from '../types/knowledge.ts';
import { SubsystemDiagram } from './SubsystemDiagram.tsx';

interface DiagnosticWorkbenchProps {
  rules: DiagnosticRule[];
  cases: TroubleshootingCase[];
  onLogDiagnostic: (payload: {
    deviceType: DeviceType;
    os: OperatingSystem;
    symptomIds: string[];
    topRuleId: string | null;
    topCaseId: string | null;
    subsystem: SubsystemId | 'unknown';
    confidence: number;
  }) => Promise<void>;
  onRetainCase: (newCase: Omit<TroubleshootingCase, 'id' | 'recordedDate'>) => Promise<void>;
}

type ResultTab = 'rule_based' | 'cbr' | 'trace';

function getSeverityStyle(severity: SeverityLevel) {
  switch (severity) {
    case 'Critical':
      return { text: 'text-red-700', bg: 'bg-red-50', label: 'Critical Severity' };
    case 'High':
      return { text: 'text-red-600', bg: 'bg-red-50', label: 'High Severity' };
    case 'Moderate':
      return { text: 'text-amber-700', bg: 'bg-amber-50', label: 'Moderate Severity' };
    case 'Low':
      return { text: 'text-emerald-700', bg: 'bg-emerald-50', label: 'Low Severity' };
  }
}

export function DiagnosticWorkbench({
  rules,
  cases,
  onLogDiagnostic,
  onRetainCase,
}: DiagnosticWorkbenchProps) {
  const [query, setQuery] = useState<DiagnosticQuery>({
    symptoms: ['fans_spin_no_post', 'beep_code_memory'],
    deviceType: 'Desktop PC',
    os: 'BIOS / Pre-Boot',
    subsystemHint: 'all',
    errorCode: '3 beeps',
    notes: '',
  });

  const [symptomSearch, setSymptomSearch] = useState('');
  const [activeTab, setActiveTab] = useState<ResultTab>('rule_based');
  const [savingLog, setSavingLog] = useState(false);
  const [logSavedNotice, setLogSavedNotice] = useState<string | null>(null);

  // CBR Retain state
  const [showRetainForm, setShowRetainForm] = useState(false);
  const [retainTitle, setRetainTitle] = useState('');
  const [retainRootCause, setRetainRootCause] = useState('');
  const [retainSolution, setRetainSolution] = useState('');
  const [retainAdaptation, setRetainAdaptation] = useState('');
  const [retainMinutes, setRetainMinutes] = useState(20);
  const [retainAuthor, setRetainAuthor] = useState('Group Diagnostic Session');
  const [retaining, setRetaining] = useState(false);

  const ruleOutput = useMemo(() => runRuleInference(query, rules), [query, rules]);
  const caseMatches = useMemo(() => runCaseReasoning(query, cases), [query, cases]);

  const symptomCountsBySubsystem = useMemo(() => {
    const counts: Record<SubsystemId, number> = {
      power: 0,
      memory_cpu: 0,
      display: 0,
      storage: 0,
      os_software: 0,
      thermal: 0,
      network: 0,
    };
    for (const sId of query.symptoms) {
      const s = SYMPTOMS.find((item) => item.id === sId);
      if (s) counts[s.subsystem] += 1;
    }
    return counts;
  }, [query.symptoms]);

  const filteredSymptoms = useMemo(() => {
    const search = symptomSearch.trim().toLowerCase();
    return SYMPTOMS.filter((s) => {
      if (query.subsystemHint !== 'all' && s.subsystem !== query.subsystemHint) {
        return false;
      }
      if (!search) return true;
      return (
        s.label.toLowerCase().includes(search) ||
        s.description.toLowerCase().includes(search) ||
        SUBSYSTEM_META[s.subsystem].label.toLowerCase().includes(search)
      );
    });
  }, [query.subsystemHint, symptomSearch]);

  const toggleSymptom = (id: string) => {
    setLogSavedNotice(null);
    setQuery((prev) => ({
      ...prev,
      symptoms: prev.symptoms.includes(id)
        ? prev.symptoms.filter((item) => item !== id)
        : [...prev.symptoms, id],
    }));
  };

  const resetDiagnosis = () => {
    setLogSavedNotice(null);
    setShowRetainForm(false);
    setQuery({
      symptoms: [],
      deviceType: 'Any',
      os: 'Any',
      subsystemHint: 'all',
      errorCode: '',
      notes: '',
    });
  };

  const loadPresetScenario = (scenarioIndex: number) => {
    const scenario = TEST_SCENARIOS[scenarioIndex];
    if (!scenario) return;
    setLogSavedNotice(null);
    setShowRetainForm(false);
    setQuery({ ...scenario.query });
  };

  const handleRecordSession = async () => {
    if (query.symptoms.length === 0) return;
    setSavingLog(true);
    try {
      const topRule = ruleOutput.firedRules[0];
      const topCase = caseMatches[0];
      const inferredSubsystem: SubsystemId | 'unknown' =
        topRule?.rule.subsystem ??
        topCase?.caseRecord.subsystem ??
        (query.subsystemHint !== 'all' ? query.subsystemHint : 'unknown');
      const confidence = topRule?.effectiveCertainty ?? topCase?.totalSimilarity ?? 0;

      await onLogDiagnostic({
        deviceType: query.deviceType,
        os: query.os,
        symptomIds: query.symptoms,
        topRuleId: topRule?.rule.id ?? null,
        topCaseId: topCase?.caseRecord.id ?? null,
        subsystem: inferredSubsystem,
        confidence,
      });
      setLogSavedNotice('Diagnostic session logged to mining history.');
    } finally {
      setSavingLog(false);
    }
  };

  const openRetainModal = () => {
    const topRule = ruleOutput.firedRules[0]?.rule;
    setRetainTitle(
      topRule
        ? `${query.deviceType === 'Any' ? 'System' : query.deviceType}: ${topRule.title}`
        : `Troubleshot ${query.deviceType === 'Any' ? 'Computer' : query.deviceType} Fault`
    );
    setRetainRootCause(topRule?.diagnosis ?? '');
    setRetainSolution(topRule ? topRule.recommendedActions.slice(0, 2).join(' ') : '');
    setRetainAdaptation('Verified during live diagnostic session.');
    setRetainMinutes(topRule?.estimatedMinutes ?? 20);
    setShowRetainForm(true);
  };

  const submitRetainCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retainTitle.trim() || !retainRootCause.trim() || !retainSolution.trim()) return;
    setRetaining(true);
    try {
      const topRule = ruleOutput.firedRules[0]?.rule;
      const inferredSubsystem: SubsystemId =
        topRule?.subsystem ??
        (query.subsystemHint !== 'all' ? query.subsystemHint : 'os_software');

      await onRetainCase({
        title: retainTitle.trim(),
        subsystem: inferredSubsystem,
        domainType: SUBSYSTEM_META[inferredSubsystem].domainType,
        deviceType: query.deviceType === 'Any' ? 'Desktop PC' : query.deviceType,
        os: query.os === 'Any' ? 'Windows 11/10' : query.os,
        symptoms: query.symptoms,
        errorCode: query.errorCode.trim() || 'NONE',
        rootCause: retainRootCause.trim(),
        solutionApplied: retainSolution.trim(),
        adaptationNotes: retainAdaptation.trim() || 'Retained directly from expert system session.',
        outcome: 'Resolved',
        resolutionMinutes: Number(retainMinutes) || 20,
        resolvedBy: retainAuthor.trim() || 'Group Member',
      });
      setShowRetainForm(false);
      setLogSavedNotice('New solved case retained into Case Library (CBR Step 4 complete).');
    } finally {
      setRetaining(false);
    }
  };

  const primaryRuleResult = ruleOutput.firedRules[0];

  return (
    <div className="space-y-6">
      {/* Interactive Subsystem Topology */}
      <SubsystemDiagram
        selectedSubsystem={query.subsystemHint}
        onSelectSubsystem={(sub) => setQuery((prev) => ({ ...prev, subsystemHint: sub }))}
        symptomCountsBySubsystem={symptomCountsBySubsystem}
      />

      {/* Quick Scenario Presets for Testing & Live Demo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-600">Quick Problem Presets:</span>
          {TEST_SCENARIOS.slice(0, 5).map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => loadPresetScenario(idx)}
              className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              {sc.name}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={resetDiagnosis}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear Inputs
        </button>
      </div>

      {/* Main 2-Column Diagnostic Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Symptom & Context Intake */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                1. Symptom & Environment Intake
              </h2>
              <p className="text-xs text-slate-500">
                Select observed symptoms and hardware context ({query.symptoms.length} selected)
              </p>
            </div>
          </div>

          {/* Device & OS Selectors */}
          <div className="mb-4 grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="device-select"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Device Type
              </label>
              <select
                id="device-select"
                value={query.deviceType}
                onChange={(e) =>
                  setQuery((prev) => ({ ...prev, deviceType: e.target.value as DeviceType }))
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Any">Any Hardware</option>
                <option value="Desktop PC">Desktop PC</option>
                <option value="Laptop">Laptop</option>
                <option value="Workstation">Workstation</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="os-select"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Operating State / OS
              </label>
              <select
                id="os-select"
                value={query.os}
                onChange={(e) =>
                  setQuery((prev) => ({ ...prev, os: e.target.value as OperatingSystem }))
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Any">Any OS / State</option>
                <option value="Windows 11/10">Windows 11 / 10</option>
                <option value="Linux">Linux</option>
                <option value="macOS">macOS</option>
                <option value="BIOS / Pre-Boot">BIOS / Pre-Boot</option>
              </select>
            </div>
          </div>

          {/* Error Code / Beep Pattern */}
          <div className="mb-4">
            <label
              htmlFor="error-code-input"
              className="mb-1 block text-xs font-medium text-slate-700"
            >
              Error Code, Stop Message, or Beep Pattern
            </label>
            <input
              id="error-code-input"
              type="text"
              value={query.errorCode}
              onChange={(e) => setQuery((prev) => ({ ...prev, errorCode: e.target.value }))}
              placeholder="e.g., 3 beeps, CRITICAL_PROCESS_DIED, 169.254, overheat"
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Symptom Search */}
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={symptomSearch}
              onChange={(e) => setSymptomSearch(e.target.value)}
              placeholder="Filter symptoms (e.g., fan, screen, boot, Wi-Fi)..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Symptom Checklist */}
          <div className="max-h-[440px] divide-y divide-slate-100 overflow-y-auto rounded-md border border-slate-200">
            {filteredSymptoms.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No symptoms match your filter. Reset subsystem or search query.
              </div>
            ) : (
              filteredSymptoms.map((symptom) => {
                const checked = query.symptoms.includes(symptom.id);
                return (
                  <label
                    key={symptom.id}
                    className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors ${
                      checked ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSymptom(symptom.id)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900">
                        {symptom.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {SUBSYSTEM_META[symptom.subsystem].shortLabel} · {symptom.domainType}
                      </div>
                    </div>
                  </label>
                );
              })
            )}
          </div>
        </section>

        {/* Right Column: Dual Reasoning Output */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          {/* Header & Segmented View Switcher */}
          <div className="mb-5 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                2. Expert Diagnosis & Solution Recommendation
              </h2>
              <p className="text-xs text-slate-500">
                Dual-engine evaluation: Forward-chaining IF-THEN rules & Case-Based Reasoning
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setActiveTab('rule_based')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'rule_based'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rule-Based ({ruleOutput.firedRules.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('cbr')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'cbr'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                CBR Cases ({caseMatches.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('trace')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'trace'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Inference Trace
              </button>
            </div>
          </div>

          {query.symptoms.length === 0 ? (
            <div className="py-16 text-center">
              <Cpu className="mx-auto mb-3 h-8 w-8 text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-900">
                Select Observed Symptoms to Begin Diagnosis
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
                Check one or more hardware or software symptoms on the left, or choose a quick
                preset above to run the IF-THEN inference engine and CBR similarity matcher.
              </p>
            </div>
          ) : (
            <>
              {/* Action Toolbar inside Results */}
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md bg-slate-50 px-3.5 py-2.5">
                <div className="text-xs text-slate-600">
                  Selected facts:{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {query.symptoms.length}
                  </span>{' '}
                  · {query.deviceType} · {query.os}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingLog}
                    onClick={handleRecordSession}
                    className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {savingLog ? 'Logging...' : 'Confirm & Log Diagnosis'}
                  </button>
                  <button
                    type="button"
                    onClick={openRetainModal}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Retain as Case
                  </button>
                </div>
              </div>

              {logSavedNotice && (
                <div className="mb-4 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  <span>{logSavedNotice}</span>
                </div>
              )}

              {/* CBR Retain Case Inline Form */}
              {showRetainForm && (
                <form
                  onSubmit={submitRetainCase}
                  className="mb-6 space-y-3 rounded-lg border border-blue-200 bg-blue-50/40 p-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      CBR Retain Step: Save Solved Problem to Case Library
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowRetainForm(false)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Case Title
                      </label>
                      <input
                        type="text"
                        required
                        value={retainTitle}
                        onChange={(e) => setRetainTitle(e.target.value)}
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Resolution Time (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={480}
                        value={retainMinutes}
                        onChange={(e) => setRetainMinutes(Number(e.target.value))}
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Confirmed Root Cause
                    </label>
                    <input
                      type="text"
                      required
                      value={retainRootCause}
                      onChange={(e) => setRetainRootCause(e.target.value)}
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700">
                      Applied Solution & Outcome
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={retainSolution}
                      onChange={(e) => setRetainSolution(e.target.value)}
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Adaptation Notes (CBR Reuse Guidance)
                      </label>
                      <input
                        type="text"
                        value={retainAdaptation}
                        onChange={(e) => setRetainAdaptation(e.target.value)}
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Resolved By (Technician / Student)
                      </label>
                      <input
                        type="text"
                        value={retainAuthor}
                        onChange={(e) => setRetainAuthor(e.target.value)}
                        className="w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={retaining}
                      className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                      {retaining ? 'Saving Case...' : 'Save to Case Library'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 1: RULE-BASED INFERENCE */}
              {activeTab === 'rule_based' && (
                <div className="space-y-6">
                  {primaryRuleResult ? (
                    <div className="space-y-5">
                      {/* Primary Rule Conclusion */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-blue-700">
                            {primaryRuleResult.rule.id} · {SUBSYSTEM_META[primaryRuleResult.rule.subsystem].label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-medium ${
                              getSeverityStyle(primaryRuleResult.rule.severity).bg
                            } ${getSeverityStyle(primaryRuleResult.rule.severity).text}`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {getSeverityStyle(primaryRuleResult.rule.severity).label}
                          </span>
                        </div>

                        <h3 className="mt-1.5 text-lg font-semibold text-slate-900">
                          {primaryRuleResult.rule.title}
                        </h3>

                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 tabular-nums">
                          <span>
                            Certainty Factor:{' '}
                            <strong className="font-mono text-slate-900">
                              {(primaryRuleResult.effectiveCertainty * 100).toFixed(0)}%
                            </strong>
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            Est. Fix: {primaryRuleResult.rule.estimatedMinutes} min
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Domain: {primaryRuleResult.rule.domainType}</span>
                        </div>

                        <p className="mt-3 text-sm leading-relaxed text-slate-700">
                          {primaryRuleResult.rule.diagnosis}
                        </p>
                      </div>

                      {/* IF-THEN Rule Justification */}
                      <div className="border-t border-slate-100 pt-4">
                        <h4 className="text-xs font-semibold text-slate-900">
                          IF–THEN Rule Justification
                        </h4>
                        <p className="mt-1.5 font-mono text-xs leading-relaxed text-slate-700">
                          {primaryRuleResult.rule.explanation}
                        </p>
                      </div>

                      {/* Recommended Corrective Actions */}
                      <div className="border-t border-slate-100 pt-4">
                        <h4 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                          <Wrench className="h-3.5 w-3.5 text-blue-700" />
                          Step-by-Step Corrective Actions
                        </h4>
                        <ol className="space-y-2">
                          {primaryRuleResult.rule.recommendedActions.map((step, i) => (
                            <li
                              key={i}
                              className="flex items-start gap-3 text-xs leading-relaxed text-slate-700"
                            >
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                                {i + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          ))}
                        </ol>
                      </div>

                      {/* Safety Precaution */}
                      <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3">
                        <div className="flex items-start gap-2 text-xs text-amber-900">
                          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                          <div>
                            <span className="font-semibold">Safety Precaution: </span>
                            {primaryRuleResult.rule.safetyPrecaution}
                          </div>
                        </div>
                      </div>

                      {/* Secondary Fired Rules */}
                      {ruleOutput.firedRules.length > 1 && (
                        <div className="border-t border-slate-200 pt-4">
                          <h4 className="mb-2 text-xs font-semibold text-slate-900">
                            Additional Matching Rules ({ruleOutput.firedRules.length - 1})
                          </h4>
                          <div className="divide-y divide-slate-100">
                            {ruleOutput.firedRules.slice(1).map((item) => (
                              <div key={item.rule.id} className="py-2.5">
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-medium text-slate-900">
                                    <span className="font-mono text-blue-700">{item.rule.id}</span> ·{' '}
                                    {item.rule.title}
                                  </span>
                                  <span className="font-mono text-slate-600 tabular-nums">
                                    {(item.effectiveCertainty * 100).toFixed(0)}% CF
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-slate-600">{item.rule.diagnosis}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-md border border-slate-200 bg-slate-50 p-4">
                        <h3 className="text-sm font-semibold text-slate-900">
                          No Exact IF-THEN Rule Fired Yet
                        </h3>
                        <p className="mt-1 text-xs text-slate-600">
                          Partial rules match your observations. Confirm an additional distinguishing
                          symptom below or switch to the CBR Cases tab to inspect similar past incidents.
                        </p>
                      </div>

                      {ruleOutput.partialCandidates.length > 0 && (
                        <div className="divide-y divide-slate-100 border-t border-slate-200">
                          {ruleOutput.partialCandidates.map((cand) => (
                            <div key={cand.rule.id} className="py-3">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-900">
                                  <span className="font-mono text-blue-700">{cand.rule.id}</span> ·{' '}
                                  {cand.rule.title}
                                </span>
                                <span className="font-mono text-slate-600 tabular-nums">
                                  {(cand.coverage * 100).toFixed(0)}% antecedent match
                                </span>
                              </div>
                              <p className="mt-1 text-xs text-slate-600">{cand.rule.diagnosis}</p>
                              {cand.missingRequired.length > 0 && (
                                <p className="mt-1 text-[11px] text-amber-700">
                                  Missing confirmation:{' '}
                                  {cand.missingRequired.map(getSymptomLabel).join(', ')}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Next Distinguishing Questions */}
                  {ruleOutput.nextSuggestedSymptoms.length > 0 && (
                    <div className="border-t border-slate-200 pt-4">
                      <h4 className="mb-2 text-xs font-semibold text-slate-900">
                        Recommended Follow-Up Checks (Click to Add Observation)
                      </h4>
                      <div className="space-y-1.5">
                        {ruleOutput.nextSuggestedSymptoms.map((sug) => (
                          <button
                            key={sug.symptomId}
                            type="button"
                            onClick={() => toggleSymptom(sug.symptomId)}
                            className="flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-left text-xs transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                          >
                            <div>
                              <div className="font-medium text-slate-900">{sug.label}</div>
                              <div className="text-[11px] text-slate-500">{sug.reason}</div>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CASE-BASED REASONING */}
              {activeTab === 'cbr' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600">
                    CBR Retrieval ranks past solved incidents using weighted similarity across
                    symptom overlap (58%), subsystem (17%), device (9%), OS (8%), and error code (8%).
                  </p>

                  {caseMatches.length === 0 ? (
                    <div className="rounded-md border border-slate-200 p-8 text-center text-xs text-slate-500">
                      No historical cases share attributes with the current selection.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {caseMatches.map((match) => (
                        <div key={match.caseRecord.id} className="py-4 first:pt-1 last:pb-1">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="text-xs text-slate-500">
                                <span className="font-mono font-semibold text-blue-700">
                                  {match.caseRecord.id}
                                </span>{' '}
                                · {match.caseRecord.deviceType} · {match.caseRecord.os} ·{' '}
                                {match.caseRecord.outcome} ({match.caseRecord.resolutionMinutes} min)
                              </div>
                              <h3 className="mt-1 text-sm font-semibold text-slate-900">
                                {match.caseRecord.title}
                              </h3>
                            </div>
                            <div className="text-right">
                              <div className="font-mono text-base font-bold text-blue-700 tabular-nums">
                                {(match.totalSimilarity * 100).toFixed(1)}%
                              </div>
                              <div className="text-[11px] text-slate-500">Similarity</div>
                            </div>
                          </div>

                          {/* Similarity Breakdown */}
                          <div className="mt-2.5 grid grid-cols-4 gap-2 rounded bg-slate-50 p-2 text-[11px] text-slate-600 tabular-nums">
                            <div>
                              Symptoms:{' '}
                              <span className="font-mono font-semibold text-slate-900">
                                {(match.breakdown.symptomScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div>
                              Subsystem:{' '}
                              <span className="font-mono font-semibold text-slate-900">
                                {(match.breakdown.subsystemScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div>
                              Device:{' '}
                              <span className="font-mono font-semibold text-slate-900">
                                {(match.breakdown.deviceScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div>
                              OS:{' '}
                              <span className="font-mono font-semibold text-slate-900">
                                {(match.breakdown.osScore * 100).toFixed(0)}%
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 space-y-1.5 text-xs">
                            <p className="text-slate-700">
                              <span className="font-semibold text-slate-900">Root Cause: </span>
                              {match.caseRecord.rootCause}
                            </p>
                            <p className="text-slate-700">
                              <span className="font-semibold text-slate-900">Solution Applied: </span>
                              {match.caseRecord.solutionApplied}
                            </p>
                            {match.adaptationSteps.length > 0 && (
                              <div className="pt-1 text-slate-600">
                                <span className="font-semibold text-slate-800">
                                  CBR Reuse / Adaptation Guidance:{' '}
                                </span>
                                {match.adaptationSteps.join(' ')}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: INFERENCE TRACE */}
              {activeTab === 'trace' && (
                <div className="space-y-4">
                  <p className="text-xs text-slate-600">
                    Transparent execution log of the forward-chaining inference engine from working
                    memory initialization through conflict resolution.
                  </p>
                  <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
                    {ruleOutput.trace.map((step) => (
                      <div key={step.stepNumber} className="flex items-start gap-3 p-3.5 text-xs">
                        <span className="font-mono font-semibold text-blue-700 tabular-nums">
                          0{step.stepNumber}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-slate-900">{step.phase}</div>
                          <p className="mt-1 font-mono text-[11px] leading-relaxed text-slate-600">
                            {step.detail}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
