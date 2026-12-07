import { RoomDurableObject } from './roomDurableObject';
import { executeRpc } from './rpc';
import { RpcHttpError, type WorkerEnv } from './types';

export { RoomDurableObject };

function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') ?? '*';
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return Response.json(
        { ok: true, backend: 'cloudflare-d1-do', ts: new Date().toISOString() },
        { headers: corsHeaders(request) },
      );
    }

    if (url.pathname.startsWith('/api/rpc/') && request.method === 'POST') {
      const fnName = decodeURIComponent(url.pathname.slice('/api/rpc/'.length)).trim();
      if (!fnName) {
        return Response.json(
          { data: null, error: { message: 'Missing RPC name' } },
          { status: 400, headers: corsHeaders(request) },
        );
      }

      try {
        const bodyText = await request.text();
        const params = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
        const data = await executeRpc(env.DB, fnName, params);
        return Response.json({ data, error: null }, { headers: corsHeaders(request) });
      } catch (err: unknown) {
        if (err instanceof RpcHttpError) {
          return Response.json(
            { data: null, error: { message: err.message } },
            { status: err.status, headers: corsHeaders(request) },
          );
        }
        const message = err instanceof Error ? err.message : 'Internal server error';
        console.error(JSON.stringify({ event: 'rpc_error', fnName, message }));
        return Response.json(
          { data: null, error: { message } },
          { status: 500, headers: corsHeaders(request) },
        );
      }
    }

    if (url.pathname.startsWith('/ws/')) {
      const topic = decodeURIComponent(url.pathname.slice('/ws/'.length)).trim();
      if (!topic) {
        return new Response('Missing room topic', { status: 400 });
      }
      const id = env.ROOMS.idFromName(topic);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not found', { status: 404 });
  },
};
