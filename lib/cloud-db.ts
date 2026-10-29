import { env } from 'cloudflare:workers';

export function getCloudDb(): D1Database {
  const db = (env as unknown as { DB?: D1Database }).DB;
  if (!db) throw new Error('Cloud transaction storage is unavailable.');
  return db;
}
