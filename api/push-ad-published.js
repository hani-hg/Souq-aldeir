import publishedHandler from './_lib/push-handlers/published.js';
import configHandler from './_lib/push-handlers/config.js';
import subscriptionsHandler from './_lib/push-handlers/subscriptions.js';
import remindersHandler from './_lib/push-handlers/reminders.js';

const handlers = Object.freeze({
  config: configHandler,
  subscriptions: subscriptionsHandler,
  published: publishedHandler,
  reminders: remindersHandler
});

function routeFor(req) {
  const queryValue = req.query?.pushRoute;
  if (typeof queryValue === 'string') return queryValue;
  try { return new URL(String(req.url || '/'), 'https://internal.invalid').searchParams.get('pushRoute') || 'published'; }
  catch (_) { return 'published'; }
}

export default async function handler(req, res) {
  const route = routeFor(req);
  const selected = handlers[route];
  if (!selected) return res.status(404).json({ error: 'Not found' });
  return selected(req, res);
}

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };
