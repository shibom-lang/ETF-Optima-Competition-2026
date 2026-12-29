import { getAuthenticatedSession } from './_auth.js';
import { record, overview } from './_activity.js';

export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Vary','Cookie');
  if (req.method === 'POST') {
    const {page, visit} = req.body || {};
    if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '') ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
        !['home','dashboard','compare'].includes(page) ||
        typeof visit !== 'string' || !/^[a-f0-9]{32}$/.test(visit)) {
      return res.status(400).json({error:'Invalid page event'});
    }
    const session = await getAuthenticatedSession(req);
    const saved = await record(page, visit, session?.user?.id);
    return res.status(saved ? 204 : 503).end();
  }
  if (req.method !== 'GET') return res.status(405).end();
  const session = await getAuthenticatedSession(req);
  const user = session?.user;
  if (!user) return res.status(401).json({error:'Sign in first'});
  const owner = process.env.ETF_ADMIN_EMAIL?.trim().toLowerCase();
  if (!owner || user.emailVerified !== true || user.email?.toLowerCase() !== owner) {
    return res.status(403).json({error:'Administrator access required'});
  }
  const data = await overview();
  if (!data) return res.status(503).json({error:'Statistics unavailable'});
  return res.status(200).json(data);
}
