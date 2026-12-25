import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const root = new URL('..', import.meta.url).pathname;
const requiredFiles = [
  'index.html',
  'css/style.css',
  'js/firebase-config.js',
  'js/utils.js',
  'js/ads.js',
  'js/auth.js',
  'js/chat.js',
  'js/modal.js',
  'js/presence.js',
  'js/share.js',
  'js/admin.js',
  'js/celebrations.js',
  'js/audio.js',
  'js/app.js',
  'server/index.js',
  'api/password-reset.js',
  'api/cleanup-expired.js',
  'api/push-ad-published.js',
  'api/_lib/push-handlers/config.js',
  'api/_lib/push-handlers/subscriptions.js',
  'api/_lib/push-handlers/published.js',
  'api/_lib/push-handlers/reminders.js',
  'api/_lib/web-push.js',
  'web-push/sw.js',
  'reset-password.html',
  'js/reset-password.js',
  'terms.html',
  'favicon.ico',
  'api/cloudinary-sign.js',
  'api/notify-telegram.js',
  'api/health.js',
  'api/supabase-config.js',
  'api/admin-messages.js',
  'api/audio-sign.js',
  'api/audio-delete.js',
  'supabase/presence_policies.sql',
  'supabase/README.md',
  'package.json',
  '.env.example',
  'manifest.json',
  'sw.js',
  'firestore.rules',
  'firestore.indexes.json',
  'firebase.json',
  'vercel.json'
];

for (const file of requiredFiles) {
  if (!existsSync(join(root, file))) throw new Error(`Missing required file: ${file}`);
}

