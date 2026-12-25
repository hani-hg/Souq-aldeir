function publicKeyFromEnv() {
  const value = String(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
  return value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ? value.slice(1, -1).trim() : value;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  const publicKey = publicKeyFromEnv();
  if (!publicKey || !process.env.VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'push_unavailable' });
  return res.status(200).json({ publicKey });
}
