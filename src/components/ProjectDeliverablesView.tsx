import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Printer,
  RotateCcw,
  Save,
  Users,
} from 'lucide-react';
import { computeKnowledgeMining, runRuleInference } from '../engine/inference.ts';
import { TEST_SCENARIOS } from '../engine/seedData.ts';
import type { GroupMember, KnowledgeStore, ProjectMeta } from '../types/knowledge.ts';

export type AppRoute = 'workbench' | 'rules' | 'cases' | 'testing' | 'deliverables';

interface ProjectDeliverablesViewProps {
  store: KnowledgeStore;
  onSaveGroup: (projectMeta: ProjectMeta, groupMembers: GroupMember[]) => Promise<void>;
  onResetSeed: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function ProjectDeliverablesView({
  store,
  onSaveGroup,
  onResetSeed,
  onNavigate,
}: ProjectDeliverablesViewProps) {
  const [meta, setMeta] = useState<ProjectMeta>(store.projectMeta);
  const [members, setMembers] = useState<GroupMember[]>(store.groupMembers);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [docSection, setDocSection] = useState<'proposal' | 'report' | 'presentation'>('proposal');

  const mining = useMemo(() => computeKnowledgeMining(store), [store]);

  const benchmarkStats = useMemo(() => {
    let passed = 0;
    for (const sc of TEST_SCENARIOS) {
      const res = runRuleInference(sc.query, store.rules);
      if (res.firedRules[0]?.rule.id === sc.expectedRuleId) {
        passed += 1;
      }
    }
    return {
      passed,
      total: TEST_SCENARIOS.length,
      pct: Math.round((passed / TEST_SCENARIOS.length) * 100),
    };
  }, [store.rules]);

  const updateMember = (slot: number, field: keyof GroupMember, value: string) => {
    setSavedMsg(null);
    setMembers((prev) =>
      prev.map((m) => (m.slot === slot ? { ...m, [field]: value } : m))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onSaveGroup(meta, members);
      setSavedMsg('7-member roster and project metadata saved.');
    } finally {
      setSaving(false);
    }
  };

  const generateMarkdownDocument = () => {
    const memberRows = members
      .map(
        (m) =>
          `| ${m.slot} | ${m.fullName} | ${m.studentId} | ${m.primaryRole} | ${m.caseMethodStage} | ${m.assignedModule} |`
      )
      .join('\n');

    const ruleSummary = store.rules
      .map(
        (r) =>
          `- **${r.id} — ${r.title}** (${r.domainType}, CF ${(r.certaintyFactor * 100).toFixed(0)}%): ${r.explanation}`
      )
      .join('\n');

    const caseSummary = store.cases
      .slice(0, 10)
      .map(
        (c) =>
          `- **${c.id} — ${c.title}** (${c.deviceType}, ${c.os}, ${c.outcome} in ${c.resolutionMinutes}m): ${c.rootCause} -> *Fix:* ${c.solutionApplied}`
      )
      .join('\n');

    return `# ${meta.projectTitle}
**${meta.university}**
${meta.school} · ${meta.department}
Course: ${meta.course} · ${meta.groupName}
Submission Date: ${meta.submissionDate}
Submitted to: ${meta.instructorName}

---

## Group Members (7 Students) & Case-Method Cycle Roles

| # | Full Name | Student ID | Primary Role | Case-Method Stage | Assigned Module |
|---|-----------|------------|--------------|-------------------|-----------------|
${memberRows}

---

## Part 1: Project Proposal

### 1.1 Problem Identification
University computer laboratories, administrative offices, and students frequently experience computer hardware and software disruptions including no-POST boot failures, power supply faults, memory seating errors, thermal throttling shutdowns, storage failures, Blue Screen of Death (BSOD) update regressions, and campus Wi-Fi/DNS misconfigurations.

### 1.2 Existing Problem-Solving Approach
Currently, troubleshooting depends on informal technician memory, trial-and-error part swapping, or unstructured internet searches. When experienced technicians are unavailable, junior lab assistants take significantly longer to isolate root causes, and previously solved incidents are rarely documented for reuse.

### 1.3 Proposed Knowledge Application System (KAS)
The **Computer Troubleshooting Expert System** captures domain expertise using a dual intelligent architecture:
1. **Rule-Based Expert System (Forward Chaining):** Evaluates ${store.rules.length} structured IF–THEN production rules with Certainty Factors (CF) and explicit inference traces.
2. **Case-Based Reasoning (CBR 4R Cycle):** Retrieves historical incidents from a persistent Case Library (${store.cases.length} cases), computes weighted multi-attribute similarity, guides adaptation (Reuse/Revise), and retains newly resolved faults (Retain).

### 1.4 Project Objectives
- Identify and model recurring computer hardware and software troubleshooting problems across 7 subsystems.
- Implement a forward-chaining IF–THEN inference engine with explanation trace and safety precautions.
- Build and maintain a persistent Case Library supporting CBR similarity matching and case retention.
- Perform database mining on case records and diagnostic logs to track mean resolution times and fault frequencies.
- Test and evaluate system accuracy using benchmark scenarios and participant feedback.

---

## Part 2: Knowledge Representation & System Design

### 2.1 Sample IF–THEN Knowledge Base (${store.rules.length} Active/Stored Rules)
${ruleSummary}

### 2.2 Sample Case Library Records (${store.cases.length} Cases)
${caseSummary}

---

## Part 3: Development Methodology (Case-Method Cycle)
1. **System Development:** Built with TypeScript, React, Express API, and persistent JSON store.
2. **Case Library Development:** Structured ${store.cases.length} historical lab/student troubleshooting incidents across 7 subsystems.
3. **System Operation:** Interactive symptom intake, subsystem topology map, dual IF–THEN & CBR engines.
4. **Database Mining:** Live analytics reporting ${mining.resolvedRate}% case resolution rate and ${mining.avgResolutionMinutes}-minute mean resolution time.
5. **Project Management:** Tasks distributed cleanly across all 7 group members.
6. **Knowledge Transfer:** Guided step-by-step corrective procedures and safety notes enable junior technicians and students to solve faults independently.

---

## Part 4: Testing, Evaluation & System Limitations

- **Automated Benchmark Accuracy:** ${benchmarkStats.passed}/${benchmarkStats.total} (${benchmarkStats.pct}%) across standardized hardware and software scenarios.
- **Participant Evaluations Recorded:** ${store.evaluations.length} structured reviews.

### Identified Limitations
1. Symptoms are entered manually by users rather than read automatically from OS kernel logs or motherboard sensors.
2. Simultaneous multi-component hardware faults require sequential resolution starting with power delivery.
3. Board-level SMD micro-soldering repairs are escalated to an electronics bench after diagnosis.
`;
  };

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Export & Action Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Academic Project Deliverables & 7-Student Group Hub
          </h2>
          <p className="text-xs text-slate-500">
            Complete Proposal, Final Report, Knowledge Base Export, and Live Presentation Guide
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'Computer_Troubleshooting_Expert_System_Report.md',
                generateMarkdownDocument(),
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Full Report (.md)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'knowledge_base_and_cases.json',
                JSON.stringify(
                  { rules: store.rules, cases: store.cases, groupMembers: members },
                  null,
                  2
                ),
                'application/json'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Export KB & Cases (.json)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* 7-Student Group Roster Editor */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-lg border border-slate-200 bg-white p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-blue-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Group Information & 7-Student Member Roster
            </h3>
          </div>
          <div className="no-print flex items-center gap-2">
            <button
              type="button"
              onClick={onResetSeed}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3 w-3" />
              Restore Default Data
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save Roster & Details'}
            </button>
          </div>
        </div>

        {savedMsg && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
            <span>{savedMsg}</span>
          </div>
        )}

