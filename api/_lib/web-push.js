import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { firebaseFirestore } from './firebase-admin.js';

const require = createRequire(import.meta.url);
const webPush = require('web-push');
const MAX_PAYLOAD_BYTES = 4096;
const ALLOWED_HOSTS = new Set(['fcm.googleapis.com', 'updates.push.services.mozilla.com']);

function envValue(name) {
  const value = String(process.env[name] || '').trim();
  return value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ? value.slice(1, -1).trim() : value;
}

export function validatePushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === 'https:' && !url.username && !url.password && !url.port
      && (ALLOWED_HOSTS.has(host) || (host.endsWith('.push.apple.com') && host.length > '.push.apple.com'.length));
  } catch { return false; }
}

export function validatePushKeys(keys) {
  return Boolean(keys && typeof keys === 'object' && !Array.isArray(keys)
    && typeof keys.p256dh === 'string' && keys.p256dh.length >= 20 && keys.p256dh.length <= 200
    && typeof keys.auth === 'string' && keys.auth.length >= 8 && keys.auth.length <= 100);
}

export function subscriptionId(endpoint) {
  return crypto.createHash('sha256').update(endpoint).digest('hex');
}

export function configureWebPush() {
  const publicKey = getWebPushPublicKey();
  const privateKey = envValue('VAPID_PRIVATE_KEY');
  const subject = envValue('VAPID_SUBJECT') || 'mailto:admin@souqaldeir.com';
  if (!publicKey || !privateKey) throw new Error('web_push_vapid_not_configured');
  webPush.setVapidDetails(subject, publicKey, privateKey);
  return publicKey;
}

export function getWebPushPublicKey() {
  return envValue('NEXT_PUBLIC_VAPID_PUBLIC_KEY');
}

export async function sendWebPush(subscription, payload) {
  const encoded = JSON.stringify(payload);
  if (Buffer.byteLength(encoded, 'utf8') > MAX_PAYLOAD_BYTES) throw new Error('web_push_payload_too_large');
  configureWebPush();
  try {
    await webPush.sendNotification(subscription, encoded, { TTL: 60 * 60 * 24 });
    return { sent: true, removed: false };
  } catch (error) {
    if (error?.statusCode === 404 || error?.statusCode === 410) {
      if (subscription?.endpoint && validatePushEndpoint(subscription.endpoint)) {
        await firebaseFirestore().collection('pushSubscriptions').doc(subscriptionId(subscription.endpoint)).delete().catch(() => {});
      }
      return { sent: false, removed: true };
    }
    throw error;
  }
}

export function pushSubscriptionShape(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const endpoint = input.endpoint;
  const keys = input.keys;
  if (!validatePushEndpoint(endpoint) || !validatePushKeys(keys)) return null;
  return {
    endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth }
  };
}

export { MAX_PAYLOAD_BYTES };
