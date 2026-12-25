const HANDLERS = Object.freeze({
  config: () => import('./_lib/push-handlers/config.js'),
  subscriptions: () => import('./_lib/push-handlers/subscriptions.js'),
  published: () => import('./_lib/push-handlers/published.js'),
  reminders: () => import('./_lib/push-handlers/reminders.js')
});

function routeFor(req) {
  const queryValue = req.query?.pushRoute;
  if (typeof queryValue === 'string') return queryValue;
  try { return new URL(String(req.url || '/'), 'https://internal.invalid').searchParams.get('pushRoute') || 'published'; }
  catch (_) { return 'published'; }
}

export default async function handler(req, res) {
  const route = routeFor(req);
  const loadHandler = HANDLERS[route];
  if (!loadHandler) return res.status(404).json({ error: 'Not found' });
  try {
    const module = await loadHandler();
    return await module.default(req, res);
  } catch (error) {
    console.error('web-push handler load failed:', route, error?.code || error?.name || 'unknown_error');
    return res.status(503).json({ error: 'push_service_unavailable' });
  }
}

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };
