import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { assert, HttpError } from '../lib/errors.js';

const cookieName = 'nh_session';
const cookieOptions = { httpOnly: true, secure: env.production, sameSite: 'lax', path: '/' };
export function createSession(res, user) {
  const token = jwt.sign(
    { sub: user._id.toString(), sv: user.sessionVersion || 0 },
    env.jwtSecret,
    {
      expiresIn: '7d',
      algorithm: 'HS256',
      issuer: 'nexthire',
      audience: 'nexthire-web',
    },
  );
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: 7 * 86400000 });
}
export function clearSession(res) {
  res.clearCookie(cookieName, cookieOptions);
  res.clearCookie('nh_ops', { ...cookieOptions, path: '/api/operations', sameSite: 'strict' });
}
export async function requireAuth(req, res, next) {
  const token = req.cookies[cookieName];
  assert(token, 401, 'Please sign in to continue.');
  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret, {
      algorithms: ['HS256'],
      issuer: 'nexthire',
      audience: 'nexthire-web',
    });
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again.');
  }
  req.user = await User.findById(payload.sub);
  assert(req.user, 401, 'Your account could not be found. Please sign in again.');
  assert(
    req.user.status !== 'suspended',
    403,
    'Your account is suspended. Please contact support.',
  );
  assert(
    (payload.sv || 0) === (req.user.sessionVersion || 0),
    401,
    'Your session has expired. Please sign in again.',
  );
  res.set('Cache-Control', 'no-store');
  next();
}
export const requireRole = (role) => (req, _res, next) => {
  const roles = Array.isArray(role) ? role : [role];
  assert(
    roles.includes(req.user.role),
    403,
    'This action requires a ' + roles.join(' or ') + ' account.',
  );
  next();
};
export function optionalAuth(req, res, next) {
  return req.cookies[cookieName] ? requireAuth(req, res, next) : next();
}
export function guardOrigin(req, _res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    assert(!origin || env.origins.includes(origin), 403, 'This request origin is not allowed.');
    assert(
      origin || !req.cookies[cookieName],
      403,
      'An Origin header is required for authenticated changes.',
    );
  }
  next();
}
