import type {
  CaseMatchResult,
  DiagnosticQuery,
  DiagnosticRule,
  FiredRuleResult,
  InferenceTraceStep,
  KnowledgeStore,
  RuleInferenceOutput,
  SubsystemId,
  TroubleshootingCase,
} from '../types/knowledge.ts';
import { SUBSYSTEM_META, SYMPTOMS } from './seedData.ts';

const SYMPTOM_MAP = new Map(SYMPTOMS.map((s) => [s.id, s]));

export function getSymptomLabel(id: string): string {
  return SYMPTOM_MAP.get(id)?.label ?? id;
}

export function runRuleInference(
  query: DiagnosticQuery,
  rules: DiagnosticRule[]
): RuleInferenceOutput {
  const activeRules = rules.filter((r) => r.active);
  const selectedSet = new Set(query.symptoms);
  const errorQuery = query.errorCode.trim().toLowerCase();
  const notesQuery = query.notes.trim().toLowerCase();
  const combinedText = `${errorQuery} ${notesQuery}`.trim();

  const trace: InferenceTraceStep[] = [];
  let step = 1;

  const symptomNames =
    query.symptoms.length > 0
      ? query.symptoms.map(getSymptomLabel).join('; ')
      : 'None selected';

  trace.push({
    stepNumber: step++,
    phase: 'Working Memory',
    detail: `Initialized facts: Device=${query.deviceType}, OS=${query.os}, SubsystemHint=${query.subsystemHint}, Symptoms=[${symptomNames}]${errorQuery ? `, Error="${query.errorCode}"` : ''}.`,
  });

  const firedRules: FiredRuleResult[] = [];
  const partialCandidates: FiredRuleResult[] = [];

  for (const rule of activeRules) {
    // Check hard device/OS constraints if user specified something concrete
    const deviceCompatible =
      rule.deviceConstraint === 'Any' ||
      query.deviceType === 'Any' ||
      rule.deviceConstraint === query.deviceType;

    const osCompatible =
      rule.osConstraint === 'Any' ||
      query.os === 'Any' ||
      rule.osConstraint === query.os;

    const matchedRequired = rule.requiredSymptoms.filter((id) => selectedSet.has(id));
    const missingRequired = rule.requiredSymptoms.filter((id) => !selectedSet.has(id));
    const matchedOptional = rule.optionalSymptoms.filter((id) => selectedSet.has(id));

    const reqCount = rule.requiredSymptoms.length;
    const reqCoverage = reqCount > 0 ? matchedRequired.length / reqCount : 0;

    const keywordHit =
      combinedText.length > 0 &&
      rule.errorKeywords.some((kw) => combinedText.includes(kw.toLowerCase()));

    // Rule fires strictly when ALL required conditions are satisfied AND device/OS compatible
    const exactMatch = missingRequired.length === 0 && matchedRequired.length > 0 && deviceCompatible && osCompatible;

    // Calculate effective certainty using required coverage, optional evidence boost, and keyword/subsystem alignment
    const optionalBoost =
      rule.optionalSymptoms.length > 0
        ? (matchedOptional.length / rule.optionalSymptoms.length) * 0.05
        : 0;
    const keywordBoost = keywordHit ? 0.04 : 0;
    const subsystemBoost =
      query.subsystemHint !== 'all' && query.subsystemHint === rule.subsystem ? 0.02 : 0;
    const specificityPenalty = !deviceCompatible || !osCompatible ? 0.25 : 0;

    const rawCertainty =
      rule.certaintyFactor * (exactMatch ? 1 : reqCoverage * 0.8) +
      optionalBoost +
      keywordBoost +
      subsystemBoost -
      specificityPenalty;

    const effectiveCertainty = Math.max(0, Math.min(0.99, Number(rawCertainty.toFixed(2))));

    const result: FiredRuleResult = {
      rule,
      matchedRequired,
      matchedOptional,
      missingRequired,
      coverage: Number(reqCoverage.toFixed(2)),
      effectiveCertainty,
      exactMatch,
    };

    if (exactMatch) {
      firedRules.push(result);
    } else if (
      (matchedRequired.length > 0 || matchedOptional.length > 0 || keywordHit) &&
      deviceCompatible
    ) {
      partialCandidates.push(result);
    }
  }

  trace.push({
    stepNumber: step++,
    phase: 'Rule Matching',
    detail: `Evaluated ${activeRules.length} active IF-THEN rules: ${firedRules.length} rule(s) satisfied all required antecedents; ${partialCandidates.length} partial candidate(s) matched subset facts.`,
  });

  // Conflict resolution: prioritize exactness -> number of matched required+optional conditions (specificity) -> certainty factor
  firedRules.sort((a, b) => {
    const specA = a.matchedRequired.length * 2 + a.matchedOptional.length;
    const specB = b.matchedRequired.length * 2 + b.matchedOptional.length;
    if (specB !== specA) return specB - specA;
    return b.effectiveCertainty - a.effectiveCertainty;
  });

  partialCandidates.sort((a, b) => {
    if (b.coverage !== a.coverage) return b.coverage - a.coverage;
    return b.effectiveCertainty - a.effectiveCertainty;
  });

  if (firedRules.length > 0) {
    const top = firedRules[0];
    trace.push({
      stepNumber: step++,
      phase: 'Conflict Resolution',
      detail: `Selected primary rule ${top.rule.id} ("${top.rule.title}") via specificity (${top.matchedRequired.length} required + ${top.matchedOptional.length} optional facts) and Certainty Factor ${(top.effectiveCertainty * 100).toFixed(0)}%.`,
    });
    trace.push({
      stepNumber: step++,
      phase: 'Conclusion',
      detail: `Diagnosis reached: ${top.rule.diagnosis}`,
    });
  } else {
    trace.push({
      stepNumber: step++,
      phase: 'Conflict Resolution',
      detail:
        partialCandidates.length > 0
          ? `No single rule had 100% antecedent coverage. Ranked top partial hypothesis ${partialCandidates[0].rule.id} (${(partialCandidates[0].coverage * 100).toFixed(0)}% coverage).`
          : 'No active rules matched current working memory facts.',
    });
    trace.push({
      stepNumber: step++,
      phase: 'Conclusion',
      detail:
        partialCandidates.length > 0
          ? 'Prompt user for missing distinguishing symptoms to confirm partial rule.'
          : 'Recommend selecting primary observed symptoms or inspecting Case-Based Reasoning matches.',
    });
  }

  // Build distinguishing next symptoms from top partial candidates
  const nextSuggestedSymptoms: { symptomId: string; label: string; reason: string }[] = [];
  const seenSuggested = new Set<string>();
  for (const candidate of partialCandidates.slice(0, 4)) {
    for (const missingId of candidate.missingRequired) {
      if (!selectedSet.has(missingId) && !seenSuggested.has(missingId)) {
        seenSuggested.add(missingId);
        nextSuggestedSymptoms.push({
          symptomId: missingId,
          label: getSymptomLabel(missingId),
          reason: `Confirms ${candidate.rule.id}: ${candidate.rule.title}`,
        });
      }
    }
  }

  return {
    firedRules,
    partialCandidates: partialCandidates.slice(0, 4),
    nextSuggestedSymptoms: nextSuggestedSymptoms.slice(0, 4),
    trace,
  };
}