const html = readFileSync(join(root, 'index.html'), 'utf8');
const auth = readFileSync(join(root, 'js/auth.js'), 'utf8');
const celebrations = readFileSync(join(root, 'js/celebrations.js'), 'utf8');
const presence = readFileSync(join(root, 'js/presence.js'), 'utf8');
const supabaseConfig = readFileSync(join(root, 'api/supabase-config.js'), 'utf8');
const presencePolicies = readFileSync(join(root, 'supabase/presence_policies.sql'), 'utf8');
const theme = readFileSync(join(root, 'js/theme.js'), 'utf8');
const scripts = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(match => match[1]);
const order = ['js/firebase-config.js', 'js/utils.js', 'js/modal.js', 'js/ads.js', 'js/auth.js', 'js/chat.js', 'js/presence.js', 'js/fcm.js', 'js/audio.js', 'js/share.js', 'js/admin.js', 'js/celebrations.js', 'js/app.js'];
const positions = order.map(file => scripts.indexOf(file));
if (positions.some(position => position < 0)) throw new Error('A required script is not loaded by index.html');
if (!positions.every((position, index) => index === 0 || position > positions[index - 1])) {
  throw new Error('Application scripts are loaded in an unsafe order');
}
if (!html.includes('lang="ar"') || !html.includes('dir="rtl"')) throw new Error('Arabic RTL document metadata is missing');
if (!html.includes("localStorage.getItem('souq-aldeir-theme') === 'light' ? 'light' : 'dark'") || !theme.includes("setTheme(savedTheme === 'light' ? 'light' : 'dark', false)")) {
  throw new Error('Dark mode must be the default unless a user explicitly selected light mode');
}
if (!html.includes('href="/favicon.ico"')) throw new Error('Stable favicon link is missing');
if (!html.includes('serviceWorker.register')) throw new Error('PWA service worker registration is missing');
if (!html.includes('@supabase/supabase-js@2.117.3') || !html.includes('js/presence.js')) throw new Error('Supabase Realtime client or Presence module is missing');
if (!presence.includes('private: true') || presence.includes('private: false') || !presence.includes('accessToken: async ()') || !presence.includes('firebaseUser.getIdToken()') || !presence.includes('souq-presence:${userId}')) throw new Error('Private Firebase-authenticated Presence channel is missing');
if (!presencePolicies.includes("extension = 'presence'") || !presencePolicies.includes("'https://securetoken.google.com/souq-aldeir'") || !presencePolicies.includes("'aud') = 'souq-aldeir'") || !presencePolicies.includes("'souq-presence:' || (SELECT auth.jwt() ->> 'sub')")) throw new Error('Presence RLS policies do not validate Firebase issuer/audience and own-topic publishing');
if (!supabaseConfig.includes('SUPABASE_URL') || !supabaseConfig.includes('SUPABASE_ANON_KEY') || !supabaseConfig.includes('isServiceRoleKey') || !supabaseConfig.includes('no-store')) throw new Error('Supabase config endpoint must return public keys only without caching');
if (!auth.includes('startOnlinePresence(u.uid)') || !auth.includes('stopOnlinePresence()')) throw new Error('Presence lifecycle is not connected to Firebase auth');
if (!readFileSync(join(root, '.env.example'), 'utf8').includes('SUPABASE_ANON_KEY=')) throw new Error('Supabase public environment variables are undocumented');
const audio = readFileSync(join(root, 'js/audio.js'), 'utf8');
const audioSign = readFileSync(join(root, 'api/audio-sign.js'), 'utf8');
const audioDelete = readFileSync(join(root, 'api/audio-delete.js'), 'utf8');
if (!html.includes('id="audioToggle"') || !html.includes('js/audio.js') || !audio.includes('loadSiteAudio')) {
  throw new Error('Audio player UI or initialization is missing');
}
if (!audio.includes('2 * 1024 * 1024') || !audio.includes('audio/mpeg') || !audio.includes("collection('settings').doc('audio')")) {
  throw new Error('Audio upload validation or settings storage is missing');
}
if (!audioSign.includes('customClaims?.admin !== true') || !audioSign.includes('2 * 1024 * 1024') || !audioSign.includes("resourceType: 'video'")) {
  throw new Error('Audio upload API authorization or size limit is missing');
}
if (!audioDelete.includes('customClaims?.admin !== true') || !audioDelete.includes('/video/destroy')) {
  throw new Error('Audio deletion API authorization or Cloudinary resource type is missing');
}
const dot = { dataset: { presenceUser: 'user-online' }, hidden: true, title: '', attrs: {}, classList: { contains: () => false }, setAttribute(k, v) { this.attrs[k] = v; } };
const label = { dataset: { presenceUser: 'user-online' }, hidden: true, attrs: {}, classList: { contains: name => name === 'presence-label' }, setAttribute(k, v) { this.attrs[k] = v; } };
const presenceContext = { document: { querySelectorAll: () => [dot, label] }, console, window: {} };
runInNewContext(`${presence}\nconst testPresenceChannel = { presenceState: () => ({ 'tab-1': [{}] }) };\nsouqPresenceChannels.set('user-online', testPresenceChannel);\nglobalThis.syncTestPresence = () => updatePresenceUser('user-online', testPresenceChannel, souqPresenceGeneration);`, presenceContext);
presenceContext.syncTestPresence();
if (dot.hidden || label.hidden || dot.title !== 'متصل الآن') throw new Error('Online user must receive a visible green presence indicator');
presenceContext.syncTestPresence = runInNewContext("() => { globalThis.testPresenceChannel = { presenceState: () => ({}) }; souqPresenceChannels.set('user-online', globalThis.testPresenceChannel); updatePresenceUser('user-online', globalThis.testPresenceChannel, souqPresenceGeneration); }", presenceContext);
presenceContext.syncTestPresence();
if (!dot.hidden || !label.hidden) throw new Error('Presence indicator must hide after a user leaves');
const fakeChannels = [];
let supabaseClientOptions;
const fakeClient = {
  channel(topic, options) {
    const fakeChannel = {
      topic, options, handlers: {}, state: {}, trackCalls: 0, trackedPayload: null,
      on(_type, filter, callback) { this.handlers[filter.event] = callback; return this; },
      subscribe(callback) { callback('SUBSCRIBED'); return this; },
      track(payload) { this.trackCalls += 1; this.trackedPayload = payload; return Promise.resolve('ok'); },
      presenceState() { return this.state; }
    };
    fakeChannels.push(fakeChannel);
    return fakeChannel;
  },
  removeChannel() { return Promise.resolve('ok'); }
};
const secureContext = {
  document: { querySelectorAll: () => [] }, console,
  URL,
  window: { supabase: { createClient: (_url, _key, options) => { supabaseClientOptions = options; return fakeClient; } } },
  auth: { currentUser: { uid: 'current-user', getIdToken: async () => 'firebase-id-token' } },
  chatsCache: [{ participants: ['current-user', 'peer-user'] }],
  fetch: async () => ({ ok: true, json: async () => ({ url: 'https://test-project.supabase.co', anonKey: 'public-key' }) })
};
runInNewContext(`${presence}\nglobalThis.startPresenceForTest = startOnlinePresence;`, secureContext);
await secureContext.startPresenceForTest('current-user');
await new Promise(resolve => setImmediate(resolve));
if (await supabaseClientOptions.accessToken() !== 'firebase-id-token') throw new Error('Supabase Realtime must receive the Firebase ID token');
if (fakeChannels.length !== 2 || fakeChannels.some(channel => channel.options.config.private !== true || channel.options.config.presence.enabled !== true)) throw new Error('All Presence topics must use private Realtime channels with Presence enabled');
if (fakeChannels[0].topic !== 'souq-presence:current-user' || fakeChannels[0].trackCalls !== 1 || fakeChannels[1].trackCalls !== 0) throw new Error('A Firebase user may publish Presence only to their own UID topic');
if (!html.includes('id="siteShareBtn"') || !html.includes('qrcode.min.js')) throw new Error('QR sharing UI is missing');
if (!html.includes('طلب تمييز، هدية من سوق دير الزور') || html.includes('plan-price') || html.includes('إتمام الدفع')) throw new Error('Gift featured flow or no-payment UI is missing');
if (!html.includes('canvas-confetti@1.9.3') || !html.includes('id="welcomeGiftModal"') || !html.includes('id="featureAwardModal"')) throw new Error('Celebration modals or confetti library are missing');
if (html.includes('id="adVideo"') || html.includes('videoHelp')) throw new Error('Video upload UI must be removed');
if (html.includes('id="adDuration"')) throw new Error('Ad duration selector should be removed');

