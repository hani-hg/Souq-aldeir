import { firebaseFirestore, verifyFirebaseIdToken, firebaseAuth } from './_lib/firebase-admin.js';
import { configureWebPush, sendWebPush } from './_lib/web-push.js';

function safeId(value) { return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : ''; }

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const bearer = String(req.headers.authorization || '');
  if (!bearer.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required' });
  try {
    const actor = await verifyFirebaseIdToken(bearer.slice(7));
    const adminUser = await firebaseAuth().getUser(actor.uid);
    if (adminUser.customClaims?.admin !== true) return res.status(403).json({ error: 'Admin claim required' });
    const adId = safeId(req.body?.adId);
    if (!adId) return res.status(400).json({ error: 'Invalid adId' });
    const db = firebaseFirestore();
    const adSnap = await db.collection('ads').doc(adId).get();
    if (!adSnap.exists || adSnap.data()?.moderationStatus !== 'approved') return res.status(404).json({ error: 'Approved ad not found' });
    const ad = adSnap.data();
    configureWebPush();
    const eventId = `published_${adId}`;
    const eventRef = db.collection('pushEvents').doc(eventId);
    const claimed = await db.runTransaction(async tx => {
      const snap = await tx.get(eventRef);
      const prior = snap.data() || {};
      const claimMs = prior.claimedAt?.toMillis?.() || (prior.claimedAt instanceof Date ? prior.claimedAt.getTime() : 0);
      if (prior.status === 'sent' || (prior.status === 'claimed' && Date.now() - claimMs < 10 * 60 * 1000)) return false;
      const claim = { type: 'ad-published', adId, status: 'claimed', claimedAt: new Date(), updatedAt: new Date() };
      if (snap.exists) tx.update(eventRef, claim);
      else tx.create(eventRef, { ...claim, createdAt: new Date() });
      return true;
    });
    if (!claimed) return res.status(200).json({ ok: true, duplicate: true, sent: 0 });
    const category = String(ad.category || '').trim();
    const url = `/index.html?ad=${encodeURIComponent(adId)}`;
    const payload = { title: String(ad.title || 'إعلان جديد').slice(0, 100), body: String(ad.description || 'تم نشر إعلان جديد في فئتك').slice(0, 180), url };
    let sent = 0;
    let failed = 0;
    let eligibleRecipients = 0;
    let cursor = null;
    if (category) {
      const subscriptions = db.collection('pushSubscriptions')
        .where('categories', 'array-contains', category)
        .orderBy('__name__');
      while (true) {
        let query = subscriptions.limit(500);
        if (cursor) query = query.startAfter(cursor);
        const page = await query.get();
        if (!page.docs.length) break;
        cursor = page.docs[page.docs.length - 1];
        const recipients = page.docs
          .map(doc => doc.data())
          .filter(data => data.userId !== ad.userId && typeof data.endpoint === 'string' && data.keys && typeof data.keys.p256dh === 'string' && typeof data.keys.auth === 'string');
        eligibleRecipients += recipients.length;
        for (let i = 0; i < recipients.length; i += 10) {
          const results = await Promise.all(recipients.slice(i, i + 10).map(async data => {
            try { return (await sendWebPush({ endpoint: data.endpoint, keys: data.keys }, payload)).sent; }
            catch (error) { failed += 1; console.error('push-ad-published delivery:', error?.statusCode || 'delivery_failed'); return false; }
          }));
          sent += results.filter(Boolean).length;
        }
        if (page.docs.length < 500) break;
      }
    }
    const noRecipients = eligibleRecipients === 0;
    await eventRef.update({ status: sent > 0 || noRecipients ? 'sent' : 'failed', sent, failed, completedAt: new Date() });
    if (sent === 0 && !noRecipients) return res.status(503).json({ error: 'push_delivery_failed' });
    return res.status(200).json({ ok: true, sent });
  } catch (error) {
    console.error('push-ad-published:', error?.code || 'request_failed');
    const status = error?.code === 'auth/id-token-error' || error?.code === 'auth/argument-error' ? 401 : 503;
    return res.status(status).json({ error: status === 401 ? 'Invalid authentication' : 'push_service_unavailable' });
  }
}
