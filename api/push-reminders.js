import crypto from 'node:crypto';
import { Timestamp } from 'firebase-admin/firestore';
import { firebaseFirestore } from './_lib/firebase-admin.js';
import { sendWebPush } from './_lib/web-push.js';

const DAY = 86400000;
const PAGE_SIZE = 200;

function env(name) {
  const value = String(process.env[name] || '').trim();
  return value.length > 1 && ((value[0] === '"' && value.at(-1) === '"') || (value[0] === "'" && value.at(-1) === "'"))
    ? value.slice(1, -1).trim() : value;
}

function authorized(req) {
  const expected = env('CRON_SECRET');
  const provided = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const expectedBytes = Buffer.from(expected);
  const providedBytes = Buffer.from(provided);
  return Boolean(expected && provided && expectedBytes.length === providedBytes.length && crypto.timingSafeEqual(expectedBytes, providedBytes));
}

function millis(value) {
  return value?.toMillis?.() || Number(value?.seconds || 0) * 1000 || (value instanceof Date ? value.getTime() : 0);
}

async function readAll(query) {
  const docs = [];
  let cursor = null;
  while (true) {
    let pageQuery = query.limit(PAGE_SIZE);
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    docs.push(...page.docs);
    if (page.docs.length < PAGE_SIZE) return docs;
    cursor = page.docs[page.docs.length - 1];
  }
}

async function adsInExpiryRange(db, from, through) {
  const query = db.collection('ads')
    .where('moderationStatus', '==', 'approved')
    .where('expiresAt', '>=', Timestamp.fromMillis(from))
    .where('expiresAt', '<=', Timestamp.fromMillis(through))
    .orderBy('expiresAt', 'asc');
  return readAll(query);
}

async function sendToOwnerSubscriptions(subscriptions, payload) {
  let delivered = 0;
  for (let i = 0; i < subscriptions.length; i += 5) {
    const batch = subscriptions.slice(i, i + 5);
    const results = await Promise.all(batch.map(async doc => {
      const data = doc.data();
      if (!data.endpoint || !data.keys) return false;
      try { return (await sendWebPush({ endpoint: data.endpoint, keys: data.keys }, payload)).sent; }
      catch (error) { console.error('push-reminders delivery:', error?.statusCode || 'delivery_failed'); return false; }
    }));
    delivered += results.filter(Boolean).length;
  }
  return delivered;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!authorized(req)) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const db = firebaseFirestore();
    const now = Date.now();
    const before = await adsInExpiryRange(db, now + 2 * DAY, now + 4 * DAY);
    const after = await adsInExpiryRange(db, now - 2 * DAY, now);
    const due = new Map();
    for (const doc of before) due.set(doc.id, { doc, type: 'before' });
    for (const doc of after) due.set(doc.id, { doc, type: 'after' });

    const ownerCache = new Map();
    async function ownerSubscriptions(uid) {
      if (!ownerCache.has(uid)) {
        ownerCache.set(uid, db.collection('pushSubscriptions')
          .where('userId', '==', uid)
          .where('renewalReminders', '==', true)
          .get());
      }
      return (await ownerCache.get(uid)).docs;
    }

    let sent = 0;
    let marked = 0;
    for (const { doc, type } of due.values()) {
      const ad = doc.data();
      const marker = type === 'before' ? 'webPushRenewalNoticeSentAt' : 'webPushExpiredNoticeSentAt';
      if (ad[marker] || !ad.userId) continue;
      const subscriptions = await ownerSubscriptions(ad.userId);
      if (!subscriptions.length) continue;
      const payload = {
        title: type === 'before' ? 'إعلانك على وشك الانتهاء' : 'انتهت مدة إعلانك',
        body: String(ad.title || 'إعلانك').slice(0, 140),
        url: `/index.html?ad=${encodeURIComponent(doc.id)}`
      };
      const delivered = await sendToOwnerSubscriptions(subscriptions, payload);
      if (delivered > 0) {
        await doc.ref.update({ [marker]: new Date() });
        sent += delivered;
        marked += 1;
      }
    }
    return res.status(200).json({ ok: true, sent, marked, candidates: due.size });
  } catch (error) {
    console.error('push-reminders:', error?.code || 'request_failed');
    return res.status(503).json({ error: 'push_service_unavailable' });
  }
}

export const config = { api: { bodyParser: { sizeLimit: '10kb' } } };
