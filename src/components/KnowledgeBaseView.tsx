import { useMemo, useState } from 'react';
import { Eye, Plus, Power, Search, Trash2, X } from 'lucide-react';
import { getSymptomLabel } from '../engine/inference.ts';
import { SUBSYSTEM_META, SYMPTOMS } from '../engine/seedData.ts';
import type {
  DeviceType,
  DiagnosticRule,
  OperatingSystem,
  SeverityLevel,
  SubsystemId,
} from '../types/knowledge.ts';

interface KnowledgeBaseViewProps {
  rules: DiagnosticRule[];
  onCreateRule: (rule: Omit<DiagnosticRule, 'id' | 'fireCount'>) => Promise<void>;
  onToggleRuleActive: (rule: DiagnosticRule) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
}

export function KnowledgeBaseView({
  rules,
  onCreateRule,
  onToggleRuleActive,
  onDeleteRule,
}: KnowledgeBaseViewProps) {
  const [search, setSearch] = useState('');
  const [subsystemFilter, setSubsystemFilter] = useState<SubsystemId | 'all'>('all');
  const [domainFilter, setDomainFilter] = useState<'all' | 'Hardware' | 'Software'>('all');
  const [selectedRule, setSelectedRule] = useState<DiagnosticRule | null>(rules[0] ?? null);
  const [showAddForm, setShowAddForm] = useState(false);

  // New Rule Form State
  const [title, setTitle] = useState('');
  const [subsystem, setSubsystem] = useState<SubsystemId>('power');
  const [deviceConstraint, setDeviceConstraint] = useState<DeviceType>('Any');
  const [osConstraint, setOsConstraint] = useState<OperatingSystem>('Any');
  const [severity, setSeverity] = useState<SeverityLevel>('High');
  const [certaintyFactor, setCertaintyFactor] = useState(0.9);
  const [estimatedMinutes, setEstimatedMinutes] = useState(20);
  const [selectedReqSymptoms, setSelectedReqSymptoms] = useState<string[]>([]);
  const [diagnosis, setDiagnosis] = useState('');
  const [actionsText, setActionsText] = useState('');
  const [safetyPrecaution, setSafetyPrecaution] = useState('');
  const [saving, setSaving] = useState(false);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (subsystemFilter !== 'all' && r.subsystem !== subsystemFilter) return false;
      if (domainFilter !== 'all' && r.domainType !== domainFilter) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.diagnosis.toLowerCase().includes(q) ||
        r.errorKeywords.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [rules, search, subsystemFilter, domainFilter]);

  const handleToggleReqSymptom = (id: string) => {
    setSelectedReqSymptoms((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !diagnosis.trim() || selectedReqSymptoms.length === 0) return;
    setSaving(true);
    try {
      const domainType = SUBSYSTEM_META[subsystem].domainType;
      const symptomLabels = selectedReqSymptoms.map(getSymptomLabel).join(' AND ');
      const actions = actionsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      await onCreateRule({
        title: title.trim(),
        subsystem,
        domainType,
        requiredSymptoms: selectedReqSymptoms,
        optionalSymptoms: [],
        deviceConstraint,
        osConstraint,
        errorKeywords: title.toLowerCase().split(/\s+/).filter((w) => w.length > 3),
        certaintyFactor: Number(certaintyFactor),
        severity,
        diagnosis: diagnosis.trim(),
        explanation: `IF ${symptomLabels}, THEN ${diagnosis.trim()}`,
        recommendedActions:
          actions.length > 0 ? actions : ['Inspect hardware/software logs and apply targeted fix.'],
        safetyPrecaution:
          safetyPrecaution.trim() || 'Back up critical data and disconnect AC power before servicing internal parts.',
        estimatedMinutes: Number(estimatedMinutes) || 20,
        active: true,
      });
      setTitle('');
      setDiagnosis('');
      setActionsText('');
      setSafetyPrecaution('');
      setSelectedReqSymptoms([]);
      setShowAddForm(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rule ID, fault title, or error keyword..."
              className="w-full rounded-md border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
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

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'Hardware', 'Software'] as const).map((dom) => (
              <button
                key={dom}
                type="button"
                onClick={() => setDomainFilter(dom)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  domainFilter === dom
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dom === 'all' ? 'All' : dom}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          {showAddForm ? 'Close Rule Editor' : 'Add IF-THEN Rule'}
        </button>
      </div>

      {/* Add New Rule Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="space-y-4 rounded-lg border border-blue-200 bg-white p-5"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Author New IF–THEN Production Rule
            </h3>
            <p className="text-xs text-slate-500">
              Define required antecedent symptoms (IF) and diagnostic conclusion + actions (THEN)
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">Rule Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Damaged HDMI Port or Cable Handshake Failure"
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Subsystem</label>
              <select
                value={subsystem}
                onChange={(e) => setSubsystem(e.target.value as SubsystemId)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                {(Object.keys(SUBSYSTEM_META) as SubsystemId[]).map((sub) => (
                  <option key={sub} value={sub}>
                    {SUBSYSTEM_META[sub].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as SeverityLevel)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Moderate">Moderate</option>
                <option value="Low">Low</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Device Scope</label>
              <select
                value={deviceConstraint}
                onChange={(e) => setDeviceConstraint(e.target.value as DeviceType)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="Any">Any</option>
                <option value="Desktop PC">Desktop PC</option>
                <option value="Laptop">Laptop</option>
                <option value="Workstation">Workstation</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">OS Scope</label>
              <select
                value={osConstraint}
                onChange={(e) => setOsConstraint(e.target.value as OperatingSystem)}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              >
                <option value="Any">Any</option>
                <option value="Windows 11/10">Windows 11/10</option>
                <option value="Linux">Linux</option>
                <option value="macOS">macOS</option>
                <option value="BIOS / Pre-Boot">BIOS / Pre-Boot</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Certainty Factor (0.50–0.99)
              </label>
              <input
                type="number"
                step="0.01"
                min="0.50"
                max="0.99"
                value={certaintyFactor}
                onChange={(e) => setCertaintyFactor(Number(e.target.value))}
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Est. Time (Minutes)
              </label>
              <input
                type="number"
                min="5"
                max="240"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(Number(e.target.value))}
                className="w-full rounded-md border border-slate-200 px-3 py-2 font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              IF Conditions (Select at least 1 required symptom) — {selectedReqSymptoms.length}{' '}
              selected
            </label>
            <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border border-slate-200 p-2.5 sm:grid-cols-2">
              {SYMPTOMS.map((sym) => (
                <label
                  key={sym.id}
                  className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedReqSymptoms.includes(sym.id)}
                    onChange={() => handleToggleReqSymptom(sym.id)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                  />
                  <span className="truncate text-slate-800">{sym.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                THEN Diagnosis Conclusion
              </label>
              <textarea
                rows={3}
                required
                value={diagnosis}
                onChange={(e) => setDiagnosis(e.target.value)}
                placeholder="Describe root cause identified by this rule..."
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Corrective Action Steps (One step per line)
              </label>
              <textarea
                rows={3}
                value={actionsText}
                onChange={(e) => setActionsText(e.target.value)}
                placeholder={'Step 1: Verify cable continuity\nStep 2: Update driver'}
                className="w-full rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-4">
            <input
              type="text"
              value={safetyPrecaution}
              onChange={(e) => setSafetyPrecaution(e.target.value)}
              placeholder="Safety precaution note (optional)"
              className="flex-1 rounded-md border border-slate-200 px-3 py-2 text-xs focus:border-blue-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || selectedReqSymptoms.length === 0}
              className="rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? 'Saving...' : 'Save Rule to Knowledge Base'}
            </button>
          </div>
        </form>
      )}

      {/* Table + Rule Inspector Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="px-3.5 py-2.5">Rule ID</th>
                  <th className="px-3.5 py-2.5">Fault Rule Title</th>
                  <th className="px-3.5 py-2.5">Subsystem</th>
                  <th className="px-3.5 py-2.5 text-right">CF</th>
                  <th className="px-3.5 py-2.5 text-right">Fired</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRules.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No rules match the current search and filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredRules.map((rule) => {
                    const isSelected = selectedRule?.id === rule.id;
                    return (
                      <tr
                        key={rule.id}
                        onClick={() => setSelectedRule(rule)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        } ${!rule.active ? 'opacity-55' : ''}`}
                      >
                        <td className="px-3.5 py-2.5 font-mono font-semibold text-blue-700 tabular-nums whitespace-nowrap">
                          {rule.id}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium text-slate-900">
                          <div className="line-clamp-1">{rule.title}</div>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600 whitespace-nowrap">
                          {SUBSYSTEM_META[rule.subsystem].shortLabel}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-slate-800 tabular-nums">
                          {(rule.certaintyFactor * 100).toFixed(0)}%
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                          {rule.fireCount}
                        </td>
                        <td
                          className="px-3.5 py-2.5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="Inspect rule"
                              onClick={() => setSelectedRule(rule)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={rule.active ? 'Disable rule' : 'Enable rule'}
                              onClick={() => onToggleRuleActive(rule)}
                              className={`rounded p-1 hover:bg-slate-200 ${
                                rule.active ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title="Delete rule"
                              onClick={() => {
                                if (selectedRule?.id === rule.id) setSelectedRule(null);
                                onDeleteRule(rule.id);
                              }}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Rule Inspector Panel */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          {selectedRule ? (
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs text-slate-500">
                    <span className="font-mono font-semibold text-blue-700">{selectedRule.id}</span>{' '}
                    · {SUBSYSTEM_META[selectedRule.subsystem].label} ·{' '}
                    {selectedRule.active ? 'Active' : 'Disabled'}
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-slate-900">
                    {selectedRule.title}
                  </h3>
                </div>
              </div>

              <div className="rounded-md bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-800">
                <div className="font-semibold text-blue-700">IF</div>
                <ul className="mt-1 space-y-1 pl-3">
                  {selectedRule.requiredSymptoms.map((id, i) => (
                    <li key={id}>
                      {i > 0 ? 'AND ' : ''}
                      {getSymptomLabel(id)}
                    </li>
                  ))}
                  {selectedRule.deviceConstraint !== 'Any' && (
                    <li>AND Device == "{selectedRule.deviceConstraint}"</li>
                  )}
                  {selectedRule.osConstraint !== 'Any' && (
                    <li>AND OS == "{selectedRule.osConstraint}"</li>
                  )}
                </ul>
                <div className="mt-2 font-semibold text-emerald-700">
                  THEN (CF = {(selectedRule.certaintyFactor * 100).toFixed(0)}%)
                </div>
                <p className="mt-1 pl-3 font-sans text-slate-700">{selectedRule.diagnosis}</p>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <h4 className="mb-1.5 text-xs font-semibold text-slate-900">
                  Corrective Action Steps
                </h4>
                <ol className="list-decimal space-y-1 pl-4 text-xs text-slate-700">
                  {selectedRule.recommendedActions.map((act, i) => (
                    <li key={i}>{act}</li>
                  ))}
                </ol>
              </div>

              <div className="border-t border-slate-100 pt-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Safety Note: </span>
                {selectedRule.safetyPrecaution}
              </div>
            </div>
          ) : (
            <div className="py-14 text-center text-xs text-slate-500">
              Select a rule row from the Knowledge Base table to inspect its IF–THEN logic.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