export function runCaseReasoning(
  query: DiagnosticQuery,
  cases: TroubleshootingCase[]
): CaseMatchResult[] {
  const querySymptoms = new Set(query.symptoms);
  const queryError = query.errorCode.trim().toLowerCase();
  const queryNotes = query.notes.trim().toLowerCase();

  const results: CaseMatchResult[] = cases.map((c) => {
    const caseSymptoms = new Set(c.symptoms);
    const sharedSymptoms = c.symptoms.filter((s) => querySymptoms.has(s));
    const unionSize = new Set([...query.symptoms, ...c.symptoms]).size;

    // Dice-weighted symptom similarity rewards matching rare specific symptoms
    const symptomScore =
      querySymptoms.size === 0
        ? 0
        : (2 * sharedSymptoms.length) / (querySymptoms.size + caseSymptoms.size || unionSize || 1);

    const subsystemScore =
      query.subsystemHint === 'all'
        ? sharedSymptoms.some((s) => SYMPTOM_MAP.get(s)?.subsystem === c.subsystem)
          ? 0.75
          : 0.25
        : query.subsystemHint === c.subsystem
          ? 1.0
          : 0.0;

    const deviceScore =
      query.deviceType === 'Any' ? 0.6 : query.deviceType === c.deviceType ? 1.0 : 0.25;

    const osScore = query.os === 'Any' ? 0.6 : query.os === c.os ? 1.0 : 0.25;

    let errorScore = 0;
    if (queryError || queryNotes) {
      const caseCorpus = `${c.errorCode} ${c.title} ${c.rootCause}`.toLowerCase();
      const tokens = `${queryError} ${queryNotes}`
        .split(/[\s,;_-]+/)
        .filter((t) => t.length >= 3);
      if (tokens.length > 0) {
        const hits = tokens.filter((t) => caseCorpus.includes(t)).length;
        errorScore = Math.min(1, hits / Math.min(tokens.length, 2));
      }
    } else {
      errorScore = 0.5; // neutral when no error string given
    }

    const totalSimilarity = Number(
      (
        symptomScore * 0.58 +
        subsystemScore * 0.17 +
        deviceScore * 0.09 +
        osScore * 0.08 +
        errorScore * 0.08
      ).toFixed(3)
    );

    // Dynamic CBR Reuse / Adaptation Guidance
    const adaptationSteps: string[] = [];
    if (query.deviceType !== 'Any' && query.deviceType !== c.deviceType) {
      adaptationSteps.push(
        `Hardware form-factor difference: Case was resolved on a ${c.deviceType}, whereas current target is ${query.deviceType}. Adjust physical access steps accordingly.`
      );
    }
    if (query.os !== 'Any' && query.os !== c.os) {
      adaptationSteps.push(
        `OS adaptation required: Historical fix used ${c.os} tools; map recovery commands to ${query.os}.`
      );
    }
    if (c.adaptationNotes) {
      adaptationSteps.push(c.adaptationNotes);
    }

    return {
      caseRecord: c,
      totalSimilarity,
      breakdown: {
        symptomScore: Number(symptomScore.toFixed(2)),
        subsystemScore: Number(subsystemScore.toFixed(2)),
        deviceScore: Number(deviceScore.toFixed(2)),
        osScore: Number(osScore.toFixed(2)),
        errorScore: Number(errorScore.toFixed(2)),
      },
      sharedSymptoms,
      adaptationSteps,
    };
  });

  return results
    .filter((r) => r.sharedSymptoms.length > 0 || r.breakdown.errorScore > 0.5 || query.symptoms.length === 0)
    .sort((a, b) => b.totalSimilarity - a.totalSimilarity)
    .slice(0, 6);
}

