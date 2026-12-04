import { useMemo, useState } from 'react';
import { BarChart3, Database, Plus, Search, Trash2, X } from 'lucide-react';
import { computeKnowledgeMining, getSymptomLabel } from '../engine/inference.ts';
import { SUBSYSTEM_META, SYMPTOMS } from '../engine/seedData.ts';
import type {
  DeviceType,
  KnowledgeStore,
  OperatingSystem,
  SubsystemId,
  TroubleshootingCase,
} from '../types/knowledge.ts';

interface CaseLibraryViewProps {
  store: KnowledgeStore;
  onCreateCase: (newCase: Omit<TroubleshootingCase, 'id' | 'recordedDate'>) => Promise<void>;
  onDeleteCase: (id: string) => Promise<void>;
}

export function CaseLibraryView({
  store,
  onCreateCase,
  onDeleteCase,
}: CaseLibraryViewProps) {
  const [subTab, setSubTab] = useState<'library' | 'mining'>('library');
  const [search, setSearch] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState<SubsystemId | 'all'>('all');
  const [selectedCase, setSelectedCase] = useState<TroubleshootingCase | null>(
    store.cases[0] ?? null
  );
  const [showAddCase, setShowAddCase] = useState(false);

  // New Case Form
  const [title, setTitle] = useState('');
  const [subsystem, setSubsystem] = useState<SubsystemId>('storage');
  const [deviceType, setDeviceType] = useState<Exclude<DeviceType, 'Any'>>('Laptop');
  const [os, setOs] = useState<Exclude<OperatingSystem, 'Any'>>('Windows 11/10');
  const [errorCode, setErrorCode] = useState('');
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [rootCause, setRootCause] = useState('');
  const [solutionApplied, setSolutionApplied] = useState('');
  const [adaptationNotes, setAdaptationNotes] = useState('');
  const [outcome, setOutcome] = useState<'Resolved' | 'Partial' | 'Escalated'>('Resolved');
  const [resolutionMinutes, setResolutionMinutes] = useState(25);
  const [resolvedBy, setResolvedBy] = useState('Group Member 4');
  const [saving, setSaving] = useState(false);

  const mining = useMemo(() => computeKnowledgeMining(store), [store]);

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.cases.filter((c) => {
      if (subsystemFilter !== 'all' && c.subsystem !== subsystemFilter) return false;
      if (!q) return true;
      return (
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.errorCode.toLowerCase().includes(q) ||
        c.rootCause.toLowerCase().includes(q)
      );
    });
  }, [store.cases, search, subsystemFilter]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rootCause.trim() || !solutionApplied.trim() || symptoms.length === 0) {
      return;
    }
    setSaving(true);
    try {
      await onCreateCase({
        title: title.trim(),
        subsystem,
        domainType: SUBSYSTEM_META[subsystem].domainType,
        deviceType,
        os,
        symptoms,
        errorCode: errorCode.trim() || 'NONE',
        rootCause: rootCause.trim(),
        solutionApplied: solutionApplied.trim(),
        adaptationNotes: adaptationNotes.trim() || 'Verify hardware/OS context before applying.',
        outcome,
        resolutionMinutes: Number(resolutionMinutes) || 20,
        resolvedBy: resolvedBy.trim() || 'Lab Technician',
      });
      setTitle('');
      setErrorCode('');
      setSymptoms([]);
      setRootCause('');
      setSolutionApplied('');
      setAdaptationNotes('');
      setShowAddCase(false);
    } finally {
      setSaving(false);
    }
  };

  const maxSubsystemCases = Math.max(
    1,
    ...mining.subsystemDistribution.map((s) => s.caseCount)
  );
  const maxRuleFires = Math.max(1, ...mining.topFiredRules.map((r) => r.fireCount));

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setSubTab('library')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'library'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Case Library ({store.cases.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('mining')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'mining'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Database Mining & Analytics
          </button>
        </div>

        {subTab === 'library' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search case ID, error, or cause..."
                className="w-56 rounded-md border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={subsystemFilter}
              onChange={(e) => setSubsystemFilter(e.target.value as SubsystemId | 'all')}
              className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Subsystems</option>
              {(Object.keys(SUBSYSTEM_META) as SubsystemId[]).map((sub) => (
                <option key={sub} value={sub}>
                  {SUBSYSTEM_META[sub].label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowAddCase((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {showAddCase ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showAddCase ? 'Cancel' : 'Add Historical Case'}
            </button>
          </div>
        )}
      </div>

      {/* SUBTAB 1: CASE LIBRARY */}
      {subTab === 'library' && (
        <>
          {showAddCase && (
            <form
              onSubmit={handleCreateSubmit}
              className="space-y-4 rounded-lg border border-blue-200 bg-white p-5"
            >
              <h3 className="text-sm font-semibold text-slate-900">
                Record New Troubleshooting Case (CBR Case Library)
              </h3>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-700">Case Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Library PC-04 Failed Boot After Power Cut"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Subsystem</label>
                  <select
                    value={subsystem}
                    onChange={(e) => setSubsystem(e.target.value as SubsystemId)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  >
                    {(Object.keys(SUBSYSTEM_META) as SubsystemId[]).map((sub) => (
                      <option key={sub} value={sub}>
                        {SUBSYSTEM_META[sub].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Error Code / Signal
                  </label>
                  <input
                    type="text"
                    value={errorCode}
                    onChange={(e) => setErrorCode(e.target.value)}
                    placeholder="e.g., 0x000000EF"
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Device Type</label>
                  <select
                    value={deviceType}
                    onChange={(e) =>
                      setDeviceType(e.target.value as Exclude<DeviceType, 'Any'>)
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="Desktop PC">Desktop PC</option>
                    <option value="Laptop">Laptop</option>
                    <option value="Workstation">Workstation</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">OS</label>
                  <select
                    value={os}
                    onChange={(e) => setOs(e.target.value as Exclude<OperatingSystem, 'Any'>)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="Windows 11/10">Windows 11/10</option>
                    <option value="Linux">Linux</option>
                    <option value="macOS">macOS</option>
                    <option value="BIOS / Pre-Boot">BIOS / Pre-Boot</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Outcome</label>
                  <select
                    value={outcome}
                    onChange={(e) =>
                      setOutcome(e.target.value as 'Resolved' | 'Partial' | 'Escalated')
                    }
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  >
                    <option value="Resolved">Resolved</option>
                    <option value="Partial">Partial</option>
                    <option value="Escalated">Escalated</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Duration (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={480}
                    value={resolutionMinutes}
                    onChange={(e) => setResolutionMinutes(Number(e.target.value))}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-700">
                  Observed Symptoms ({symptoms.length} selected)
                </label>
                <div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border border-slate-200 p-2.5 sm:grid-cols-2">
                  {SYMPTOMS.map((sym) => (
                    <label
                      key={sym.id}
                      className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={symptoms.includes(sym.id)}
                        onChange={() =>
                          setSymptoms((prev) =>
                            prev.includes(sym.id)
                              ? prev.filter((x) => x !== sym.id)
                              : [...prev, sym.id]
                          )
                        }
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                      />
                      <span className="truncate text-slate-800">{sym.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Root Cause</label>
                  <textarea
                    rows={2}
                    required
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Solution Applied
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={solutionApplied}
                    onChange={(e) => setSolutionApplied(e.target.value)}
                    className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={adaptationNotes}
                  onChange={(e) => setAdaptationNotes(e.target.value)}
                  placeholder="Adaptation notes for future reuse..."
                  className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={resolvedBy}
                  onChange={(e) => setResolvedBy(e.target.value)}
                  placeholder="Resolved by"
                  className="w-44 rounded-md border border-slate-200 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={saving || symptoms.length === 0}
                  className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Store Case'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                      <th className="px-3.5 py-2.5">Case ID</th>
                      <th className="px-3.5 py-2.5">Incident Summary</th>
                      <th className="px-3.5 py-2.5">Subsystem</th>
                      <th className="px-3.5 py-2.5">Outcome</th>
                      <th className="px-3.5 py-2.5 text-right">Time</th>
                      <th className="px-3.5 py-2.5 text-right">Remove</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCases.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                          No historical cases match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredCases.map((c) => {
                        const isSelected = selectedCase?.id === c.id;
                        return (
                          <tr
                            key={c.id}
                            onClick={() => setSelectedCase(c)}
                            className={`cursor-pointer transition-colors ${
                              isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-blue-700 whitespace-nowrap">
                              {c.id}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-slate-900">
                              <div className="line-clamp-1">{c.title}</div>
                            </td>
                            <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">
                              {SUBSYSTEM_META[c.subsystem].shortLabel}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span
                                className={
                                  c.outcome === 'Resolved'
                                    ? 'font-medium text-emerald-700'
                                    : c.outcome === 'Partial'
                                      ? 'font-medium text-amber-700'
                                      : 'font-medium text-red-700'
                                }
                              >
                                {c.outcome}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                              {c.resolutionMinutes}m
                            </td>
                            <td
                              className="px-3.5 py-2.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                title="Delete case"
                                onClick={() => {
                                  if (selectedCase?.id === c.id) setSelectedCase(null);
                                  onDeleteCase(c.id);
                                }}
                                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Case Detail Inspector */}
            <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
              {selectedCase ? (
                <div className="space-y-4">
                  <div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-blue-700">
                        {selectedCase.id}
                      </span>{' '}
                      · {selectedCase.deviceType} · {selectedCase.os} · {selectedCase.recordedDate}
                    </div>
                    <h3 className="mt-1 text-base font-semibold text-slate-900">
                      {selectedCase.title}
                    </h3>
                    <div className="mt-1 font-mono text-xs text-slate-600">
                      Error Ref: {selectedCase.errorCode} · {selectedCase.outcome} in{' '}
                      {selectedCase.resolutionMinutes} min
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-3">
                    <h4 className="mb-1.5 text-xs font-semibold text-slate-900">
                      Indexed Symptoms
                    </h4>
                    <ul className="space-y-1 text-xs text-slate-700">
                      {selectedCase.symptoms.map((s) => (
                        <li key={s}>· {getSymptomLabel(s)}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="border-t border-slate-100 pt-3 text-xs">
                    <div className="font-semibold text-slate-900">Root Cause</div>
                    <p className="mt-1 leading-relaxed text-slate-700">{selectedCase.rootCause}</p>
                  </div>

                  <div className="border-t border-slate-100 pt-3 text-xs">
                    <div className="font-semibold text-slate-900">Solution Applied</div>
                    <p className="mt-1 leading-relaxed text-slate-700">
                      {selectedCase.solutionApplied}
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <span className="font-semibold text-slate-800">Adaptation Notes: </span>
                    {selectedCase.adaptationNotes} · Resolved by {selectedCase.resolvedBy}
                  </div>
                </div>
              ) : (
                <div className="py-14 text-center text-xs text-slate-500">
                  Select a historical case to inspect its structured CBR attributes.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* SUBTAB 2: DATABASE MINING & ANALYTICS */}
      {subTab === 'mining' && (
        <div className="space-y-6">
          {/* Summary KPI Strip (4 columns, clean hairline cells, tabular-nums) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Case Resolution Rate</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {mining.resolvedRate}%
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Across {mining.totalCases} recorded cases
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Mean Time to Resolve</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {mining.avgResolutionMinutes} min
              </div>
              <div className="mt-1 text-xs text-slate-500">Historical repair duration</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Hardware vs. Software</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {mining.hardwareCaseCount} / {mining.softwareCaseCount}
              </div>
              <div className="mt-1 text-xs text-slate-500">Case domain breakdown</div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="text-xs font-medium text-slate-500">Active Knowledge Rules</div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {mining.activeRules} / {mining.totalRules}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {store.diagnosticLogs.length} diagnostic runs logged
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Subsystem Fault Distribution */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Fault Frequency by Subsystem
              </h3>
              <p className="mb-4 text-xs text-slate-500">
                Mined from Case Library incidents and IF-THEN rule coverage
              </p>
              <div className="space-y-3">
                {mining.subsystemDistribution.map((row) => (
                  <div key={row.subsystem} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {row.caseCount} cases · {row.ruleCount} rules · avg {row.avgMinutes}m
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                      <div
                        className="h-full rounded bg-blue-700"
                        style={{
                          width: `${Math.round((row.caseCount / maxSubsystemCases) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Most Frequently Fired Rules */}
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Most Frequently Triggered Rules
              </h3>
              <p className="mb-4 text-xs text-slate-500">
                Operational usage frequency across campus diagnostic sessions
              </p>
              <div className="space-y-3">
                {mining.topFiredRules.map((rule) => (
                  <div key={rule.id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-slate-800">
                        <span className="font-mono text-blue-700">{rule.id}</span> · {rule.title}
                      </span>
                      <span className="font-mono text-slate-700 tabular-nums shrink-0">
                        {rule.fireCount} runs
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded bg-slate-100">
                      <div
                        className="h-full rounded bg-slate-700"
                        style={{
                          width: `${Math.round((rule.fireCount / maxRuleFires) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Recurring Symptoms & Recent Diagnostic Session Log */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Top Recurring Symptoms in Case Repository
              </h3>
              <div className="divide-y divide-slate-100">
                {mining.topSymptoms.map((item) => (
                  <div
                    key={item.symptomId}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <span className="text-slate-800">{item.label}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.count} cases
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Recent Confirmed Diagnostic Logs
              </h3>
              {store.diagnosticLogs.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No diagnostic runs recorded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {store.diagnosticLogs.slice(0, 6).map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900">
                          <span className="font-mono text-blue-700">{log.id}</span> ·{' '}
                          {log.deviceType} · {log.os}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Rule: {log.topRuleId ?? 'None'} · Top CBR: {log.topCaseId ?? 'None'}
                        </div>
                      </div>
                      <div className="font-mono font-semibold text-slate-800 tabular-nums shrink-0">
                        {(log.confidence * 100).toFixed(0)}%
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
