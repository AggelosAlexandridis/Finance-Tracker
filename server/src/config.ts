import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const PORT = Number(process.env.PORT) || 3001;
export const HOST = process.env.HOST || '127.0.0.1';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(serverDir, 'data'));
export const DB_FILE = path.join(DATA_DIR, 'app.db');
export const DATABASE_URL = process.env.DATABASE_URL || `file:${DB_FILE}`;

export const DIST_DIR = path.resolve(process.env.DIST_DIR || path.join(serverDir, '..', 'app', 'dist'));
export const MAX_BODY = 5 * 1024 * 1024;
export const CORS_ORIGINS = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
export const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
