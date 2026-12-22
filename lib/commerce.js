import { createHmac, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

let database;
export function db() {
  if (database) return database;
  const file = resolve(/*turbopackIgnore: true*/ process.env.ORDERS_DB_PATH || '.data/orders.sqlite');
  mkdirSync(dirname(file), { recursive: true });
  database = new DatabaseSync(file);
  database.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, intent TEXT UNIQUE NOT NULL, email TEXT NOT NULL,
      address TEXT NOT NULL, items TEXT NOT NULL, total INTEGER NOT NULL,
      tax INTEGER NOT NULL, created INTEGER NOT NULL, refunded INTEGER NOT NULL DEFAULT 0,
      shipment TEXT, confirmation_sent INTEGER NOT NULL DEFAULT 0,
      tracking_sent INTEGER NOT NULL DEFAULT 0
    );
  `);
  return database;
}

export function secretMatches(left, right) {
  if (!left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a,b);
}

export function stripeKey() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key?.startsWith('sk_test_')) throw new Error('Stripe test mode is not configured.');
  return key;
}

export async function stripe(path, values, idempotencyKey) {
  const headers = { Authorization: 'Bearer ' + stripeKey(), 'Stripe-Version': '2025-06-30.basil' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch('https://api.stripe.com/v1/' + path, {
    headers, cache: 'no-store', ...(values ? { method:'POST', body:new URLSearchParams(values) } : {})
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error?.message || 'Stripe request failed.'), {status:response.status});
  return data;
}

export function signedStripeEvent(raw, header) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const fields = header.split(',');
  const timestamp = fields.find(field => field.startsWith('t='))?.slice(2);
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(Date.now()/1000 - Number(timestamp)) > 300) return false;
  const expected = createHmac('sha256',secret).update(timestamp + '.' + raw).digest('hex');
  return fields.some(field => field.startsWith('v1=') && secretMatches(field.slice(3),expected));
}

export async function notify(order, kind) {
  const tracking = kind === 'tracking';
  const column = tracking ? 'tracking_sent' : 'confirmation_sent';
  if (order[column]) return true;
  if (process.env.ORDERS_DEMO === '1') return false;
  if (!process.env.RESEND_API_KEY || !process.env.ORDER_FROM_EMAIL) return false;
  const shipment = order.shipment && JSON.parse(order.shipment);
  const itemList = JSON.parse(order.items).map(item => item.quantity + ' × ' + item.description).join('\n');
  const orderUrl = new URL('/orders/?session_id=' + encodeURIComponent(order.id), process.env.STOREFRONT_URL).href;
  const message = tracking
    ? 'Your NY BlendIn test order has shipped.\n' + shipment.carrier + ' · ' + shipment.number + '\n' + shipment.url
    : 'Your NY BlendIn test order is confirmed.\n\n' + itemList + '\n\nTotal: $' + (order.total/100).toFixed(2) + '\nTax: $' + (order.tax/100).toFixed(2);
  const response = await fetch('https://api.resend.com/emails', {
    method:'POST',
    headers:{Authorization:'Bearer ' + process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':kind + '/' + order.id},
    body:JSON.stringify({from:process.env.ORDER_FROM_EMAIL,to:[order.email],subject:tracking?'NY BlendIn test shipment':'NY BlendIn test order confirmation',text:message + '\n\nOrder status: ' + orderUrl})
  });
  if (!response.ok) throw new Error('Order email delivery failed.');
  db().prepare('UPDATE orders SET ' + column + ' = 1 WHERE id = ?').run(order.id);
  return true;
}

export function publicOrder(order) {
  return { id:order.id, items:JSON.parse(order.items), total:order.total, tax:order.tax,
    refunded:order.refunded, shipment:order.shipment ? JSON.parse(order.shipment) : null };
}




