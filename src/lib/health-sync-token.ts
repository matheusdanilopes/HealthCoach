import { createHash, randomBytes } from 'crypto';
import { insertInto, sql } from '@/lib/db';

// Personal key for the iPhone Shortcut. Shown once; only the hash is stored.

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createHealthToken(userId: string): Promise<string> {
  const token = `hcs_${randomBytes(24).toString('base64url')}`;
  await insertInto('health_sync_tokens', {
    user_id: userId, token_hash: hash(token), created_at: new Date().toISOString(), last_used_at: null,
  }, { onConflict: 'user_id' });
  return token;
}

export async function userIdForHealthToken(req: Request): Promise<string | null> {
  const token = req.headers.get('authorization')?.match(/^Bearer\s+(hcs_[\w-]{32})$/i)?.[1];
  if (!token) return null;
  const [row] = await sql`
    UPDATE health_sync_tokens SET last_used_at = now() WHERE token_hash = ${hash(token)} RETURNING user_id
  `;
  return (row?.user_id as string | undefined) ?? null;
}
