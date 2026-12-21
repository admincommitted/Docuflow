import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../core/http/index.js';

const bearerToken = (req) => {
  const header = req.header('Authorization') || '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

/** claims.app 'mobile' (the phone app) gets the long session, everything else the web one. */
export const signToken = (claims) =>
  jwt.sign(claims, env.jwtSecret, { expiresIn: claims.app === 'mobile' ? env.jwtMobileExpiresIn : env.jwtExpiresIn });

/** Every protected /api call: a valid token; its claims go to req.user. */
export function authenticate(req, res, next) {
  if (req.method === 'OPTIONS') return next();
  const token = bearerToken(req);
  if (!token) return next(new UnauthorizedError());
  try {
    req.user = jwt.verify(token, env.jwtSecret);
    return next();
  } catch {
    return next(new UnauthorizedError('Session expired. Please log in again.'));
  }
}

/** Only users allowed to open one of the given pages (PAGES in modules/auth/permissions.js; the list is in the token). */
export const requirePage =
  (...pages) =>
  (req, res, next) => {
    if (Array.isArray(req.user?.pages) && pages.some((page) => req.user.pages.includes(page))) return next();
    return next(new ForbiddenError('You do not have access to this page'));
  };
