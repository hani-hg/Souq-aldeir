import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import { validatePushEndpoint, validatePushKeys, pushSubscriptionShape, subscriptionId } from '../api/_lib/web-push.js';

assert.equal(validatePushEndpoint('https://fcm.googleapis.com/fcm/send/token'), true);
assert.equal(validatePushEndpoint('https://updates.push.services.mozilla.com/wpush/token'), true);
assert.equal(validatePushEndpoint('https://web.push.apple.com/endpoint'), true);
assert.equal(validatePushEndpoint('http://fcm.googleapis.com/fcm/send/token'), false);
assert.equal(validatePushEndpoint('https://evil.example/push'), false);
assert.equal(validatePushEndpoint('https://user:pass@fcm.googleapis.com/push'), false);
const keys = { p256dh: 'a'.repeat(80), auth: 'b'.repeat(24) };
assert.equal(validatePushKeys(keys), true);
assert.equal(pushSubscriptionShape({ endpoint: 'https://fcm.googleapis.com/fcm/send/token', keys }).endpoint, 'https://fcm.googleapis.com/fcm/send/token');
assert.notEqual(subscriptionId('https://fcm.googleapis.com/fcm/send/token'), 'https://fcm.googleapis.com/fcm/send/token');

const envBefore = {
  publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY
};
process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = 'PUBLIC_TEST_KEY';
process.env.VAPID_PRIVATE_KEY = 'PRIVATE_TEST_KEY_DO_NOT_RETURN';
const configHandler = (await import('../api/_lib/push-handlers/config.js')).default;
const response = {
  headers: {}, statusCode: 200, body: null,
  setHeader(name, value) { this.headers[name] = value; },
  status(code) { this.statusCode = code; return this; },
  json(value) { this.body = value; return this; }
};
await configHandler({ method: 'GET' }, response);
assert.equal(response.statusCode, 200);
assert.equal(response.body.publicKey, 'PUBLIC_TEST_KEY');
assert.equal(JSON.stringify(response.body).includes('PRIVATE_TEST_KEY'), false);
assert.match(response.headers['Cache-Control'], /no-store/);
delete process.env.VAPID_PRIVATE_KEY;
const disabledConfig = { ...response, headers: {}, statusCode: 200, body: null };
await configHandler({ method: 'GET' }, disabledConfig);
assert.equal(disabledConfig.statusCode, 503);
process.env.VAPID_PRIVATE_KEY = 'PRIVATE_TEST_KEY_DO_NOT_RETURN';
if (envBefore.publicKey === undefined) delete process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY; else process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY = envBefore.publicKey;
if (envBefore.privateKey === undefined) delete process.env.VAPID_PRIVATE_KEY; else process.env.VAPID_PRIVATE_KEY = envBefore.privateKey;

function apiResponse() {
  return {
    headers: {}, statusCode: 200, body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
}
const subscriptionHandler = (await import('../api/_lib/push-handlers/subscriptions.js')).default;
const publishedHandler = (await import('../api/push-ad-published.js')).default;
const reminderHandler = (await import('../api/_lib/push-handlers/reminders.js')).default;
const unauthorizedSub = apiResponse();
await subscriptionHandler({ method: 'POST', headers: {}, body: {} }, unauthorizedSub);
assert.equal(unauthorizedSub.statusCode, 401);
const unauthorizedPublish = apiResponse();
await publishedHandler({ method: 'POST', headers: {}, body: { adId: 'ad-1' } }, unauthorizedPublish);
assert.equal(unauthorizedPublish.statusCode, 401);
const routedWrongMethod = apiResponse();
await publishedHandler({ method: 'POST', query: { pushRoute: 'config' }, headers: {}, body: {} }, routedWrongMethod);
assert.equal(routedWrongMethod.statusCode, 405);
const unknownRoute = apiResponse();
await publishedHandler({ method: 'GET', query: { pushRoute: 'unknown' }, headers: {} }, unknownRoute);
assert.equal(unknownRoute.statusCode, 404);
const oldCronSecret = process.env.CRON_SECRET;
delete process.env.CRON_SECRET;
const unauthorizedCron = apiResponse();
await reminderHandler({ method: 'GET', headers: {} }, unauthorizedCron);
assert.equal(unauthorizedCron.statusCode, 401);
if (oldCronSecret === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = oldCronSecret;

const listeners = {};
const shown = [];
let navigated = '';
let focused = false;
const client = {
  url: 'https://souqaldeir.com/',
  async navigate(url) { navigated = url; return this; },
  async focus() { focused = true; return this; }
};
const serviceSelf = {
  location: { origin: 'https://souqaldeir.com' },
  registration: { async showNotification(title, options) { shown.push({ title, options }); } },
  clients: {
    async matchAll() { return [client]; },
    async openWindow(url) { navigated = url; return client; }
  },
  addEventListener(type, handler) { listeners[type] = handler; }
};
const workerSource = readFileSync(new URL('../web-push/sw.js', import.meta.url), 'utf8');
runInNewContext(workerSource, { self: serviceSelf, URL, Promise });
let pushPromise;
listeners.push({ data: { json: () => ({ title: 'إعلان جديد', body: 'سيارة مستعملة', url: '/index.html?ad=ad-123' }) }, waitUntil(promise) { pushPromise = promise; } });
await pushPromise;
assert.equal(shown[0].title, 'إعلان جديد');
assert.equal(shown[0].options.body, 'سيارة مستعملة');
assert.equal(shown[0].options.data.url, '/index.html?ad=ad-123');
let clickPromise;
listeners.notificationclick({ notification: { data: shown[0].options.data, close() {} }, waitUntil(promise) { clickPromise = promise; } });
await clickPromise;
assert.equal(navigated, 'https://souqaldeir.com/index.html?ad=ad-123');
assert.equal(focused, true);

let hostileClick;
listeners.notificationclick({ notification: { data: { url: 'https://evil.example/phishing' }, close() {} }, waitUntil(promise) { hostileClick = promise; } });
await hostileClick;
assert.equal(navigated, 'https://souqaldeir.com/');

console.log('Web Push behavioral smoke checks passed (VAPID secrecy, endpoint allowlist, auth guards, worker display/click safety).');
