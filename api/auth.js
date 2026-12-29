import { record } from './_activity.js';
/**
 * web/api/auth.js
 *
 * Vercel Serverless Proxy for Neon Managed Auth (Google OAuth + Email/Password).
 * Keeps auth cookies first-party on the app origin without custom domain costs.
 */

import { ensureUserProfile, getOrigin } from './_auth.js';

const ALLOWED_ACTIONS = new Set([
  'get-session',
  'sign-in/social',
  'sign-up/email',
  'sign-in/email',
  'sign-out',
  'email-otp/send-verification-otp',
  'email-otp/verify-email',
  'forget-password/email-otp',
  'email-otp/reset-password',
  'send-verification-email',
]);

// Only use Neon-confirmed addresses. The eligibility window stays within
// Resend's 24-hour deduplication period, including retries and OAuth callbacks.
async function welcome(user) {
  const { RESEND_API_KEY, WELCOME_FROM } = process.env;
  const age = Date.now() - Date.parse(user.createdAt);
  if (!RESEND_API_KEY || !WELCOME_FROM || user.emailVerified !== true ||
      !user.email || !(age >= 0 && age < 24 * 3600000)) return;
  try {
    const result = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(3500),
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'etf-welcome/' + user.id,
      },
      body: JSON.stringify({
        from: WELCOME_FROM, to: [user.email], subject: 'Welcome to ETF Optima',
        text: 'Thanks for creating your ETF Optima account! You can compare Indian ETFs, explore portfolio risk and save your allocations across devices.\n\nIf you did not create this account, please contact the site owner.',
        html: '<div style="font:16px/1.6 Arial;color:#102744;padding:24px;background:#fff1e5"><h1>Welcome to ETF Optima</h1><p>Thanks for creating your account!</p><p>Compare Indian ETFs, explore portfolio risk and save your allocations across devices.</p><small>If you did not create this account, please contact the site owner.</small></div>',
      }),
    });
    if (!result.ok) console.warn('Welcome delivery failed', result.status);
  } catch {
    console.warn('Welcome delivery unavailable');
  }
}

function rewriteSetCookie(cookieStr) {
  // Bind cookies first-party to the active app origin without Domain or SameSite=None
  return cookieStr
    .replace(/;\s*Domain=[^;]+/gi, '')
    .replace(/;\s*Partitioned/gi, '')
    .replace(/;\s*SameSite=None/gi, '; SameSite=Lax');
}

export default async function handler(req, res) {
  const baseUrl = process.env.NEON_AUTH_BASE_URL;
  if (!baseUrl) {
    return res.status(503).json({
      error: 'Neon Auth is not configured on this deployment yet.',
    });
  }

  const urlObj = new URL(req.url, 'http://localhost');
  const action = String(urlObj.searchParams.get('action') || '').replace(/^\/+/, '');
  if (!ALLOWED_ACTIONS.has(action)) {
    return res.status(400).json({ error: 'Unsupported auth action' });
  }

  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== (action === 'get-session' ? 'GET' : 'POST')) {
    return res.status(405).json({ error: 'Unsupported method' });
  }
  if (req.method === 'POST' && !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(415).json({ error: 'Expected JSON' });
  }
  const upstreamUrl = new URL(`${baseUrl}/${action}`);
  const verifier = urlObj.searchParams.get('neon_auth_session_verifier');
  if (verifier && action === 'get-session') {
    upstreamUrl.searchParams.set('neon_auth_session_verifier', verifier);
  }

  const headers = {
    origin: getOrigin(req),
  };
  if (req.headers.cookie) {
    headers.cookie = req.headers.cookie;
  }

  const fetchOpts = {
    method: req.method,
    headers,
  };

  if (req.method === 'POST') {
    headers['content-type'] = 'application/json';
    let bodyObj = {};
    try {
      bodyObj = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    } catch {
      return res.status(400).json({ error: 'Invalid JSON request body' });
    }
    if (action.startsWith('email-otp/') || action === 'forget-password/email-otp' || action === 'send-verification-email') {
      const { email, otp, password } = bodyObj || {};
      if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(email)) {
        return res.status(400).json({ error: 'Enter a valid email address.' });
      }
      bodyObj = { email };
      if (action === 'email-otp/send-verification-otp') bodyObj.type = 'email-verification';
      if (action === 'email-otp/verify-email' || action === 'email-otp/reset-password') {
        if (typeof otp !== 'string' || !/^\d{4,10}$/.test(otp)) return res.status(400).json({ error: 'Enter the emailed code.' });
        bodyObj.otp = otp;
      }
      if (action === 'email-otp/reset-password') {
        if (typeof password !== 'string' || password.length < 8) return res.status(400).json({ error: 'Use at least 8 characters.' });
        bodyObj.password = password;
      }
    }
    fetchOpts.body = JSON.stringify(bodyObj);
  }

  try {
    let upstreamRes = await fetch(upstreamUrl.toString(), fetchOpts);
    // Newer Better Auth versions renamed the reset request route.
    if (action === 'forget-password/email-otp' && upstreamRes.status === 404) {
      const missing = await upstreamRes.clone().json().catch(() => null);
      if (!missing?.code || missing.code === 'NOT_FOUND') {
        upstreamRes = await fetch(baseUrl + '/email-otp/request-password-reset', fetchOpts);
      }
    }

    const rawCookies = typeof upstreamRes.headers.getSetCookie === 'function'
      ? upstreamRes.headers.getSetCookie()
      : [];

    if (rawCookies.length > 0) {
      res.setHeader(
        'Set-Cookie',
        rawCookies.map((c) => rewriteSetCookie(c))
      );
    }

    const text = await upstreamRes.text();
    let payload = null;
    try {
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = { raw: text };
    }

    if (upstreamRes.ok && payload && payload.user && payload.user.id) {
      if (payload.session || payload.token || action === 'email-otp/verify-email') {
        await ensureUserProfile(payload.user);
        const login = (['sign-in/email','sign-up/email','email-otp/verify-email'].includes(action) && payload.token)
          || (action === 'get-session' && verifier && rawCookies.length > 0 && payload.session);
        await Promise.all([
          welcome(payload.user),
          login ? record('login', payload.user.id, payload.user.id).catch(() => false) : null,
        ]);
      }
    }

    if (['forget-password/email-otp', 'email-otp/send-verification-otp', 'send-verification-email'].includes(action)
        && ['USER_NOT_FOUND', 'EMAIL_ALREADY_VERIFIED', 'USER_ALREADY_VERIFIED'].includes(payload?.code)) {
      return res.status(200).json({ success: true });
    }
    return res.status(upstreamRes.status).json(payload);
  } catch (err) {
    console.error('Neon Auth proxy error:', err);
    return res.status(502).json({ error: 'Authentication service unreachable' });
  }
}
