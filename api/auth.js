
import { randomBytes } from 'node:crypto';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method Not Allowed');
  }

  const clientId = process.env.GITHUB_CLIENT_ID;

  if (!clientId) {
    return res.status(500).send('GitHub Client ID is not configured');
  }

  const state = randomBytes(32).toString('hex');

  res.setHeader(
    'Set-Cookie',
    `cms_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600`
  );

  const url = new URL('https://github.com/login/oauth/authorize');

  url.searchParams.set('client_id', clientId);
  url.searchParams.set(
    'redirect_uri',
    'https://inverted-spectrum-aa.vercel.app/api/callback'
  );
  url.searchParams.set('scope', 'repo');
  url.searchParams.set('state', state);

  return res.redirect(302, url.toString());
}
