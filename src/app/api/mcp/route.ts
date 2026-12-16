import { createClient } from '@supabase/supabase-js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const versions = ['2025-11-25', '2025-06-18', '2025-03-26'];
const summaryTool = {
  name: 'get_training_summary',
  description: 'Get your recorded workout totals and sport breakdown for the past 7 or 30 days. Includes resolved primary workouts and distance coverage.',
  inputSchema: {
    type: 'object',
    properties: { days: { type: 'integer', enum: [7, 30], default: 7 } },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readMessage(request: Request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let input = '';
  let bytes = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) return JSON.parse(input + decoder.decode()) as unknown;
    bytes += chunk.value.byteLength;
    if (bytes > 16_384) {
      await reader.cancel();
      throw new RangeError('Request exceeds 16 KB');
    }
    input += decoder.decode(chunk.value, { stream: true });
  }
}

const reject = (status: number) => new Response(null, {
  status,
  headers: status === 401 ? { ...headers, 'WWW-Authenticate': 'Bearer realm="pacelab"' } : headers,
});

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reject(403);
  const token = /^Bearer (plm_[0-9a-f]{64})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return reject(401);
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim() !== 'application/json') return reject(415);
  const protocol = request.headers.get('mcp-protocol-version');
  if (protocol && !versions.includes(protocol)) return reject(400);

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  });

  let message: unknown;
  try {
    message = await readMessage(request);
  } catch (error) {
    if (error instanceof RangeError) return reject(413);
    return Response.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }, { status: 400, headers });
  }
  const validId = object(message) && (typeof message.id === 'string' || typeof message.id === 'number');
  const id = validId && object(message) ? message.id : null;
  const fail = (code: number, text: string, status = 200) => Response.json(
    { jsonrpc: '2.0', id, error: { code, message: text } }, { status, headers },
  );
  const reply = (result: unknown) => Response.json({ jsonrpc: '2.0', id, result }, { headers });

  if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
    ('id' in message && !validId) || ('params' in message && !object(message.params))) {
    return fail(-32600, 'Invalid request', 400);
  }

  const params = object(message.params) ? message.params : {};
  const args = params.arguments === undefined ? {} : params.arguments;
  const days = object(args) && !Object.hasOwn(args, 'days') ? 7 : object(args) ? args.days : null;
  const allowedCall = message.method === 'tools/call' && validId && params.name === summaryTool.name &&
    object(args) && Object.keys(args).every(key => key === 'days') && (days === 7 || days === 30);
  const result = await db.rpc('mcp_performance_snapshot', { token, days: allowedCall ? days : null });
  if (result.error) return fail(-32603, 'Performance data is temporarily unavailable', 503);
  if (result.data === null) return reject(401);

  if (!validId) return reject(202);
  switch (message.method) {
    case 'initialize':
      return reply({
        protocolVersion: typeof params.protocolVersion === 'string' && versions.includes(params.protocolVersion)
          ? params.protocolVersion : versions[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'pacelab', version: '1.0.0' },
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: [summaryTool] });
    case 'tools/call':
      if (!allowedCall) return fail(-32602, 'Unknown tool or invalid arguments');
      return reply({
        content: [{ type: 'text', text: JSON.stringify(result.data) }],
        structuredContent: result.data,
      });
    default:
      return fail(-32601, 'Method not found');
  }
}

export function GET() {
  return new Response(null, { status: 405, headers: { ...headers, Allow: 'POST' } });
}

export const DELETE = GET;
