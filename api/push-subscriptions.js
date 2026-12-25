import { firebaseFirestore, verifyFirebaseIdToken } from './_lib/firebase-admin.js';
import { pushSubscriptionShape, subscriptionId } from './_lib/web-push.js';

const FALLBACK_CATEGORIES = ['سيارات', 'عقارات', 'إلكترونيات', 'أدوات كهربائية', 'ملابس', 'إكسسوارات', 'أثاث', 'وظائف', 'خدمات', 'حيوانات', 'رياضة', 'طعام', 'أخرى'];

async function allowedCategories(db) {
  const snap = await db.collection('settings').doc('categories').get().catch(() => null);
  const names = Array.isArray(snap?.data()?.list) ? snap.data().list.map(item => item?.n).filter(name => typeof name === 'string') : FALLBACK_CATEGORIES;
  return new Set(names.map(name => name.trim()).filter(name => name && name !== 'الكل' && name.length <= 80));
}

function categoriesOf(value, allowed) {
  if (!Array.isArray(value) || value.length > 40) return null;
  const categories = [...new Set(value)];
  return categories.every(item => typeof item === 'string' && item.trim() === item && item.length <= 80 && allowed.has(item)) ? categories : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed' });
  const bearer = String(req.headers.authorization || '');
  if (!bearer.startsWith('Bearer ') || bearer.length > 8192) return res.status(401).json({ error: 'Authentication required' });
  try {
    const actor = await verifyFirebaseIdToken(bearer.slice(7));
    const endpoint = req.method === 'DELETE' ? req.body?.endpoint : req.body?.subscription?.endpoint;
    const id = typeof endpoint === 'string' ? subscriptionId(endpoint) : '';
    if (!id || id.length > 128) return res.status(400).json({ error: 'Invalid subscription' });
    const db = firebaseFirestore();
    const ref = db.collection('pushSubscriptions').doc(id);
    if (req.method === 'DELETE') {
      const snap = await ref.get();
      if (snap.exists && snap.data()?.userId !== actor.uid) return res.status(403).json({ error: 'Forbidden' });
      await ref.delete();
      return res.status(200).json({ ok: true });
    }
    const sub = pushSubscriptionShape(req.body?.subscription);
    const categories = categoriesOf(req.body?.categories, await allowedCategories(db));
    const renewalReminders = req.body?.renewalReminders;
    if (!sub || !categories || typeof renewalReminders !== 'boolean' || Buffer.byteLength(JSON.stringify(req.body), 'utf8') > 12 * 1024) {
      return res.status(400).json({ error: 'Invalid subscription settings' });
    }
    await ref.set({ userId: actor.uid, endpoint: sub.endpoint, keys: sub.keys, categories, renewalReminders, updatedAt: new Date() });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error('push-subscriptions:', error?.code || 'request_failed');
    const status = error?.code === 'auth/id-token-error' || error?.code === 'auth/argument-error' ? 401 : 503;
    return res.status(status).json({ error: status === 401 ? 'Invalid authentication' : 'push_service_unavailable' });
  }
}

export const config = { api: { bodyParser: { sizeLimit: '16kb' } } };