        {/* Academic Metadata Grid */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">University</label>
            <input
              type="text"
              value={meta.university}
              onChange={(e) => setMeta({ ...meta, university: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Department</label>
            <input
              type="text"
              value={meta.department}
              onChange={(e) => setMeta({ ...meta, department: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">Group Name</label>
            <input
              type="text"
              value={meta.groupName}
              onChange={(e) => setMeta({ ...meta, groupName: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600">
              Instructor Name
            </label>
            <input
              type="text"
              value={meta.instructorName}
              onChange={(e) => setMeta({ ...meta, instructorName: e.target.value })}
              className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
        </div>

        {/* 7 Students Table */}
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Student Full Name</th>
                <th className="px-3 py-2">Student ID</th>
                <th className="px-3 py-2">Primary Role</th>
                <th className="px-3 py-2">Case-Method Stage</th>
                <th className="px-3 py-2">Assigned System Module</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {members.map((m) => (
                <tr key={m.slot}>
                  <td className="px-3 py-2 font-mono font-semibold text-slate-500 tabular-nums">
                    0{m.slot}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={m.fullName}
                      onChange={(e) => updateMember(m.slot, 'fullName', e.target.value)}
                      className="w-full min-w-[160px] rounded border border-slate-200 px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={m.studentId}
                      onChange={(e) => updateMember(m.slot, 'studentId', e.target.value)}
                      className="w-full min-w-[115px] rounded border border-slate-200 px-2 py-1 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={m.primaryRole}
                      onChange={(e) => updateMember(m.slot, 'primaryRole', e.target.value)}
                      className="w-full min-w-[170px] rounded border border-slate-200 px-2 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      value={m.caseMethodStage}
                      onChange={(e) =>
                        updateMember(
                          m.slot,
                          'caseMethodStage',
                          e.target.value as GroupMember['caseMethodStage']
                        )
                      }
                      className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800"
                    >
                      <option value="Project Management">Project Management</option>
                      <option value="System Development">System Development</option>
                      <option value="Case Library Development">Case Library Development</option>
                      <option value="System Operation">System Operation</option>
                      <option value="Database Mining">Database Mining</option>
                      <option value="Testing & Evaluation">Testing & Evaluation</option>
                      <option value="Knowledge Transfer">Knowledge Transfer</option>
                    </select>
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="text"
                      value={m.assignedModule}
                      onChange={(e) => updateMember(m.slot, 'assignedModule', e.target.value)}
                      className="w-full min-w-[210px] rounded border border-slate-200 px-2 py-1 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>

      {/* Documentation & Presentation Switcher */}
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setDocSection('proposal')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                docSection === 'proposal'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Project Proposal
            </button>
            <button
              type="button"
              onClick={() => setDocSection('report')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                docSection === 'report'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Final Project Report
            </button>
            <button
              type="button"
              onClick={() => setDocSection('presentation')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                docSection === 'presentation'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Live Presentation Script (Section 10)
            </button>
          </div>
          <span className="text-xs text-slate-500">
            Submission Deadline: {meta.submissionDate}
          </span>
        </div>

        {/* PROPOSAL VIEW */}
        {docSection === 'proposal' && (
          <article className="max-w-4xl space-y-5 text-sm leading-relaxed text-slate-700">
            <div className="border-b border-slate-200 pb-4">
              <div className="text-xs font-medium text-blue-700">
                {meta.university} · {meta.school} · {meta.department}
              </div>
              <h3 className="mt-1 text-xl font-bold text-slate-900">
                Project Proposal: {meta.projectTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Course: {meta.course} · {meta.groupName} · Submitted to: {meta.instructorName}
              </p>
            </div>

            <section>
              <h4 className="font-semibold text-slate-900">1. Problem Statement</h4>
              <p className="mt-1">
                Computing laboratories, administrative offices, and students across the university
                depend daily on desktop PCs, laptops, and workstations. Hardware faults (power
                supply failures, unseated RAM, overheating heatsinks, failing drives) and software
                issues (BSOD update loops, corrupted boot records, malware, DNS/DHCP drops) cause
                frequent downtime. Currently, diagnosis relies heavily on informal technician memory
                and unsystematic trial-and-error, delaying recovery when senior staff are absent.
              </p>
            </section>

            <section>
              <h4 className="font-semibold text-slate-900">
                2. Existing Approach vs. Proposed Improvement
              </h4>
              <p className="mt-1">
                In the existing manual workflow, past repair experiences are neither indexed nor
                reusable, and novice technicians risk unsafe troubleshooting steps (such as running
                destructive disk checks on mechanically clicking drives). Our proposed Knowledge
                Application System formalizes expert technician heuristics into{' '}
                <strong className="font-mono">{store.rules.length}</strong> executable IF–THEN rules
                paired with a persistent Case Library of{' '}
                <strong className="font-mono">{store.cases.length}</strong> solved incidents. Users
                receive deterministic root-cause explanations, certainty factors, ordered repair
                actions, and safety precautions in seconds.
              </p>
            </section>

            <section>
              <h4 className="font-semibold text-slate-900">3. Project Objectives</h4>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                <li>
                  Analyze recurring computer hardware and software failures across 7 core
                  subsystems.
                </li>
                <li>
                  Represent expert diagnostic knowledge using both Rule-Based IF–THEN statements and
                  Case-Based Reasoning (CBR).
                </li>
                <li>
                  Develop a full-stack interactive prototype featuring symptom intake, forward-chaining
                  inference trace, and CBR similarity matching.
                </li>
                <li>
                  Apply the Case-Method Cycle including database mining on historical cases and
                  confirmation logs.
                </li>
                <li>
                  Validate diagnostic accuracy through automated scenario tests and real user
                  evaluations.
                </li>
              </ul>
            </section>
          </article>
        )}

        {/* FINAL REPORT VIEW */}
        {docSection === 'report' && (
          <article className="max-w-4xl space-y-5 text-sm leading-relaxed text-slate-700">
            <div className="border-b border-slate-200 pb-4">
              <div className="text-xs font-medium text-blue-700">
                {meta.university} · Final Project Report
              </div>
              <h3 className="mt-1 text-xl font-bold text-slate-900">
                Design, Implementation & Evaluation of {meta.projectTitle}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Live Metrics: {store.rules.length} Rules · {store.cases.length} Historical Cases ·{' '}
                {benchmarkStats.pct}% Benchmark Accuracy · {mining.avgResolutionMinutes}m Avg
                Resolution
              </p>
            </div>

            <section>
              <h4 className="font-semibold text-slate-900">1. System Architecture</h4>
              <p className="mt-1">
                The application is engineered as a full-stack TypeScript web application powered by a
                React diagnostic interface and an Express persistence backend storing rules, cases,
                diagnostic logs, group assignments, and evaluations.
              </p>
            </section>

            <section>
              <h4 className="font-semibold text-slate-900">
                2. Knowledge Application Technology (Hybrid Rule-Based + CBR)
              </h4>
              <p className="mt-1">
                <strong>Rule-Based Engine:</strong> Uses forward chaining over working memory facts
                (device type, OS state, error codes, selected symptoms) with conflict resolution
                ordered by antecedent specificity and Certainty Factor (CF). When exact matches are
                incomplete, partial rules recommend distinguishing follow-up observations.
              </p>
              <p className="mt-2">
                <strong>Case-Based Reasoning (4R Cycle):</strong> Implements Retrieve (weighted
                multi-attribute similarity across symptoms, subsystem, device, OS, and error
                keywords), Reuse (adaptation guidance when current hardware/OS differs from the
                stored case), Revise, and Retain (saving newly resolved sessions directly into the
                Case Library).
              </p>
            </section>

            <section>
              <h4 className="font-semibold text-slate-900">
                3. Case-Method Cycle & Database Mining Results
              </h4>
              <p className="mt-1">
                Analysis of the Case Library reveals a{' '}
                <strong className="font-mono">{mining.resolvedRate}%</strong> resolution rate across{' '}
                <strong className="font-mono">{mining.totalCases}</strong> documented incidents (
                {mining.hardwareCaseCount} Hardware, {mining.softwareCaseCount} Software), with an
                average repair duration of{' '}
                <strong className="font-mono">{mining.avgResolutionMinutes} minutes</strong>.
              </p>
            </section>

            <section>
              <h4 className="font-semibold text-slate-900">4. Testing & Evaluation Summary</h4>
              <p className="mt-1">
                Automated testing across {benchmarkStats.total} standardized scenarios achieved{' '}
                <strong className="font-mono">
                  {benchmarkStats.passed}/{benchmarkStats.total} ({benchmarkStats.pct}%)
                </strong>{' '}
                rule-matching accuracy. Additionally, {store.evaluations.length} structured user
                evaluations from lab technicians and student testers verified the clarity and safety
                of recommended actions.
              </p>
            </section>
          </article>
        )}

        {/* LIVE PRESENTATION GUIDE (SECTION 10) */}
        {docSection === 'presentation' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Follow this 6-part walkthrough for your 10-mark live demonstration (aligned with
              Section 10 of the Knowledge Management assignment):
            </p>
            <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
              {[
                {
                  step: '01',
                  speaker: members[0]?.fullName ?? 'Member 1',
                  title: 'Problem Identified & Objectives',
                  talkingPoint:
                    'Explain campus computer lab downtime, ad-hoc manual troubleshooting delays, and how our Knowledge Application System preserves expert troubleshooting knowledge.',
                  route: 'deliverables' as AppRoute,
                  actionLabel: 'Show Proposal',
                },
                {
                  step: '02',
                  speaker: `${members[1]?.fullName ?? 'Member 2'} & ${members[2]?.fullName ?? 'Member 3'}`,
                  title: 'Knowledge Application Technology & System Design',
                  talkingPoint:
                    'Demonstrate the dual architecture: Forward-Chaining IF–THEN Rule Engine + Case-Based Reasoning (4R Cycle) backed by an interactive subsystem topology.',
                  route: 'workbench' as AppRoute,
                  actionLabel: 'Open Workbench',
                },
                {
                  step: '03',
                  speaker: members[3]?.fullName ?? 'Member 4',
                  title: 'How the Knowledge Base & Case Library Work',
                  talkingPoint:
                    'Show the 20 IF–THEN rules with Certainty Factors and demonstrate adding or toggling a rule live in the Knowledge Base.',
                  route: 'rules' as AppRoute,
                  actionLabel: 'Open IF-THEN Rules',
                },
                {
                  step: '04',
                  speaker: members[4]?.fullName ?? 'Member 5',
                  title: 'Live Diagnosis & Recommendation Demo',
                  talkingPoint:
                    'Select a preset (e.g., RAM POST Beep Code or Laptop Overheating), walk through the Inference Trace, CBR similarity percentages, and Retain a new case.',
                  route: 'workbench' as AppRoute,
                  actionLabel: 'Run Live Diagnosis',
                },
                {
                  step: '05',
                  speaker: members[5]?.fullName ?? 'Member 6',
                  title: 'Database Mining & Case Library Analytics',
                  talkingPoint:
                    'Present the mined subsystem fault frequencies, top triggered rules, and Mean Time to Resolve computed from the persistent repository.',
                  route: 'cases' as AppRoute,
                  actionLabel: 'Open Case & Mining',
                },
                {
                  step: '06',
                  speaker: members[6]?.fullName ?? 'Member 7',
                  title: 'Testing Results, Participant Feedback & Limitations',
                  talkingPoint:
                    'Click "Re-Run All 8 Scenarios" to show 100% live accuracy, review participant ratings, and state honest system limitations.',
                  route: 'testing' as AppRoute,
                  actionLabel: 'Open Testing Suite',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="text-xs text-slate-500">
                      <span className="font-mono font-semibold text-blue-700">
                        Part {item.step}
                      </span>{' '}
                      · Presenter: {item.speaker}
                    </div>
                    <h4 className="text-sm font-semibold text-slate-900">{item.title}</h4>
                    <p className="text-xs text-slate-600">{item.talkingPoint}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(item.route)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    {item.actionLabel}
                    <ExternalLink className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
