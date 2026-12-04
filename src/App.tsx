import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  ClipboardCheck,
  Database,
  FileText,
  Menu,
  MonitorCog,
  X,
} from 'lucide-react';
import { CaseLibraryView } from './components/CaseLibraryView.tsx';
import { DiagnosticWorkbench } from './components/DiagnosticWorkbench.tsx';
import { KnowledgeBaseView } from './components/KnowledgeBaseView.tsx';
import {
  type AppRoute,
  ProjectDeliverablesView,
} from './components/ProjectDeliverablesView.tsx';
import { TestingEvaluationView } from './components/TestingEvaluationView.tsx';
import type {
  DeviceType,
  DiagnosticRule,
  GroupMember,
  KnowledgeStore,
  OperatingSystem,
  ProjectMeta,
  SubsystemId,
  TestEvaluationFeedback,
  TroubleshootingCase,
} from './types/knowledge.ts';

const NAV_ITEMS: {
  id: AppRoute;
  label: string;
  breadcrumb: string;
  icon: typeof Activity;
}[] = [
  {
    id: 'workbench',
    label: 'Troubleshooting Workbench',
    breadcrumb: 'Diagnostic Workbench',
    icon: Activity,
  },
  {
    id: 'rules',
    label: 'Knowledge Base (IF-THEN)',
    breadcrumb: 'IF-THEN Rules',
    icon: BookOpen,
  },
  {
    id: 'cases',
    label: 'Case Library & Mining',
    breadcrumb: 'Case Library & Mining',
    icon: Database,
  },
  {
    id: 'testing',
    label: 'Testing & Evaluation',
    breadcrumb: 'Testing & Evaluation',
    icon: ClipboardCheck,
  },
  {
    id: 'deliverables',
    label: 'Group & Deliverables',
    breadcrumb: '7-Student Deliverables',
    icon: FileText,
  },
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>('workbench');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [store, setStore] = useState<KnowledgeStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/state');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as KnowledgeStore;
      setStore(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Unable to load knowledge store: ${err.message}`
          : 'Unable to load knowledge store.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  const handleLogDiagnostic = async (payload: {
    deviceType: DeviceType;
    os: OperatingSystem;
    symptomIds: string[];
    topRuleId: string | null;
    topCaseId: string | null;
    subsystem: SubsystemId | 'unknown';
    confidence: number;
  }) => {
    const res = await fetch('/api/diagnostics/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to log diagnostic session');
    const data = await res.json();
    setStore((prev) =>
      prev
        ? {
            ...prev,
            diagnosticLogs: [data.logEntry, ...prev.diagnosticLogs],
            rules: data.rules ?? prev.rules,
          }
        : prev
    );
  };

  const handleCreateRule = async (rule: Omit<DiagnosticRule, 'id' | 'fireCount'>) => {
    const res = await fetch('/api/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(rule),
    });
    if (!res.ok) throw new Error('Failed to create rule');
    const created = (await res.json()) as DiagnosticRule;
    setStore((prev) => (prev ? { ...prev, rules: [created, ...prev.rules] } : prev));
  };

  const handleToggleRuleActive = async (rule: DiagnosticRule) => {
    const res = await fetch(`/api/rules/${encodeURIComponent(rule.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !rule.active }),
    });
    if (!res.ok) throw new Error('Failed to update rule');
    const updated = (await res.json()) as DiagnosticRule;
    setStore((prev) =>
      prev
        ? { ...prev, rules: prev.rules.map((r) => (r.id === updated.id ? updated : r)) }
        : prev
    );
  };

  const handleDeleteRule = async (id: string) => {
    const res = await fetch(`/api/rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete rule');
    setStore((prev) =>
      prev ? { ...prev, rules: prev.rules.filter((r) => r.id !== id) } : prev
    );
  };

  const handleCreateCase = async (newCase: Omit<TroubleshootingCase, 'id' | 'recordedDate'>) => {
    const res = await fetch('/api/cases', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newCase),
    });
    if (!res.ok) throw new Error('Failed to save case');
    const created = (await res.json()) as TroubleshootingCase;
    setStore((prev) => (prev ? { ...prev, cases: [created, ...prev.cases] } : prev));
  };

  const handleDeleteCase = async (id: string) => {
    const res = await fetch(`/api/cases/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    if (!res.ok) throw new Error('Failed to delete case');
    setStore((prev) =>
      prev ? { ...prev, cases: prev.cases.filter((c) => c.id !== id) } : prev
    );
  };

  const handleAddEvaluation = async (
    payload: Omit<TestEvaluationFeedback, 'id' | 'recordedDate'>
  ) => {
    const res = await fetch('/api/evaluations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Failed to save evaluation');
    const created = (await res.json()) as TestEvaluationFeedback;
    setStore((prev) =>
      prev ? { ...prev, evaluations: [created, ...prev.evaluations] } : prev
    );
  };

  const handleSaveGroup = async (projectMeta: ProjectMeta, groupMembers: GroupMember[]) => {
    const res = await fetch('/api/group', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projectMeta, groupMembers }),
    });
    if (!res.ok) throw new Error('Failed to save group details');
    const updated = await res.json();
    setStore((prev) =>
      prev
        ? {
            ...prev,
            projectMeta: updated.projectMeta,
            groupMembers: updated.groupMembers,
          }
        : prev
    );
  };

  const handleResetSeed = async () => {
    const res = await fetch('/api/reset-seed', { method: 'POST' });
    if (!res.ok) throw new Error('Failed to reset store');
    const fresh = (await res.json()) as KnowledgeStore;
    setStore(fresh);
  };

  const currentNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0];

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar (260px) */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-5">
          <MonitorCog className="h-5 w-5 shrink-0 text-blue-700" />
          <span className="font-display text-sm font-bold tracking-tight text-slate-900 whitespace-nowrap">
            Troubleshoot KAS
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {store && (
          <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
            <div className="font-medium text-slate-800">{store.projectMeta.university}</div>
            <div className="mt-0.5 truncate">{store.projectMeta.department}</div>
            <div className="mt-2 font-mono text-[11px] text-slate-500 tabular-nums">
              {store.rules.length} Rules · {store.cases.length} Cases ·{' '}
              {store.groupMembers.length} Members
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-lg">
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <span className="font-display text-sm font-bold text-slate-900">
                Troubleshoot KAS
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1 p-3">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2.5 text-left text-xs font-medium ${
                      active ? 'bg-blue-50 text-blue-800' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar Contract: Breadcrumbs left, single primary CTA right */}
        <header className="flex h-14 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
              <span className="hidden truncate font-medium text-slate-700 sm:inline">
                Computer Troubleshooting Expert System
              </span>
              <span className="hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-slate-900">
                {currentNav.breadcrumb}
              </span>
            </div>
          </div>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setRoute(route === 'deliverables' ? 'workbench' : 'deliverables')}
              className="rounded-md bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {route === 'deliverables' ? 'Open Diagnostic Workbench' : 'Project Deliverables'}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-[1260px] flex-1 p-4 sm:p-6">
          {loading ? (
            <div className="space-y-4">
              <div className="h-40 animate-pulse rounded-lg border border-slate-200 bg-white" />
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white lg:col-span-5" />
                <div className="h-96 animate-pulse rounded-lg border border-slate-200 bg-white lg:col-span-7" />
              </div>
            </div>
          ) : error || !store ? (
            <div className="rounded-lg border border-red-200 bg-white p-8 text-center">
              <h2 className="text-sm font-semibold text-red-700">Knowledge Store Unavailable</h2>
              <p className="mt-1 text-xs text-slate-600">
                {error ?? 'Could not connect to the diagnostic backend.'}
              </p>
              <button
                type="button"
                onClick={fetchState}
                className="mt-4 rounded-md bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Retry Connection
              </button>
            </div>
          ) : (
            <>
              {route === 'workbench' && (
                <DiagnosticWorkbench
                  rules={store.rules}
                  cases={store.cases}
                  onLogDiagnostic={handleLogDiagnostic}
                  onRetainCase={handleCreateCase}
                />
              )}

              {route === 'rules' && (
                <KnowledgeBaseView
                  rules={store.rules}
                  onCreateRule={handleCreateRule}
                  onToggleRuleActive={handleToggleRuleActive}
                  onDeleteRule={handleDeleteRule}
                />
              )}

              {route === 'cases' && (
                <CaseLibraryView
                  store={store}
                  onCreateCase={handleCreateCase}
                  onDeleteCase={handleDeleteCase}
                />
              )}

              {route === 'testing' && (
                <TestingEvaluationView
                  rules={store.rules}
                  cases={store.cases}
                  evaluations={store.evaluations}
                  onAddEvaluation={handleAddEvaluation}
                />
              )}

              {route === 'deliverables' && (
                <ProjectDeliverablesView
                  store={store}
                  onSaveGroup={handleSaveGroup}
                  onResetSeed={handleResetSeed}
                  onNavigate={setRoute}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
