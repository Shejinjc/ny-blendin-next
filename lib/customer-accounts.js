import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './commerce.js';

const derive = promisify(scrypt);
const digest = value => createHash('sha256').update(value).digest('hex');
const resetLifetime = 30 * 60 * 1000;
const fallbackSalt = randomBytes(16).toString('hex');

function accountDb() {
  const database = db();
  database.exec(`
    CREATE TABLE IF NOT EXISTS customer_accounts (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
      salt TEXT NOT NULL, password_hash TEXT NOT NULL, password_version INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS customer_social_accounts (
      id TEXT PRIMARY KEY, provider TEXT NOT NULL, provider_account_id TEXT NOT NULL,
      email TEXT, name TEXT, UNIQUE(provider,provider_account_id)
    );
    CREATE TABLE IF NOT EXISTS password_resets (
      digest TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS auth_limits (
      bucket TEXT PRIMARY KEY, attempts INTEGER NOT NULL, expires_at INTEGER NOT NULL
    );
  `);
  return database;
}

export function normalizedEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validPassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 128;
}

function allow(bucket,max,windowMs) {
  const database = accountDb();
  const now=Date.now();
  database.prepare('DELETE FROM auth_limits WHERE expires_at<=?').run(now);
  const row=database.prepare(`
    INSERT INTO auth_limits VALUES (?,1,?) ON CONFLICT(bucket)
    DO UPDATE SET attempts=attempts+1 RETURNING attempts
  `).get(bucket,now+windowMs);
  return row.attempts <= max;
}

export async function createAccount(email,name,password) {
  const salt = randomBytes(16).toString('hex');
  const hash = (await derive(password,salt,64)).toString('hex');
  return accountDb().prepare('INSERT OR IGNORE INTO customer_accounts (id,email,name,salt,password_hash) VALUES (?,?,?,?,?)')
    .run(randomUUID(),email,name,salt,hash).changes === 1;
}

export function registerAllowed() {
  return allow('register',30,60*60*1000);
}

export async function authorizeAccount(credentials) {
  const email=normalizedEmail(credentials?.email);
  if (!email || !validPassword(credentials?.password) || !allow('login:'+digest(email),10,15*60*1000)) return null;
  const database=accountDb();
  const row=database.prepare('SELECT * FROM customer_accounts WHERE email=?').get(email);
  const checked=await derive(credentials.password,row?.salt ?? fallbackSalt,64);
  if (!row || !timingSafeEqual(checked,Buffer.from(row.password_hash,'hex'))) return null;
  database.prepare('DELETE FROM auth_limits WHERE bucket=?').run('login:'+digest(email));
  return {id:row.id,email:row.email,name:row.name,passwordVersion:row.password_version};
}

export function passwordVersion(id) {
  return accountDb().prepare('SELECT password_version FROM customer_accounts WHERE id=?').get(id)?.password_version;
}

export async function requestPasswordReset(email) {
  const sender=process.env.ACCOUNT_FROM_EMAIL || process.env.ORDER_FROM_EMAIL;
  const origin=URL.parse(process.env.AUTH_URL || process.env.STOREFRONT_URL || '');
  if (!process.env.RESEND_API_KEY || !sender || !origin || process.env.ORDERS_DEMO === '1') return false;
  if (!allow('reset-global',60,60*60*1000) || !allow('reset:'+digest(email),3,60*60*1000)) return true;
  const database=accountDb();
  const user=database.prepare('SELECT id FROM customer_accounts WHERE email=?').get(email);
  if (!user) return true;
  const token=randomBytes(32).toString('hex');
  const key=digest(token);
  const now=Date.now();
  const created=database.prepare(`
    INSERT INTO password_resets VALUES (?,?,?,?) ON CONFLICT(user_id)
    DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at,created_at=excluded.created_at
    WHERE password_resets.created_at <= ?
  `).run(key,user.id,now+resetLifetime,now,now-60000).changes;
  if (!created) return true;
  const link=new URL('/account/',origin);
  link.searchParams.set('view','reset');
  link.searchParams.set('token',token);
  try {
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({from:sender,to:[email],subject:'Reset your NY BlendIn password',
        text:'Use this link within 30 minutes to reset your NY BlendIn password:\n\n'+link.href})
    });
    if (!response.ok) throw new Error('Reset delivery unavailable.');
  } catch {
    database.prepare('DELETE FROM password_resets WHERE digest=?').run(key);
    console.error('Customer password reset email delivery failed.');
  }
  return true;
}

export async function resetPassword(token,password) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) return false;
  const database=accountDb();
  const key=digest(token);
  const found=database.prepare('SELECT user_id FROM password_resets WHERE digest=? AND expires_at>?').get(key,Date.now());
  if (!found) return false;
  const salt=randomBytes(16).toString('hex');
  const hash=(await derive(password,salt,64)).toString('hex');
  database.exec('BEGIN IMMEDIATE');
  try {
    const used=database.prepare('DELETE FROM password_resets WHERE digest=? AND expires_at>? RETURNING user_id').get(key,Date.now());
    if (used) database.prepare('UPDATE customer_accounts SET salt=?,password_hash=?,password_version=password_version+1 WHERE id=?')
      .run(salt,hash,used.user_id);
    database.exec('COMMIT');
    return !!used;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}


export function saveSocialAccount(account,user) {
  return accountDb().prepare(`
    INSERT INTO customer_social_accounts VALUES (?,?,?,?,?)
    ON CONFLICT(provider,provider_account_id) DO UPDATE SET email=excluded.email,name=excluded.name
    RETURNING id
  `).get(randomUUID(),account.provider,account.providerAccountId,normalizedEmail(user.email),user.name || null).id;
}
