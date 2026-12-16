import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { BACKEND_ROOT } from './env.js';

// the built React app (frontend "npm run build" writes frontend/dist); on the office PC the API serves it on its own
// port, so Docuflow is one process and one port, like EagleView. On the laptop "npm run dev" (Vite) is still used.
const FRONTEND_DIST = path.resolve(BACKEND_ROOT, '..', 'frontend', 'dist');
const INDEX_HTML = path.join(FRONTEND_DIST, 'index.html');
const ONE_YEAR = '365d';

// index.html is never cached, so a new build shows after a plain refresh; the hashed files under assets/ never change
const noCache = (res) => res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

export function useFrontend(app) {
  if (!fs.existsSync(INDEX_HTML)) return false;
  app.use('/assets', express.static(path.join(FRONTEND_DIST, 'assets'), { immutable: true, maxAge: ONE_YEAR }));
  app.use(express.static(FRONTEND_DIST, { index: false, setHeaders: (res, file) => file.endsWith('.html') && noCache(res) }));
  // any other page address (e.g. /import-operation after a refresh) gets the app, which then shows that page
  // a missing file (an address with an extension, e.g. /logo.png) stays a plain 404
  app.get('/{*splat}', (req, res) => {
    if (path.extname(req.path)) return res.status(404).end();
    noCache(res);
    res.sendFile(INDEX_HTML);
  });
  return true;
}