const supabaseConfigHandler = (await import(new URL('../api/supabase-config.js', import.meta.url))).default;
function mockApiResponse() {
  return {
    headers: {}, statusCode: 200, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
const oldSupabaseUrl = process.env.SUPABASE_URL;
const oldSupabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const oldSupabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
process.env.SUPABASE_URL = 'https://test-project.supabase.co';
process.env.SUPABASE_ANON_KEY = 'public-anon-test-key';
delete process.env.SUPABASE_PUBLISHABLE_KEY;
const publicConfigResponse = mockApiResponse();
supabaseConfigHandler({ method: 'GET' }, publicConfigResponse);
if (publicConfigResponse.statusCode !== 200 || publicConfigResponse.body?.anonKey !== 'public-anon-test-key' || publicConfigResponse.headers['Cache-Control']?.includes('no-store') !== true) throw new Error('Supabase endpoint must serve the anon key without caching');
process.env.SUPABASE_ANON_KEY = 'sb_secret_test_key';
const secretConfigResponse = mockApiResponse();
supabaseConfigHandler({ method: 'GET' }, secretConfigResponse);
if (secretConfigResponse.statusCode !== 503 || secretConfigResponse.body?.anonKey) throw new Error('Supabase endpoint must never return a secret key');
if (oldSupabaseUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldSupabaseUrl;
if (oldSupabaseAnonKey === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = oldSupabaseAnonKey;
if (oldSupabasePublishableKey === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY; else process.env.SUPABASE_PUBLISHABLE_KEY = oldSupabasePublishableKey;
if (auth.includes('SOUQ2025ADMIN') || auth.includes('secretAdminTap')) {
  throw new Error('Client-side admin escalation path is still present');
}
if (!auth.includes('id="resetEmail"') && !html.includes('id="resetEmail"')) {
  throw new Error('Email reset field is missing');
}
if (!auth.includes("fetch('/api/password-reset'") || !auth.includes('doResetStep1')) {
  throw new Error('Password reset must use the Resend backend endpoint');
}
if (!auth.includes('phoneIndexRef.set(')) throw new Error('Signup phone index must use Firebase Web SDK set');
if (!auth.includes("'permission-denied':") || !auth.includes("'unavailable':")) throw new Error('Signup Firebase error mapping is incomplete');
if (!auth.includes('reauthenticateWithCredential')) {
  throw new Error('Sensitive account changes must reauthenticate the user');
}
if (!auth.includes('phoneIndex')) {
  throw new Error('Phone uniqueness index is missing');
}
if (!auth.includes('signupConfirmPass') && !html.includes('id="signupConfirmPass"')) {
  throw new Error('Signup confirm-password field is missing');
}
if (!auth.includes('togglePassword')) {
  throw new Error('Password visibility toggle helper is missing');
}
if (!auth.includes('initAuthWiring')) {
  throw new Error('Auth keyboard/hint wiring is missing');
}
if (!auth.includes('welcomeModalShown: true') || !auth.includes('showWelcomeCelebration(name)')) {
  throw new Error('New account welcome state/modal is missing');
}
if (celebrations.includes('setTimeout(() => closeCelebrationModal(id), 5500)') || !celebrations.includes('function closeCelebrationModal')) {
  throw new Error('Celebration messages must remain open until manually dismissed');
}
if (!html.includes('>إزالة الرسالة</button>') || !celebrations.includes('function addFeatureNoticeToBatch')) {
  throw new Error('Manual remove buttons or durable feature-award notice are missing');
}
if (!html.includes('id="loginGoogleBtn"') || !html.includes('id="signupGoogleBtn"') || !auth.includes('async function doGoogleSignIn') || !auth.includes('async function completeGoogleProfile') || !auth.includes('new firebase.auth.GoogleAuthProvider()') || !auth.includes('signInWithRedirect')) {
  throw new Error('Google sign-in buttons or profile completion flow are missing');
}
const signupStartIdx = auth.indexOf('async function doSignup');
const signupEndIdx = auth.indexOf('/* ── Reset password ── */', signupStartIdx);
const signupFlow = auth.slice(signupStartIdx, signupEndIdx);
const usersSetIdx = signupFlow.indexOf("collection('users').doc(cred.user.uid).set");
const phoneIdxCreateIdx = signupFlow.indexOf('phoneIndexRef.set');
if (usersSetIdx < 0 || phoneIdxCreateIdx < 0 || usersSetIdx > phoneIdxCreateIdx) {
  throw new Error('Signup must create the users doc before phoneIndex (anti-squatting)');
}
const ads = readFileSync(join(root, 'js/ads.js'), 'utf8');
const firestoreRules = readFileSync(join(root, 'firestore.rules'), 'utf8');
const admin = readFileSync(join(root, 'js/admin.js'), 'utf8');
const renewalApi = readFileSync(join(root, 'api/renew-ad.js'), 'utf8');
const cleanupApi = readFileSync(join(root, 'api/cleanup-expired.js'), 'utf8');
const vercelConfig = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
const chat = readFileSync(join(root, 'js/chat.js'), 'utf8');
const app = readFileSync(join(root, 'js/app.js'), 'utf8');
if (!ads.includes('window.CATS = CATS') || !ads.includes('async function loadCategoriesFromFirestore')) {
  throw new Error('Category list must be shared with admin and loaded from Firestore');
}
if (!app.includes('loadCategoriesFromFirestore()')) throw new Error('Saved categories are not loaded at startup');
if (!admin.includes('window.CATS.push({ n: name, i: icon })') || !admin.includes('هذه الفئة موجودة بالفعل')) {
  throw new Error('Admin category creation or duplicate guard is missing');
}
if (!admin.includes('تعذر حفظ الفئات. تحقق من الاتصال وصلاحيات المدير')) {
  throw new Error('Category save failures must be visible to the admin');
}
if (!ads.includes('const durationDays = 3650')) throw new Error('Ad duration is not fixed at 3650 days');
if (!ads.includes('escapeHtml(ad.description)') || !ads.includes('safeMediaUrl(images[0])')) throw new Error('Ad detail media/text sanitization is missing');
const adCreateStart = ads.indexOf("db.collection('ads').add({");
const adCreateBlock = adCreateStart >= 0 ? ads.slice(adCreateStart, adCreateStart + 1400) : '';
if (adCreateBlock.includes('userEmail')) throw new Error('Public ad must not store user email');
if (ads.includes('upload_preset') || !ads.includes('getSignedUpload')) throw new Error('Uploads must use authenticated signed upload');
if (ads.includes('videoUrl') || ads.includes('adVideo')) throw new Error('Video support must be removed from ad logic');
if (!ads.includes("moderationStatus: 'pending'")) throw new Error('New ads must enter moderation');
if (!firestoreRules.includes("'imageUrl', 'moderationStatus'") || !ads.includes("updateData = { title, description: desc, price: parseFloat(price) || 0, category: cat, moderationStatus: 'pending' }")) {
  throw new Error('Owner ad edits must be allowed to set moderationStatus to pending');
}
if (!ads.includes('adHidePhone') || !ads.includes('adPrivateContacts')) throw new Error('Private phone option is missing');
if (!html.includes('id="adHidePhone"')) throw new Error('Ad phone privacy checkbox is missing');
if (!ads.includes('isPublicAd')) throw new Error('Public ad visibility filter is missing');
if (!ads.includes("where('moderationStatus', '==', 'approved')")) throw new Error('Public ads query must require approved moderation status');
if (!ads.includes("where('userId', '==', currentUser.uid)")) throw new Error('Owner ads query is missing');
if (!admin.includes('adminSetAdModerationStatus')) throw new Error('Admin moderation controls are missing');
if (!admin.includes('function adminRenewAd') || !admin.includes('تجديد 20 يومًا، بما في ذلك الإعلان المنتهي') || !admin.includes('renewedAt: firebase.firestore.FieldValue.serverTimestamp()')) {
  throw new Error('Admin user-ad renewal controls are missing');
}
if (!ads.includes('function isExpiredAd(ad)') || !ads.includes("class=\"ad-expired-badge\"")) {
  throw new Error('Expired ads must remain visible with an expiry label');
}
if (ads.includes('return ms > now;') || ads.includes('.limit(40)')) {
  throw new Error('Public or owner listings must not hide expired ads or stop at 40 records');
}
if (!ads.includes('expiresMs - Date.now() <= 2 * 86400000') || !renewalApi.includes('Math.max(Date.now(), expiresMs)') || renewalApi.includes('ad_images_missing')) {
  throw new Error('Owners must be able to reactivate expired ads without requiring deleted photos');
}
if (!cleanupApi.includes("reason: 'media_retention_enabled'") || cleanupApi.includes('deleteCloudinaryAsset') || vercelConfig.crons?.some(cron => cron.path === '/api/cleanup-expired')) {
  throw new Error('Automatic deletion of expired-ad media must remain disabled');
}
if (ads.includes("doc(id).update({ views:") || ads.includes('countVisitOnce();')) throw new Error('Client-side view/visit counters must not write directly');
if (!admin.includes('function deleteUserAccount')) throw new Error('Admin user deletion is missing');
if (!admin.includes('sendPasswordResetEmail')) throw new Error('Admin reset must use Firebase client email delivery');
if (!admin.includes('function openAdminFeatureDuration') || !admin.includes('applyAdminFeatureDuration') || !admin.includes('[3, 7, 15, 30]')) throw new Error('Admin featured duration controls are missing');
if (!chat.includes('maxlength="1000"')) throw new Error('Chat message length guard is missing');

const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const storage = readFileSync(join(root, 'storage.rules'), 'utf8');
const fcm = readFileSync(join(root, 'js/fcm.js'), 'utf8');
const notify = readFileSync(join(root, 'api/send-notification.js'), 'utf8');
const privacy = readFileSync(join(root, 'privacy.html'), 'utf8');
const styles = readFileSync(join(root, 'css/style.css'), 'utf8');
if (!rules.includes("allow write: if isAdmin();")) throw new Error('Admin-only settings rule is missing');
if (!rules.includes('request.auth.token.admin == true')) throw new Error('Admin custom claim is missing');
if (!storage.includes('allow read, write: if false')) throw new Error('Firebase Storage must remain closed');
if (!privacy.includes('سياسة الخصوصية')) throw new Error('Privacy page is missing');
if (!fcm.includes('Notification.requestPermission') || !fcm.includes('getToken')) throw new Error('FCM registration is missing');
if (!notify.includes('verifyFirebaseIdToken') || !notify.includes('sendEachForMulticast')) throw new Error('Secure push endpoint is missing');
const adminMessagesApi = readFileSync(join(root, 'api/admin-messages.js'), 'utf8');
if (!adminMessagesApi.includes('customClaims?.admin !== true') || !adminMessagesApi.includes('MAX_RECIPIENTS = 500') || !adminMessagesApi.includes("collection('inbox')") || !adminMessagesApi.includes('deliver-welcome')) throw new Error('Admin messaging API authorization, limits or welcome delivery is missing');
if (!admin.includes("data-tab=\"messages\"") || !admin.includes('renderMessagesTab') || !admin.includes('submitAdminMessage') || !admin.includes('renderAdminMessageSearchResults')) throw new Error('Admin message center or live user search is missing');
if (!auth.includes('deliverConfiguredWelcome(user)') || !auth.includes('deliverConfiguredWelcome(cred.user)') || !auth.includes("collection('inbox')")) throw new Error('Automatic welcome delivery or user inbox is not wired');
if (!rules.includes('match /inbox/{messageId}') || !rules.includes("affectedKeys().hasOnly(['read'])")) throw new Error('Private user inbox access rules are missing');
if (!styles.includes('html[data-theme="dark"] .fg input:focus') || !styles.includes('input:-webkit-autofill:focus') || !styles.includes('-webkit-text-fill-color:#f3f4f6!important')) throw new Error('Dark mode focused/autofilled form contrast is missing');
if (!rules.includes('match /phoneIndex/{phoneId}')) throw new Error('Phone index rules are missing');
if (!rules.includes('get(/databases/$(database)/documents/users/$(request.auth.uid)).data.phoneNormalized == phoneId')) {
  throw new Error('Phone index create must match the claiming user profile (anti-squatting)');
}
if (!rules.includes("hasOnly(['name', 'email', 'phone', 'phoneNormalized', 'blockedUids', 'fcmTokens'])")) throw new Error('User update fields are not restricted');
if (!rules.includes('match /featureNotices/{noticeId}') || !rules.includes("affectedKeys().hasOnly(['shown', 'shownAt'])")) throw new Error('Feature notice access rules are missing or too broad');
if (!rules.includes('match /recoveryRequests/{requestId}')) throw new Error('Recovery request rules are missing');
if (!sw.includes("souq-aldeir-v22-touch-zoom") || !sw.includes("/css/style.css") || !sw.includes("/js/presence.js") || !sw.includes("/js/celebrations.js") || !sw.includes("/js/fcm.js") || !sw.includes("/js/audio.js") || !sw.includes("/js/theme.js") || !sw.includes("/icons/icon-192.png")) throw new Error('Service worker cache version is stale');
if (!html.includes('maximum-scale=5') || !html.includes('user-scalable=yes')) throw new Error('Viewport zoom accessibility settings are incorrect');
if (!styles.includes('touch-action:manipulation') || !styles.includes('-ms-touch-action:manipulation') || !styles.includes('.ad-card')) throw new Error('Interactive touch-action rules are missing');
if (!rules.includes('request.auth.uid in get(/databases/$(database)/documents/chats/$(chatId)).data.participants')) throw new Error('Chat participant rule is missing');
if (rules.includes("affectedKeys().hasOnly(['views'])")) throw new Error('Anonymous view mutation rule must be removed');
if (!rules.includes("hasAny(['userEmail', 'role', 'banned', 'views', 'videoUrl'])")) throw new Error('Ad create fields are not restricted');
if (!rules.includes("request.resource.data.moderationStatus == 'pending'")) throw new Error('Firestore must block direct ad publication');
if (!rules.includes('match /adPrivateContacts/{adId}') || !rules.includes('request.resource.data.hidePhone == true')) throw new Error('Private phone rules are missing');
if (rules.includes('match /ads/{adId} {\n      allow read: if true;')) throw new Error('Public ads read rule must not allow all documents');
if (!rules.includes("resource.data.moderationStatus == 'approved'")) throw new Error('Public ads read rule must require approved status');
if (!admin.includes('featuredDurationDays:days')) throw new Error('Featured duration is not persisted');
const server = readFileSync(join(root, 'server/index.js'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const vercelReset = readFileSync(join(root, 'api/password-reset.js'), 'utf8');
const cloudinarySign = readFileSync(join(root, 'api/cloudinary-sign.js'), 'utf8');
const telegramNotify = readFileSync(join(root, 'api/notify-telegram.js'), 'utf8');
const vercelHealth = readFileSync(join(root, 'api/health.js'), 'utf8');
if (!server.includes('generatePasswordResetLink') || !server.includes('SMTP_APP_PASSWORD')) throw new Error('Local SMTP reset server is incomplete');
if (!vercelReset.includes('generatePasswordResetLink') || !vercelReset.includes('RESEND_API_KEY') || !vercelReset.includes('noreply@souqaldeir.com') || !vercelReset.includes('export default')) throw new Error('Vercel Resend reset function is incomplete');
if (!vercelReset.includes('status(503)') || !vercelReset.includes("auth/user-not-found")) throw new Error('Vercel reset failure handling is incomplete');
if (!vercelHealth.includes('status.ok ? 200 : 503') || !vercelHealth.includes('firebaseAdmin') || !vercelHealth.includes('passwordResetReady') || !vercelHealth.includes('RESEND_API_KEY') || !vercelHealth.includes('TELEGRAM_BOT_TOKEN')) throw new Error('Vercel health function is missing');
if (!cloudinarySign.includes('verifyFirebaseIdToken') || !cloudinarySign.includes('createHash') || !cloudinarySign.includes('CLOUDINARY_API_SECRET')) throw new Error('Signed Cloudinary endpoint is incomplete');
if (!telegramNotify.includes('verifyFirebaseIdToken') || !telegramNotify.includes('TELEGRAM_BOT_TOKEN') || !telegramNotify.includes('TELEGRAM_CHAT_ID') || !telegramNotify.includes('api.telegram.org')) throw new Error('Telegram notification endpoint is incomplete');
if (telegramNotify.includes('TELEGRAM_BOT_TOKEN') && !telegramNotify.includes('authorization')) throw new Error('Telegram endpoint must require authentication');
if (server.includes('process.env.SMTP_APP_PASSWORD') && !server.includes('requireTLS: true')) throw new Error('SMTP TLS is not enforced');
if (pkg.scripts?.start !== 'node server/index.js') throw new Error('Node server start script is missing');
const firebaseConfig = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'));
if (firebaseConfig.firestore?.rules !== 'firestore.rules') throw new Error('Firebase rules are not wired in firebase.json');
if (firebaseConfig.firestore?.indexes !== 'firestore.indexes.json') throw new Error('Firestore user indexes are not wired in firebase.json');
const firestoreIndexes = JSON.parse(readFileSync(join(root, 'firestore.indexes.json'), 'utf8'));
if (!firestoreIndexes.indexes.some(index => index.collectionGroup === 'users' && index.fields.some(field => field.fieldPath === 'role') && index.fields.some(field => field.fieldPath === 'banned'))) throw new Error('User role/status composite index is missing');
if (firebaseConfig.storage?.rules !== 'storage.rules') throw new Error('Storage rules are not wired in firebase.json');

const apiRouteFiles = readdirSync(join(root, 'api'), { withFileTypes: true }).filter(entry => entry.isFile() && entry.name.endsWith('.js'));
if (apiRouteFiles.length > 12) throw new Error(`Vercel Hobby supports at most 12 API functions; found ${apiRouteFiles.length}`);
const webPushDispatcher = readFileSync(join(root, 'api/push-ad-published.js'), 'utf8');
const webPushConfigApi = readFileSync(join(root, 'api/_lib/push-handlers/config.js'), 'utf8');
const webPushSubscriptionApi = readFileSync(join(root, 'api/_lib/push-handlers/subscriptions.js'), 'utf8');
const webPushPublishedApi = readFileSync(join(root, 'api/_lib/push-handlers/published.js'), 'utf8');
const webPushReminderApi = readFileSync(join(root, 'api/_lib/push-handlers/reminders.js'), 'utf8');
const webPushLibrary = readFileSync(join(root, 'api/_lib/web-push.js'), 'utf8');
const webPushWorker = readFileSync(join(root, 'web-push/sw.js'), 'utf8');
const vercelCron = vercelConfig.crons?.find(cron => cron.path === '/api/push-reminders');
if (!vercelCron || vercelCron.schedule !== '0 6 * * *') throw new Error('Web Push expiry reminders must use a once-daily Vercel Cron');
for (const route of ['config', 'subscriptions', 'published', 'reminders']) {
  const hasRewrite = vercelConfig.rewrites?.some(rewrite => rewrite.destination.includes(`pushRoute=${route}`));
  if (!webPushDispatcher.includes(`${route}:`) || (route !== 'published' && !hasRewrite)) {
    throw new Error(`Web Push route ${route} must be dispatched through the single function`);
  }
}
if (!webPushConfigApi.includes('NEXT_PUBLIC_VAPID_PUBLIC_KEY') || !webPushConfigApi.includes('VAPID_PRIVATE_KEY') || webPushConfigApi.includes('json({ publicKey, privateKey') || webPushConfigApi.includes('json({ publicKey, VAPID_PRIVATE_KEY')) throw new Error('Public push config must never expose the VAPID private key');
if (!webPushLibrary.includes("import * as webPush from 'web-push'") || webPushLibrary.includes('createRequire') || !webPushLibrary.includes('VAPID_PRIVATE_KEY')) throw new Error('Web Push library must use a compatible ESM import and server-only VAPID secrets');
if (!webPushLibrary.includes('fcm.googleapis.com') || !webPushLibrary.includes('updates.push.services.mozilla.com') || !webPushLibrary.includes('push.apple.com')) throw new Error('Push endpoint validation must allow only trusted push-service hosts');
if (!webPushSubscriptionApi.includes('verifyFirebaseIdToken') || !webPushSubscriptionApi.includes('pushSubscriptions')) throw new Error('Push subscription API must authenticate users and store subscriptions server-side');
if (!webPushSubscriptionApi.includes('FALLBACK_CATEGORIES') || !webPushSubscriptionApi.includes("doc('categories')") || !auth.includes("String(input.value || '').trim()")) throw new Error('Push preferences must store the actual market category names');
if (!webPushPublishedApi.includes('customClaims?.admin !== true') || !webPushPublishedApi.includes("moderationStatus !== 'approved'") || !webPushPublishedApi.includes('pushEvents')) throw new Error('Category announcement API must verify an admin and an approved ad with idempotency');
if (!webPushReminderApi.includes('CRON_SECRET') || !webPushReminderApi.includes('renewalReminders') || !webPushReminderApi.includes('Timestamp.fromMillis')) throw new Error('Renewal reminder cron must be secret-protected, opt-in, and limited to due expiry windows');
if (!webPushWorker.includes("addEventListener('push'") || !webPushWorker.includes("addEventListener('notificationclick'") || !webPushWorker.includes('openWindow')) throw new Error('Web Push worker must handle push and safe notification clicks');
if (!firestoreRules.includes('match /pushSubscriptions/{subscriptionId}') || !firestoreRules.includes('match /pushEvents/{eventId}')) throw new Error('Web Push private collections must be covered by Firestore rules');
if (!auth.includes('web-push/sw.js') || !auth.includes('Notification.requestPermission') || !auth.includes('16.4') || !auth.includes('الشاشة الرئيسية')) throw new Error('Web Push preferences must explain iOS support and use a distinct consent flow');
if (!admin.includes('/api/push-ad-published') || !admin.includes('adId')) throw new Error('Approval flow must request a category push only after moderation');
if (!renewalApi.includes('webPushRenewalNoticeSentAt') || !renewalApi.includes('webPushExpiredNoticeSentAt')) throw new Error('Renewing an ad must reset both one-time reminder markers');
if (!readFileSync(join(root, '.env.example'), 'utf8').includes('NEXT_PUBLIC_VAPID_PUBLIC_KEY=') || !readFileSync(join(root, '.env.example'), 'utf8').includes('VAPID_PRIVATE_KEY=')) throw new Error('VAPID environment variables must be documented without real secrets');
if (!firestoreIndexes.indexes.some(index => index.collectionGroup === 'ads' && index.fields.some(field => field.fieldPath === 'expiresAt')) || !firestoreIndexes.indexes.some(index => index.collectionGroup === 'pushSubscriptions' && index.fields.some(field => field.fieldPath === 'renewalReminders'))) throw new Error('Firestore indexes for expiry reminders are missing');
if (!privacy.includes('إشعارات الويب الاختيارية') || !privacy.includes('إلغاء الاشتراك')) throw new Error('Privacy policy must describe opt-in web push data and opt-out');
if (!fcm.includes('getToken') || !fcm.includes('enablePushNotifications')) throw new Error('Existing FCM implementation must remain intact alongside Web Push');
const webPushEnableStart = auth.indexOf('async function enableWebPush()');
const webPushPermissionAt = auth.indexOf('Notification.requestPermission()', webPushEnableStart);
const webPushConfigFetchAt = auth.indexOf("fetch('/api/push-config'", webPushEnableStart);
const webPushPermissionLine = auth.lastIndexOf('\n', webPushPermissionAt);
const webPushPrePermission = auth.slice(webPushEnableStart, webPushPermissionLine);
if (webPushPermissionAt < 0 || /\bawait\b|fetch\(/.test(webPushPrePermission) || webPushConfigFetchAt < webPushPermissionAt) throw new Error('Notification permission must be requested directly from the user action before network awaits');

console.log(`Static smoke checks passed (${requiredFiles.length} required files, ${scripts.length} scripts).`);
