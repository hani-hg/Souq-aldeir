import crypto from 'node:crypto';

function envValue(name) {
  const value = String(process.env[name] || '').trim();
  return value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ? value.slice(1, -1).trim() : value;
}

function authorized(req) {
  const secret = envValue('CRON_SECRET');
  const supplied = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  return Boolean(secret && supplied && supplied.length === secret.length && crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(secret)));
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });
  // Expired listings and their media are retained for permanent public display and later reactivation.
  return res.status(200).json({ ok: true, skipped: true, reason: 'media_retention_enabled' });
}

export const config = { api: { bodyParser: false } };
