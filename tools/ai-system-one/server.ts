import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import {
  createGridCommandHandler,
  createOpenRouterJevEngine,
  createSystemOneProvider,
  listenNodeGateway,
} from '@libregrid/ai-gateway';
import { demoChat } from './chat';
import { demoKey } from './key';

const apiKey = demoKey();
const jev = createGridCommandHandler({
  provider: createSystemOneProvider({ engine: createOpenRouterJevEngine({ apiKey }) }),
});
const fallback = demoChat(apiKey);
const chat = createGridCommandHandler({ timeoutMs: 60_000, provider: fallback });
const auto = createGridCommandHandler({
  timeoutMs: 68_000,
  provider: createSystemOneProvider({
    engine: createOpenRouterJevEngine({ apiKey }),
    fallback,
  }),
});
const html = readFileSync('tools/ai-system-one/index.html', 'utf8');
const script = await build({
  entryPoints: ['tools/ai-system-one/browser.ts'],
  tsconfig: 'tsconfig.base.json',
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'esm',
});
const port = 8790;
const origin = `http://127.0.0.1:${port}`;
await listenNodeGateway({
  port,
  host: '127.0.0.1',
  async handler(request) {
    const url = new URL(request.url);
    if (url.origin !== origin) return new Response(null, { status: 403 });
    if (request.method === 'GET' && url.pathname === '/') {
      return new Response(html, {
        headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY' },
      });
    }
    if (request.method === 'GET' && url.pathname === '/app.js') {
      return new Response(script.outputFiles[0]!.text, {
        headers: { 'content-type': 'text/javascript' },
      });
    }
    const handle =
      url.pathname === '/auto'
        ? auto
        : url.pathname === '/jev'
          ? jev
          : url.pathname === '/chat'
            ? chat
            : null;
    if (!handle || request.method !== 'POST') return new Response(null, { status: 404 });
    if (
      request.headers.get('origin') !== origin ||
      request.headers.get('content-type') !== 'application/json'
    ) {
      return new Response(null, { status: 403 });
    }
    return handle(
      new Request(origin + '/v1/grid-command', {
        method: 'POST',
        signal: request.signal,
        headers: request.headers,
        body: await request.text(),
      }),
    );
  },
});
console.log(`LibreGrid local comparison at ${origin}`);
