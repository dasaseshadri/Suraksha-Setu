// Dev host for the agent router: dev auth shim (SPEC 3.2 rule 5) and the API under /api/v1.
import express from 'express';
import pg from 'pg';
import { loadConfig } from './config.js';
import { loadPrincipal } from './data/repo.js';
import { buildAgentGraph } from './graph/build.js';
import { createLlm } from './llm/model.js';
import { createAgentRouter } from './router/index.js';

try {
  process.loadEnvFile('.env');
} catch {
  // .env is optional
}

const cfg = loadConfig();
const db = new pg.Pool({ connectionString: cfg.DATABASE_URL });
const llm = createLlm(cfg);
const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

if (cfg.DEV_AUTH_ENABLED) {
  app.use(async (req, _res, next) => {
    const userId = req.header('x-dev-user');
    if (userId) req.principal = (await loadPrincipal(db, userId)) ?? undefined;
    next();
  });
}

app.use('/api/v1', createAgentRouter({ db, graph: buildAgentGraph(), cfg, llm }));

const server = app.listen(cfg.PORT, () => {
  console.log(`SurakshaSetu agent on http://localhost:${cfg.PORT} (LLM: ${llm ? cfg.LLM_PROVIDER : 'none, rules + templates'})`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => server.close(() => db.end().then(() => process.exit(0))));
}
