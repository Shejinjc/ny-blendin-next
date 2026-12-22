import { adminAllowed, parseProduct, readCatalog, saveCatalog, storeDb, transaction } from '../../../lib/store-admin';

const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export const runtime = 'nodejs';

export function GET(request) {
  if (!adminAllowed(request)) return json({error:'Invalid admin token.'},401);
  const database = storeDb();
  return json({
    products:readCatalog(database).filter(product => !product.archivedSample && !product.mergedInto),
    contactMessages:database.prepare('SELECT id,first_name,last_name,email,message,created,read_at FROM contact_messages ORDER BY (read_at IS NULL) DESC, created DESC, id DESC').all(),
    newsletterSignups:database.prepare('SELECT email,created FROM newsletter_signups ORDER BY created DESC, email').all(),
    reviews:database.prepare("SELECT * FROM reviews ORDER BY (status='pending') DESC, created DESC LIMIT 200").all(),
    discounts:database.prepare('SELECT * FROM discounts ORDER BY code').all(),
    customers:database.prepare(`
      SELECT lower(o.email) AS email, COUNT(*) AS orders, SUM(o.total-o.refunded) AS spent,
        MAX(o.created) AS lastOrder, coalesce(c.note,'') AS note
      FROM orders o LEFT JOIN customer_notes c ON c.email=lower(o.email)
      GROUP BY lower(o.email) ORDER BY lastOrder DESC
    `).all()
  });
}

export async function POST(request) {
  if (!adminAllowed(request)) return json({error:'Invalid admin token.'},401);
  const body = await request.json().catch(() => null);
  const database = storeDb();
  const invalid = (error) => json({error},400);
  if (body?.action === 'product') {
    const product = parseProduct(body.product);
    if (!product) return invalid('Check product fields and variant stock. Color variants need a unique size/color combination and a unique SKU.');
    return transaction(database, () => {
      const current = readCatalog(database).find(item => item.id === product.id);
      if (product.price === null && (!current || body.product.priceVerified)) return invalid('Enter a selling price.');
      if (body.creating && current) return json({error:'That product slug already exists.'},409);
      if (current && (current.sizes.some(size => !product.sizes.includes(size)) ||
          current.sizes.some(size => product.stock[size] !== current.stock[size]))) {
        return json({error:'Use Inventory to change counts. Existing sizes cannot be removed.'},409);
      }
      saveCatalog(database,{...current,...product,priceVerified:body.product.priceVerified === true});
      return json({saved:true});
    });
  }
  if (body?.action === 'inventory') {
    const {id,size,delta} = body;
    if (typeof id !== 'string' || typeof size !== 'string' || !Number.isInteger(delta) || !delta || Math.abs(delta)>100000) {
      return invalid('Enter a whole number to add or subtract.');
    }
    return transaction(database, () => {
      const product = readCatalog(database).find(item => item.id === id);
      if (!product || !Object.hasOwn(product.stock,size)) return json({error:'Variant unavailable.'},404);
      const count = product.stock[size] + delta;
      if (count < 0 || count > 100000) return invalid('The resulting available count must be between 0 and 100,000.');
      product.stock[size] = count;
      saveCatalog(database,product);
      return json({saved:true});
    });
  }
  if (body?.action === 'discount') {
    const {code,percent,enabled} = body;
    if (typeof code !== 'string' || !/^[A-Z0-9-]{2,25}$/.test(code) ||
      !Number.isInteger(percent) || percent < 1 || percent > 99 || typeof enabled !== 'boolean') {
      return invalid('Enter a 2–25 character code and a whole percentage from 1 through 99.');
    }
    database.prepare('INSERT INTO discounts VALUES (?,?,?) ON CONFLICT(code) DO UPDATE SET percent=excluded.percent, enabled=excluded.enabled').run(code,percent,Number(enabled));
    return json({saved:true});
  }
  if (body?.action === 'contact-read') {
    if (!Number.isSafeInteger(body.id) || typeof body.read !== 'boolean') return invalid('Invalid message action.');
    const result = database.prepare('UPDATE contact_messages SET read_at=? WHERE id=?').run(body.read ? Date.now() : null,body.id);
    return result.changes ? json({saved:true}) : json({error:'Message not found.'},404);
  }
  if (body?.action === 'review') {
    const {id,status} = body;
    if (!Number.isSafeInteger(id) || !['approved','hidden'].includes(status)) return invalid('Invalid review action.');
    const changed = database.prepare('UPDATE reviews SET status=? WHERE id=?').run(status,id).changes;
    return changed ? json({saved:true}) : json({error:'Review not found.'},404);
  }
  if (body?.action === 'customer') {
    if (typeof body.email !== 'string' || typeof body.note !== 'string' || body.note.length > 2000 ||
      !database.prepare('SELECT 1 FROM orders WHERE lower(email)=? LIMIT 1').get(body.email)) return invalid('Invalid customer or note.');
    database.prepare('INSERT INTO customer_notes VALUES (?,?) ON CONFLICT(email) DO UPDATE SET note=excluded.note').run(body.email,body.note.trim());
    return json({saved:true});
  }
  return invalid('Unknown action.');
}