export interface KnowledgeMiningSummary {
  totalRules: number;
  activeRules: number;
  totalCases: number;
  resolvedRate: number;
  avgResolutionMinutes: number;
  hardwareCaseCount: number;
  softwareCaseCount: number;
  subsystemDistribution: {
    subsystem: SubsystemId;
    label: string;
    caseCount: number;
    ruleCount: number;
    avgMinutes: number;
  }[];
  topSymptoms: { symptomId: string; label: string; count: number }[];
  topFiredRules: { id: string; title: string; subsystemLabel: string; fireCount: number }[];
}

export function computeKnowledgeMining(store: KnowledgeStore): KnowledgeMiningSummary {
  const { rules, cases } = store;
  const activeRules = rules.filter((r) => r.active).length;
  const resolvedCount = cases.filter((c) => c.outcome === 'Resolved').length;
  const resolvedRate = cases.length > 0 ? Math.round((resolvedCount / cases.length) * 100) : 0;

  const avgResolutionMinutes =
    cases.length > 0
      ? Math.round(cases.reduce((sum, c) => sum + c.resolutionMinutes, 0) / cases.length)
      : 0;

  const hardwareCaseCount = cases.filter((c) => c.domainType === 'Hardware').length;
  const softwareCaseCount = cases.filter((c) => c.domainType === 'Software').length;

  const subsystems = Object.keys(SUBSYSTEM_META) as SubsystemId[];
  const subsystemDistribution = subsystems
    .map((sub) => {
      const subCases = cases.filter((c) => c.subsystem === sub);
      const subRules = rules.filter((r) => r.subsystem === sub);
      const avgMinutes =
        subCases.length > 0
          ? Math.round(subCases.reduce((s, c) => s + c.resolutionMinutes, 0) / subCases.length)
          : 0;
      return {
        subsystem: sub,
        label: SUBSYSTEM_META[sub].label,
        caseCount: subCases.length,
        ruleCount: subRules.length,
        avgMinutes,
      };
    })
    .sort((a, b) => b.caseCount - a.caseCount);

  const symptomCounts = new Map<string, number>();
  for (const c of cases) {
    for (const s of c.symptoms) {
      symptomCounts.set(s, (symptomCounts.get(s) ?? 0) + 1);
    }
  }
  const topSymptoms = Array.from(symptomCounts.entries())
    .map(([symptomId, count]) => ({
      symptomId,
      label: getSymptomLabel(symptomId),
      count,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const topFiredRules = [...rules]
    .sort((a, b) => b.fireCount - a.fireCount)
    .slice(0, 6)
    .map((r) => ({
      id: r.id,
      title: r.title,
      subsystemLabel: SUBSYSTEM_META[r.subsystem].shortLabel,
      fireCount: r.fireCount,
    }));

  return {
    totalRules: rules.length,
    activeRules,
    totalCases: cases.length,
    resolvedRate,
    avgResolutionMinutes,
    hardwareCaseCount,
    softwareCaseCount,
    subsystemDistribution,
    topSymptoms,
    topFiredRules,
  };
}
