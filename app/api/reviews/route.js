import { storeDb } from '../../../lib/store-admin';

const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export const runtime = 'nodejs';

function productFor(database,id) {
  if (typeof id !== 'string' || id.length > 100) return null;
  const row = database.prepare('SELECT data FROM catalog WHERE id=?').get(id);
  const product = row && JSON.parse(row.data);
  return product?.published ? product : null;
}

export function GET(request) {
  const database = storeDb();
  const product = productFor(database,new URL(request.url).searchParams.get('product'));
  if (!product) return json({error:'Product unavailable.'},404);
  const totals = database.prepare("SELECT COUNT(*) AS count, AVG(rating) AS average FROM reviews WHERE product=? AND status='approved'").get(product.id);
  const reviews = database.prepare("SELECT id,name,rating,message,created FROM reviews WHERE product=? AND status='approved' ORDER BY created DESC LIMIT 50").all(product.id);
  return json({...totals,reviews});
}

export async function POST(request) {
  const body = await request.json().catch(() => null);
  const {id,name,rating,message} = body || {};
  if (typeof name !== 'string' || !name.trim() || name.length > 60 || !Number.isInteger(rating) ||
      rating < 1 || rating > 5 || typeof message !== 'string' || !message.trim() || message.length > 1500) {
    return json({error:'Enter a display name, a rating from 1 to 5, and a review.'},400);
  }
  const database = storeDb();
  if (!productFor(database,id)) return json({error:'Product unavailable.'},404);
  const result = database.prepare(`
    INSERT INTO reviews (product,name,rating,message,created)
    SELECT ?,?,?,?,? WHERE NOT EXISTS (
      SELECT 1 FROM reviews WHERE product=? AND name=? AND rating=? AND message=? AND status='pending'
    )
  `).run(id,name.trim(),rating,message.trim(),Date.now(),id,name.trim(),rating,message.trim());
  return json({submitted:true},result.changes ? 201 : 200);
}
