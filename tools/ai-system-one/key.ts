import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';

export function demoKey(): string {
  const secrets = existsSync('.secrets') ? parseEnv(readFileSync('.secrets', 'utf8')) : {};
  const key =
    process.env.OPENROUTER_API_KEY ?? secrets.OPENROUTER_API_KEY ?? secrets.OPENAI_API_KEY;
  if (!key?.startsWith('sk-or-v1-')) throw new Error('Set OPENROUTER_API_KEY for this local demo');
  return key;
}
