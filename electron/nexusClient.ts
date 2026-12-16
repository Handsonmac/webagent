import http from 'node:http';

// Slim Nexus local bridge client (127.0.0.1:8787/mcp, loopback).
// Used for the online status dot and for 47890 /memories read/write.
const NEXUS_MCP_URL = 'http://127.0.0.1:8787/mcp';
let nextId = 1;

function postJson(body: unknown, timeoutMs = 15000): Promise<string> {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      NEXUS_MCP_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          'Content-Length': Buffer.byteLength(data)
        },
        timeout: timeoutMs
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if ((res.statusCode || 500) >= 400) {
            reject(new Error(`Nexus bridge HTTP ${res.statusCode}: ${text.slice(0, 200)}`));
          } else {
            resolve(text);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Nexus bridge timeout')));
    req.on('error', reject);
    req.end(data);
  });
}

function parseMcpResult(raw: string): any {
  let payload: any = null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    payload = JSON.parse(trimmed);
  } else {
    for (const line of trimmed.split('\n')) {
      const s = line.trim();
      if (s.startsWith('data:')) {
        try {
          payload = JSON.parse(s.slice(5).trim());
        } catch {
          // ignore keepalive lines
        }
      }
    }
  }
  if (!payload) throw new Error('Nexus bridge: unparseable response');
  if (payload.error) throw new Error(payload.error.message || 'Nexus bridge error');
  const result = payload.result || {};
  if (result.structuredContent) return result.structuredContent;
  const text = result.content?.find((c: any) => c.type === 'text')?.text;
  if (typeof text === 'string') {
    try {
      return JSON.parse(text);
    } catch {
      return { text };
    }
  }
  return result;
}

export async function callNexusTool(
  tool: string,
  args: Record<string, unknown> = {},
  timeoutMs = 15000
): Promise<any> {
  const raw = await postJson(
    {
      jsonrpc: '2.0',
      id: nextId++,
      method: 'tools/call',
      params: { name: 'nexus_execute_action', arguments: { tool, arguments: args } }
    },
    timeoutMs
  );
  const parsed = parseMcpResult(raw);
  if (parsed && parsed.success === false) {
    throw new Error(parsed.error || `Nexus tool ${tool} failed`);
  }
  return parsed;
}

export async function nexusHealth(timeoutMs = 4000): Promise<boolean> {
  try {
    const raw = await postJson(
      { jsonrpc: '2.0', id: nextId++, method: 'tools/list', params: {} },
      timeoutMs
    );
    const parsed = parseMcpResult(raw);
    return Boolean(parsed && (Array.isArray(parsed.tools) || parsed.bridgeVersion));
  } catch {
    return false;
  }
}

export async function nexusListMemories(query?: string, limit = 50): Promise<unknown> {
  const res = query
    ? await callNexusTool('nexus_memory_search', { query, limit })
    : await callNexusTool('nexus_memory_list', { limit });
  return res?.memories ?? res?.items ?? res;
}

export async function nexusUpsertMemory(body: Record<string, unknown>): Promise<unknown> {
  const res = await callNexusTool('nexus_memory_set', {
    key: String(body.key || ''),
    content: String(body.content || ''),
    type: body.type,
    scope: body.scope,
    importance: body.importance,
    source: 'nex-lite-47890'
  });
  return res?.memory ?? res;
}
