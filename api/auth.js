'use strict';

const crypto = require('crypto');

const LOGIN_MAX_FAILS = 10;
const LOGIN_LOCK_SECONDS = 900; // 15 minutes
const REGISTER_MAX_PER_HOUR = 10;
const REGISTER_WINDOW_SECONDS = 3600; // 1 hour

function getClientIp(req) {
  const xff = req && req.headers && req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff) ? xff[0] : String(xff || '');
  const first = raw.split(',')[0].trim();
  if (first) return first.slice(0, 64);
  const realIp = (req && req.headers && req.headers['x-real-ip']) ||
    (req && req.socket && req.socket.remoteAddress) ||
    'unknown';
  return String(realIp).trim().slice(0, 64) || 'unknown';
}

function parseRequestBody(req) {
  if (!req.body) return null;
  if (typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body);
    } catch (_) {
      return null;
    }
  }
  return null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const [pushLib, authLib] = await Promise.all([
    import('./_lib/push.mjs'),
    import('./_lib/auth.mjs')
  ]);

  const redis = pushLib.getRedisConfig();
  const action = (req.query && req.query.action) ||
    new URL(req.url || '/api/auth', 'http://localhost').searchParams.get('action');

  // GET /api/auth -> check current login session
  if (req.method === 'GET') {
    if (!redis.configured) {
      return res.status(200).json({
        ok: true,
        cloudConfigured: false,
        authenticated: false,
        user: null
      });
    }

    const session = authLib.getAuthenticatedSession(req);
    if (!session) {
      return res.status(200).json({
        ok: true,
        cloudConfigured: true,
        authenticated: false,
        user: null
      });
    }

    try {
      const userKey = authLib.buildUserRedisKey(session.u);
      const rawUser = await pushLib.runRedisCommand(redis, ['GET', userKey]);
      if (!rawUser) {
        res.setHeader('Set-Cookie', authLib.buildClearSessionCookieHeader(req));
        return res.status(200).json({
          ok: true,
          cloudConfigured: true,
          authenticated: false,
          user: null
        });
      }
      const userObj = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
      return res.status(200).json({
        ok: true,
        cloudConfigured: true,
        authenticated: true,
        user: {
          id: userObj.id,
          username: userObj.username,
          displayName: userObj.displayName || userObj.username
        }
      });
    } catch (err) {
      return res.status(500).json({
        ok: false,
        error: err && err.message ? err.message : 'Lỗi kiểm tra phiên đăng nhập.'
      });
    }
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ ok: false, error: 'Method Not Allowed' });
  }

  const body = parseRequestBody(req) || {};
  const postAction = action || body.action;

  // Logout works even without Redis call
  if (postAction === 'logout') {
    res.setHeader('Set-Cookie', authLib.buildClearSessionCookieHeader(req));
    return res.status(200).json({ ok: true });
  }

  if (!redis.configured) {
    return res.status(503).json({
      ok: false,
      error: 'Chưa kết nối cơ sở dữ liệu Upstash Redis trên Vercel nên chưa thể đăng ký/đăng nhập.'
    });
  }

  try {
    // POST /api/auth?action=register
    if (postAction === 'register') {
      const clientIp = getClientIp(req);
      const regKey = `nhipngay:v2:auth_reg:${clientIp}`;
      const regCount = Number(await pushLib.runRedisCommand(redis, ['GET', regKey])) || 0;
      if (regCount >= REGISTER_MAX_PER_HOUR) {
        return res.status(429).json({
          ok: false,
          error: 'Đăng ký quá nhiều lần từ địa chỉ này, thử lại sau 1 giờ.'
        });
      }

      const username = authLib.normalizeUsername(body.username);
      if (!username) {
        return res.status(400).json({
          ok: false,
          error: 'Tên đăng nhập hoặc email phải dài 3–64 ký tự (chỉ gồm chữ, số, ., _, -, @).'
        });
      }

      const password = authLib.validatePassword(body.password);
      if (!password) {
        return res.status(400).json({
          ok: false,
          error: 'Mật khẩu phải dài từ 6 đến 128 ký tự.'
        });
      }

      const nextRegCount = Number(await pushLib.runRedisCommand(redis, ['INCR', regKey])) || 1;
      if (nextRegCount === 1) {
        await pushLib.runRedisCommand(redis, ['EXPIRE', regKey, String(REGISTER_WINDOW_SECONDS)]);
      }
      if (nextRegCount > REGISTER_MAX_PER_HOUR) {
        return res.status(429).json({
          ok: false,
          error: 'Đăng ký quá nhiều lần từ địa chỉ này, thử lại sau 1 giờ.'
        });
      }

      const displayName = authLib.sanitizeDisplayName(body.displayName, username);
      const userKey = authLib.buildUserRedisKey(username);
      const passwordHash = await authLib.hashPassword(password);

      const newUser = {
        id: `u_${crypto.randomBytes(8).toString('hex')}`,
        username,
        displayName,
        passwordHash,
        workspaceKey: authLib.generateAccountWorkspaceKey(),
        createdAt: Date.now()
      };

      // Atomic SET NX so duplicate registrations cannot overwrite an existing account
      const created = await pushLib.runRedisCommand(redis, ['SET', userKey, JSON.stringify(newUser), 'NX']);
      if (!created) {
        return res.status(409).json({
          ok: false,
          error: 'Tên đăng nhập hoặc email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập.'
        });
      }

      const token = authLib.createSessionToken(newUser);
      res.setHeader('Set-Cookie', authLib.buildSetSessionCookieHeader(req, token));

      return res.status(201).json({
        ok: true,
        user: {
          id: newUser.id,
          username: newUser.username,
          displayName: newUser.displayName
        }
      });
    }

    // POST /api/auth?action=login
    if (postAction === 'login') {
      const username = authLib.normalizeUsername(body.username);
      const password = authLib.validatePassword(body.password);
      if (!username || !password) {
        return res.status(400).json({
          ok: false,
          error: 'Vui lòng nhập đầy đủ tên đăng nhập/email và mật khẩu (tối thiểu 6 ký tự).'
        });
      }

      const failKey = `nhipngay:v2:auth_fail:${username}`;
      const currentFails = Number(await pushLib.runRedisCommand(redis, ['GET', failKey])) || 0;
      if (currentFails >= LOGIN_MAX_FAILS) {
        return res.status(429).json({
          ok: false,
          error: 'Sai quá nhiều lần, thử lại sau 15 phút.'
        });
      }

      const recordLoginFailure = async () => {
        const nextFails = Number(await pushLib.runRedisCommand(redis, ['INCR', failKey])) || 1;
        await pushLib.runRedisCommand(redis, ['EXPIRE', failKey, String(LOGIN_LOCK_SECONDS)]);
        if (nextFails >= LOGIN_MAX_FAILS) {
          return res.status(429).json({
            ok: false,
            error: 'Sai quá nhiều lần, thử lại sau 15 phút.'
          });
        }
        return res.status(401).json({
          ok: false,
          error: 'Tên đăng nhập hoặc mật khẩu không đúng.'
        });
      };

      const userKey = authLib.buildUserRedisKey(username);
      const rawUser = await pushLib.runRedisCommand(redis, ['GET', userKey]);
      if (!rawUser) {
        return await recordLoginFailure();
      }

      const userObj = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
      const valid = await authLib.verifyPassword(password, userObj.passwordHash);
      if (!valid) {
        return await recordLoginFailure();
      }

      await pushLib.runRedisCommand(redis, ['DEL', failKey]);

      const token = authLib.createSessionToken(userObj);
      res.setHeader('Set-Cookie', authLib.buildSetSessionCookieHeader(req, token));

      return res.status(200).json({
        ok: true,
        user: {
          id: userObj.id,
          username: userObj.username,
          displayName: userObj.displayName || userObj.username
        }
      });
    }

    // POST /api/auth?action=change-password
    if (postAction === 'change-password') {
      const session = authLib.getAuthenticatedSession(req);
      if (!session) {
        return res.status(401).json({ ok: false, error: 'Bạn cần đăng nhập để đổi mật khẩu.' });
      }

      const currentPassword = authLib.validatePassword(body.currentPassword);
      const newPassword = authLib.validatePassword(body.newPassword);
      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          ok: false,
          error: 'Mật khẩu hiện tại và mật khẩu mới phải từ 6 đến 128 ký tự.'
        });
      }

      const userKey = authLib.buildUserRedisKey(session.u);
      const rawUser = await pushLib.runRedisCommand(redis, ['GET', userKey]);
      if (!rawUser) {
        return res.status(404).json({ ok: false, error: 'Không tìm thấy tài khoản.' });
      }

      const userObj = typeof rawUser === 'string' ? JSON.parse(rawUser) : rawUser;
      const valid = await authLib.verifyPassword(currentPassword, userObj.passwordHash);
      if (!valid) {
        return res.status(401).json({ ok: false, error: 'Mật khẩu hiện tại không đúng.' });
      }

      userObj.passwordHash = await authLib.hashPassword(newPassword);
      userObj.updatedAt = Date.now();
      await pushLib.runRedisCommand(redis, ['SET', userKey, JSON.stringify(userObj)]);

      const token = authLib.createSessionToken(userObj);
      res.setHeader('Set-Cookie', authLib.buildSetSessionCookieHeader(req, token));

      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ ok: false, error: 'Hành động xác thực không hợp lệ.' });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err && err.message ? err.message : 'Lỗi máy chủ khi xử lý tài khoản.'
    });
  }
};
