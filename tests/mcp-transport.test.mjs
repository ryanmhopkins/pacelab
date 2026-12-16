import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

const mockSupabase = `
  export function createClient() {
    return {
      async rpc(name, {token, days}) {
        if (name !== 'mcp_performance_snapshot') throw new Error('Unexpected database call');
        if (token !== 'plm_' + 'a'.repeat(64)) return {data: null};
        return {data: days ? {sessions: 2, days} : {}};
      },
    };
  }
`;

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@supabase/supabase-js') {
      return { url: 'data:text/javascript,' + encodeURIComponent(mockSupabase), shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { GET, POST } = await import('../src/app/api/mcp/route.ts');
hook.deregister();

const url = 'https://pacelab.invalid/api/mcp';
const token = 'plm_' + 'a'.repeat(64);
const send = (body, headers = {}) => POST(new Request(url, {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}));
const rpc = (method, params, id = 1) => ({ jsonrpc: '2.0', id, method, params });

test('rejects missing and invalid credentials and foreign browser origins', async () => {
  assert.equal((await send(rpc('ping'), { Authorization: '' })).status, 401);
  assert.equal((await send(rpc('ping'), { Authorization: 'Bearer plm_' + '0'.repeat(64) })).status, 401);
  assert.equal((await send(rpc('ping'), { Origin: 'https://another.invalid' })).status, 403);
  assert.equal(GET().status, 405);
});

test('negotiates MCP and publishes only the read-only training tool', async () => {
  const init = await send(rpc('initialize', { protocolVersion: '2025-11-25' }));
  assert.equal((await init.json()).result.protocolVersion, '2025-11-25');
  assert.match(init.headers.get('cache-control'), /private, no-store/);
  const notification = await send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  assert.equal(notification.status, 202);
  const list = await send(rpc('tools/list'));
  const tools = (await list.json()).result.tools;
  assert.deepEqual(tools.map(tool => tool.name), ['get_training_summary']);
  assert.equal(tools[0].annotations.readOnlyHint, true);
});

test('accepts supported date windows and rejects arbitrary account or write parameters', async () => {
  const result = await send(rpc('tools/call', { name: 'get_training_summary', arguments: { days: 30 } }));
  assert.deepEqual((await result.json()).result.structuredContent, { sessions: 2, days: 30 });
  const extra = await send(rpc('tools/call', { name: 'get_training_summary', arguments: { days: 7, owner: 'another-user' } }));
  assert.equal((await extra.json()).error.code, -32602);
  const write = await send(rpc('tools/call', { name: 'write_workout' }));
  assert.equal((await write.json()).error.code, -32602);
});

test('rejects invalid bodies, media types, protocol versions and oversized requests', async () => {
  assert.equal((await send(rpc('ping'), { 'MCP-Protocol-Version': 'unknown' })).status, 400);
  assert.equal((await send(rpc('ping'), { 'Content-Type': 'text/plain' })).status, 415);
  assert.equal((await send('{')).status, 400);
  assert.equal((await send(JSON.stringify({ padding: 'x'.repeat(17_000) }))).status, 413);
});
