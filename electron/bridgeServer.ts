import http from 'node:http';
import type { BridgeStatus, LiteSnapshot } from '../src/types';

// Nex Lite 47890 bridge (slimmed from Nex): external Nexus/scripts control Lite.
// GET /status, POST /prompt, GET/POST /memories. No /handoff.
// Loopback only. Port occupation is reported explicitly, never silent.
export interface BridgeHandlers {
  getSnapshot: () => LiteSnapshot;
  injectPrompt: (text: string, autoSend?: boolean) => Promise<{ ok: boolean; error?: string }>;
  listMemories: (query?: string) => Promise<unknown>;
  upsertMemory: (body: Record<string, unknown>) => Promise<unknown>;
  onStatus: (status: BridgeStatus) => void;
}

export function startBridgeServer(port: number, handlers: BridgeHandlers): http.Server {
  const server = http.createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    try {
      if (req.method === 'GET' && url.pathname === '/status') {
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, app: 'nex-lite', state: handlers.getSnapshot() }));
        return;
      }
      if (req.method === 'GET' && url.pathname === '/memories') {
        const memories = await handlers.listMemories(url.searchParams.get('q') || undefined);
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, memories }));
        return;
      }
      const body = await readJsonBody(req);
      if (req.method === 'POST' && url.pathname === '/prompt') {
        const text = String(body.text || '').trim();
        if (!text) {
          res.writeHead(400);
          res.end(JSON.stringify({ ok: false, error: 'Missing text' }));
          return;
        }
        const injected = await handlers.injectPrompt(text, Boolean(body.autoSend));
        res.writeHead(200);
        res.end(JSON.stringify({ ok: injected.ok, injected: injected.ok, error: injected.error }));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/memories') {
        const memory = await handlers.upsertMemory(body);
        res.writeHead(200);
        res.end(JSON.stringify({ ok: true, memory }));
        return;
      }
      res.writeHead(404);
      res.end(JSON.stringify({ ok: false, error: 'Not found' }));
    } catch (err) {
      res.writeHead(500);
      res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    handlers.onStatus({
      port,
      listening: false,
      occupied: err.code === 'EADDRINUSE',
      error: err.code === 'EADDRINUSE' ? `Port ${port} occupied (old Nex running?)` : err.message
    });
  });
  server.listen(port, '127.0.0.1', () => {
    handlers.onStatus({ port, listening: true, occupied: false, error: null });
  });
  return server;
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, any>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > 1024 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}
