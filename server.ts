import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createInitialKnowledgeStore } from './src/engine/seedData.ts';
import type {
  DiagnosticLogEntry,
  DiagnosticRule,
  GroupMember,
  KnowledgeStore,
  ProjectMeta,
  TestEvaluationFeedback,
  TroubleshootingCase,
} from './src/types/knowledge.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'knowledge_store.json');

function ensureStore(): KnowledgeStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialKnowledgeStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    return JSON.parse(raw) as KnowledgeStore;
  } catch {
    const fallback = createInitialKnowledgeStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

function saveStore(store: KnowledgeStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  let store = ensureStore();

  // API Routes
  app.get('/api/state', (_req, res) => {
    res.json(store);
  });

  app.post('/api/rules', (req, res) => {
    const rule = req.body as DiagnosticRule;
    if (!rule || !rule.title || !rule.diagnosis || !Array.isArray(rule.requiredSymptoms)) {
      res.status(400).json({ error: 'Invalid rule payload' });
      return;
    }
    const existingMax = store.rules.reduce((max, r) => {
      const n = Number(r.id.replace(/\D/g, ''));
      return Number.isFinite(n) && n > max ? n : max;
    }, 0);
    const id = rule.id && !store.rules.some((r) => r.id === rule.id)
      ? rule.id
      : `R-${String(existingMax + 1).padStart(3, '0')}`;

    const newRule: DiagnosticRule = { ...rule, id, fireCount: rule.fireCount ?? 0 };
    store.rules.unshift(newRule);
    saveStore(store);
    res.status(201).json(newRule);
  });

  app.put('/api/rules/:id', (req, res) => {
    const { id } = req.params;
    const idx = store.rules.findIndex((r) => r.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Rule not found' });
      return;
    }
    store.rules[idx] = { ...store.rules[idx], ...req.body, id };
    saveStore(store);
    res.json(store.rules[idx]);
  });

  app.delete('/api/rules/:id', (req, res) => {
    const { id } = req.params;
    const before = store.rules.length;
    store.rules = store.rules.filter((r) => r.id !== id);
    if (store.rules.length === before) {
      res.status(404).json({ error: 'Rule not found' });
      return;
    }
    saveStore(store);
    res.json({ deleted: id });
  });

  app.post('/api/cases', (req, res) => {
    const incoming = req.body as TroubleshootingCase;
    if (!incoming || !incoming.title || !incoming.rootCause || !incoming.solutionApplied) {
      res.status(400).json({ error: 'Invalid case payload' });
      return;
    }
    const existingMax = store.cases.reduce((max, c) => {
      const n = Number(c.id.replace(/\D/g, ''));
      return Number.isFinite(n) && n > max ? n : max;
    }, 100);
    const id = `CASE-${existingMax + 1}`;
    const newCase: TroubleshootingCase = {
      ...incoming,
      id,
      recordedDate: incoming.recordedDate || new Date().toISOString().slice(0, 10),
    };
    store.cases.unshift(newCase);
    saveStore(store);
    res.status(201).json(newCase);
  });

  app.put('/api/cases/:id', (req, res) => {
    const { id } = req.params;
    const idx = store.cases.findIndex((c) => c.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Case not found' });
      return;
    }
    store.cases[idx] = { ...store.cases[idx], ...req.body, id };
    saveStore(store);
    res.json(store.cases[idx]);
  });

  app.delete('/api/cases/:id', (req, res) => {
    const { id } = req.params;
    const before = store.cases.length;
    store.cases = store.cases.filter((c) => c.id !== id);
    if (store.cases.length === before) {
      res.status(404).json({ error: 'Case not found' });
      return;
    }
    saveStore(store);
    res.json({ deleted: id });
  });

  app.post('/api/diagnostics/log', (req, res) => {
    const entry = req.body as Omit<DiagnosticLogEntry, 'id' | 'timestamp'>;
    const logEntry: DiagnosticLogEntry = {
      ...entry,
      id: `LOG-${Date.now().toString().slice(-6)}`,
      timestamp: new Date().toISOString(),
    };
    store.diagnosticLogs.unshift(logEntry);
    if (store.diagnosticLogs.length > 100) {
      store.diagnosticLogs = store.diagnosticLogs.slice(0, 100);
    }
    if (entry.topRuleId) {
      const rule = store.rules.find((r) => r.id === entry.topRuleId);
      if (rule) {
        rule.fireCount += 1;
      }
    }
    saveStore(store);
    res.status(201).json({ logEntry, rules: store.rules });
  });

  app.post('/api/evaluations', (req, res) => {
    const body = req.body as Omit<TestEvaluationFeedback, 'id' | 'recordedDate'>;
    if (!body || !body.evaluatorName || !body.scenarioTested) {
      res.status(400).json({ error: 'Invalid evaluation payload' });
      return;
    }
    const newEval: TestEvaluationFeedback = {
      ...body,
      id: `EVAL-${String(store.evaluations.length + 1).padStart(2, '0')}`,
      recordedDate: new Date().toISOString().slice(0, 10),
    };
    store.evaluations.unshift(newEval);
    saveStore(store);
    res.status(201).json(newEval);
  });

  app.put('/api/group', (req, res) => {
    const { projectMeta, groupMembers } = req.body as {
      projectMeta?: ProjectMeta;
      groupMembers?: GroupMember[];
    };
    if (projectMeta) {
      store.projectMeta = projectMeta;
    }
    if (Array.isArray(groupMembers) && groupMembers.length > 0) {
      store.groupMembers = groupMembers;
    }
    saveStore(store);
    res.json({ projectMeta: store.projectMeta, groupMembers: store.groupMembers });
  });

  app.post('/api/reset-seed', (_req, res) => {
    store = createInitialKnowledgeStore();
    saveStore(store);
    res.json(store);
  });

  // Mount Vite in dev, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
