import { z } from 'zod';

const bool = z
  .string()
  .default('false')
  .transform((v) => v === 'true');

const Env = z.object({
  NODE_ENV: z.string().default('development'),
  PORT: z.coerce.number().default(8081),
  DATABASE_URL: z.string().default('postgres://suraksha:suraksha@localhost:5432/suraksha'),
  LLM_PROVIDER: z.enum(['groq', 'ollama', 'none']).default('groq'),
  LLM_FALLBACK: z.enum(['ollama', 'none']).default('none'),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default('openai/gpt-oss-120b'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434'),
  OLLAMA_CHAT_MODEL: z.string().default('qwen3.5:9b'),
  LLM_TEMPERATURE: z.coerce.number().default(0.1),
  LLM_TIMEOUT_MS: z.coerce.number().default(45_000),
  AGENT_TIMEOUT_MS: z.coerce.number().default(60_000),
  RATE_LIMIT_PER_MIN: z.coerce.number().default(30),
  DEV_AUTH_ENABLED: z.string().default('true').transform((v) => v === 'true'),
  LOG_LEVEL: z.string().default('info'),
  DOC_MAX_MB: z.coerce.number().default(10),
  DOC_STORAGE_DIR: z.string().default('./.local/uploads'),
  OCR_LANGS: z.string().default('eng+tel'),
  OCR_MIN_CONFIDENCE: z.coerce.number().default(60),
  DEMO_DOC_CACHE: bool,
  SPEECH_MAX_CHARS: z.coerce.number().default(600),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const cfg = Env.parse(env);
  if (cfg.NODE_ENV === 'production' && cfg.DEV_AUTH_ENABLED) {
    throw new Error('DEV_AUTH_ENABLED must be false in production');
  }
  return cfg;
}
