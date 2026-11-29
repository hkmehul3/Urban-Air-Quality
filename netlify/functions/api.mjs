import { handleApiRequest } from '../../lib/apiRouter.js';

function getEnv(key) {
  if (typeof globalThis.Netlify?.env?.get === 'function') {
    return globalThis.Netlify.env.get(key);
  }
  return process.env[key];
}

export default async (req, context) => {
  const url = new URL(req.url);
  const method = req.method.toUpperCase();
  const body = method === 'POST' ? await req.json().catch(() => ({})) : {};
  const serverKey = getEnv('GEMINI_API_KEY') || null;
  const clientIp = context?.ip || req.headers.get('x-nf-client-connection-ip') || 'local';

  const result = await handleApiRequest({
    method,
    pathname: url.pathname,
    searchParams: url.searchParams,
    body,
    serverKey,
    clientIp
  });

  return new Response(JSON.stringify(result.body), {
    status: result.status,
    headers: result.headers
  });
};

export const config = {
  path: '/api/*'
};
