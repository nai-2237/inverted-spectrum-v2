
const SITE_ORIGIN = 'https://inverted-spectrum-aa.vercel.app';

function getCookie(req, name) {
  const cookies = (req.headers.cookie || '').split(';');

  for (const cookie of cookies) {
    const [key, ...value] = cookie.trim().split('=');
    if (key === name) return value.join('=');
  }

  return '';
}

function respond(res, status, payload) {
  const message = JSON.stringify(payload).replace(/</g, '\\u003c');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  return res.status(status).send(`<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8">
  <title>GitHub Login</title>
</head>
<body>
  <p id="status">正在完成 GitHub 登入...</p>
  <script>
    const result = ${message};

    if (window.opener) {
      window.opener.postMessage(
        'authorizing:github',
        ${JSON.stringify(SITE_ORIGIN)}
      );

      window.opener.postMessage(
        result.success
          ? 'authorization:github:success:' +
            JSON.stringify({
              token: result.token,
              provider: 'github'
            })
          : 'authorization:github:error:' + result.error,
        ${JSON.stringify(SITE_ORIGIN)}
      );

      document.getElementById('status').textContent =
        result.success ? '登入完成，可以關閉此視窗。' : result.error;

      if (result.success) window.close();
    } else {
      document.getElementById('status').textContent =
        '找不到原本的管理後台視窗，請返回 /admin/ 重新登入。';
    }
  </script>
</body>
</html>`);
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method Not Allowed');
  }

  res.setHeader(
    'Set-Cookie',
    'cms_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=0'
  );

  const code = req.query.code;
  const state = req.query.state;
  const savedState = getCookie(req, 'cms_oauth_state');

  if (req.query.error) {
    return respond(res, 400, {
      success: false,
      error: 'GitHub 授權遭取消或拒絕。'
    });
  }

  if (
    typeof code !== 'string' ||
    typeof state !== 'string' ||
    !savedState ||
    state !== savedState
  ) {
    return respond(res, 400, {
      success: false,
      error: '登入驗證失敗，請重新嘗試。'
    });
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return respond(res, 500, {
      success: false,
      error: '伺服器尚未設定 GitHub OAuth 憑證。'
    });
  }

  try {
    const response = await fetch(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          client_id: clientId,
          client_secret: clientSecret,
          code,
          redirect_uri: `${SITE_ORIGIN}/api/callback`
        })
      }
    );

    if (!response.ok) {
      throw new Error('GitHub token request failed');
    }

    const data = await response.json();

    if (!data.access_token) {
      return respond(res, 400, {
        success: false,
        error: 'GitHub 未核發存取權杖，請重新登入。'
      });
    }

    return respond(res, 200, {
      success: true,
      token: data.access_token
    });
  } catch (error) {
    console.error('GitHub OAuth callback error:', error);

    return respond(res, 500, {
      success: false,
      error: '登入服務發生錯誤，請稍後再試。'
    });
  }
}
