import { storeDb } from '../../../lib/store-admin';

const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const clean = (value,max) => typeof value === 'string' && value.length <= max ? value.trim() : '';
export const runtime = 'nodejs';

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const kind = body?.kind;
  if (!['contact','newsletter'].includes(kind)) return json({error:'Invalid form submission.'},400);
  if (body.website) return json({saved:true});
  const email = clean(body.email,254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({error:'Enter a valid email address.'},400);

  if (kind === 'newsletter') {
    storeDb().prepare('INSERT OR IGNORE INTO newsletter_signups VALUES (?,?)').run(email.toLowerCase(),Date.now());
    return json({saved:true});
  }

  const first = clean(body.firstName,100);
  const last = clean(body.lastName,100);
  const message = clean(body.message,4000);
  const requestId = clean(body.requestId,36);
  if (!first || !last || !message || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(requestId)) {
    return json({error:'Enter your first name, last name, and a message of up to 4,000 characters.'},400);
  }
  storeDb().prepare(`
    INSERT INTO contact_messages (first_name,last_name,email,message,created,request_id) VALUES (?,?,?,?,?,?)
    ON CONFLICT(request_id) DO NOTHING
  `).run(first,last,email,message,Date.now(),requestId);
  return json({saved:true});
}
