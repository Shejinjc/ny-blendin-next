import { checkoutPrice, variantLabel } from '../../catalog';
import { randomBytes } from 'node:crypto';
import { adjustStock, readCatalog, releaseReservation, storeDb, transaction } from '../../../lib/store-admin';
import { db, notify, publicOrder, secretMatches, signedStripeEvent, stripe } from '../../../lib/commerce';

export const runtime = 'nodejs';
const json = (data,status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const lookup = id => db().prepare('SELECT * FROM orders WHERE id = ?').get(id);
const authenticated = request => {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') && secretMatches(header.slice(7),process.env.ORDERS_ADMIN_TOKEN);
};

function demoCheckout(body) {
  if (!Array.isArray(body.cart) || !body.cart.length || body.cart.length > 40) return json({error:'Invalid cart.'},400);
  const database = storeDb();
  return transaction(database, () => {
    const products = new Map(readCatalog(database).map(product => [product.id,product]));
    const lines = body.cart.map(line => {
      const product = products.get(line?.id);
      if (!product?.published || !product.sizes.includes(line?.size) ||
          !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) return null;
      const unitPrice = checkoutPrice(product,line.size,true);
      if (unitPrice === null) return null;
      return {id:product.id,size:line.size,quantity:line.quantity,price:Math.round(unitPrice*100),
        description:product.name + ' · ' + variantLabel(product,line.size)};
    });
    if (lines.includes(null)) return json({error:'A selected item, size, or quantity is unavailable.'},400);
    let percent = 0;
    if (body.discount) {
      if (typeof body.discount !== 'string' || body.discount.length > 25) return json({error:'Invalid discount code.'},400);
      const discount = database.prepare('SELECT percent FROM discounts WHERE code=? AND enabled=1').get(body.discount.trim().toUpperCase());
      if (!discount) return json({error:'That discount code is unavailable.'},400);
      percent = discount.percent;
    }
    const subtotal = lines.reduce((sum,line) => sum + line.price * line.quantity,0);
    const discounted = subtotal - Math.round(subtotal * percent / 100);
    const tax = Math.round(discounted * .08);
    const reference = randomBytes(12).toString('hex');
    const id = 'cs_test_demo' + reference;
    const address = {name:'Demo Shopper', address:{line1:'100 Example Avenue',city:'Brooklyn',state:'NY',postal_code:'11201',country:'US'}};
    adjustStock(database,lines,-1);
    database.prepare('INSERT INTO orders (id,intent,email,address,items,total,tax,created) VALUES (?,?,?,?,?,?,?,?)').run(
      id,'pi_demo' + reference,'demo-shopper@example.com',JSON.stringify(address),
      JSON.stringify(lines.map(({description,quantity}) => ({description,quantity}))),discounted+tax,tax,Date.now()
    );
    return json({url:'/orders/?session_id=' + id});
  });
}

async function checkout(body) {
  if (process.env.ORDERS_DEMO === '1') {
    try { return demoCheckout(body); }
    catch (error) {
      if (error.message === 'Some items in your cart are no longer available in that quantity.') return json({error:error.message},409);
      throw error;
    }
  }
  if (!process.env.STRIPE_SECRET_KEY?.startsWith('sk_test_') || !process.env.STOREFRONT_URL || !process.env.STRIPE_WEBHOOK_SECRET) {
    return json({error:'Stripe test checkout needs a test key, webhook secret, and storefront URL.'},503);
  }
  if (!Array.isArray(body.cart) || body.cart.length < 1 || body.cart.length > 40) return json({error:'Invalid cart.'},400);
  const database = storeDb();
  const products = readCatalog(database);
  const lines = [];
  const origin = new URL(process.env.STOREFRONT_URL).origin;
  const taxa = process.env.STRIPE_PRODUCT_TAX_CODE || 'txcd_99999999';
  const values = {
    mode:'payment', 'payment_method_types[0]':'card', expires_at:String(Math.floor(Date.now()/1000)+1860), success_url:origin + '/orders/?session_id={CHECKOUT_SESSION_ID}',
    cancel_url:origin + '/checkout/', 'shipping_address_collection[allowed_countries][0]':'US',
    billing_address_collection:'required','automatic_tax[enabled]':process.env.STRIPE_TEST_SKIP_TAX === '1' ? 'false' : 'true',
    'metadata[store]':'ny-blendin-test',
    'shipping_options[0][shipping_rate_data][display_name]':'Free U.S. shipping',
    'shipping_options[0][shipping_rate_data][type]':'fixed_amount',
    'shipping_options[0][shipping_rate_data][fixed_amount][amount]':'0',
    'shipping_options[0][shipping_rate_data][fixed_amount][currency]':'usd'
  };
  for (const [index,line] of body.cart.entries()) {
    const product = products.find(item => item.id === line?.id && item.published);
    if (!product?.sizes.includes(line?.size) || !Number.isInteger(line?.quantity) || line.quantity < 1 || line.quantity > 99) {
      return json({error:'A selected item, size, or quantity is unavailable.'},400);
    }
    if (product.stock[line.size] < line.quantity) return json({error:'Some items in your cart are no longer available in that quantity.'},409);
    const unitPrice = checkoutPrice(product,line.size,false);
    if (unitPrice === null) return json({error:"A selling price still needs to be confirmed for an item in your cart."},409);
    lines.push({id:product.id,size:line.size,quantity:line.quantity,price:unitPrice});
    const prefix = 'line_items[' + index + ']';
    values[prefix + '[quantity]'] = line.quantity;
    values[prefix + '[price_data][currency]'] = 'usd';
    values[prefix + '[price_data][unit_amount]'] = Math.round(unitPrice * 100);
    values[prefix + '[price_data][tax_behavior]'] = 'exclusive';
    values[prefix + '[price_data][product_data][name]'] = product.name + ' · ' + variantLabel(product,line.size);
    values[prefix + '[price_data][product_data][tax_code]'] = taxa;
  }
  if (body.discount) {
    if (typeof body.discount !== 'string' || body.discount.length > 25) return json({error:'Invalid discount code.'},400);
    const discount = database.prepare('SELECT * FROM discounts WHERE code=? AND enabled=1').get(body.discount.trim().toUpperCase());
    if (!discount) return json({error:'That discount code is unavailable.'},400);
    const couponId = 'nyblendin-' + discount.code + '-' + discount.percent;
    let coupon;
    try {
      coupon = await stripe('coupons/' + couponId);
    } catch (error) {
      if (error.status !== 404) throw error;
      coupon = await stripe('coupons',{id:couponId,duration:'once',percent_off:discount.percent,name:discount.code},couponId);
    }
    values['discounts[0][coupon]'] = coupon.id;
  }
  const session = await stripe('checkout/sessions',values);
  try {
    transaction(database, () => {
      const current = new Map(readCatalog(database).map(product => [product.id,product]));
      if (lines.some(line => !current.has(line.id) || checkoutPrice(current.get(line.id),line.size,false) !== line.price)) throw new Error('Prices changed.');
      adjustStock(database,lines,-1);
      database.prepare('INSERT INTO reservations VALUES (?,?)').run(session.id,JSON.stringify(lines));
    });
  } catch {
    try { await stripe('checkout/sessions/' + encodeURIComponent(session.id) + '/expire',{}); }
    catch (error) { console.error('Could not expire an undisclosed Stripe session.',error); }
    return json({error:'Your cart changed. Refresh the store and try again.'},409);
  }
  return json({url:session.url});
}

async function acceptPayment(session) {
  if (session.metadata?.store !== 'ny-blendin-test' || session.livemode || session.payment_status !== 'paid') return;
  const id = session.id;
  if (!lookup(id)) {
    const items = (await stripe('checkout/sessions/' + encodeURIComponent(id) + '/line_items?limit=100')).data;
    const database = storeDb();
    transaction(database, () => {
      database.prepare(`INSERT OR IGNORE INTO orders (id,intent,email,address,items,total,tax,created) VALUES (?,?,?,?,?,?,?,?)`).run(
      id,session.payment_intent,session.customer_details.email,
      JSON.stringify(session.collected_information?.shipping_details || session.shipping_details || {}),
      JSON.stringify(items.map(({description,quantity}) => ({description,quantity}))),
      session.amount_total,session.total_details?.amount_tax || 0,Date.now()
      );
      database.prepare('DELETE FROM reservations WHERE session=?').run(id);
    });
  }
  await notify(lookup(id),'confirmation');
}

async function updateRefund(charge) {
  db().prepare('UPDATE orders SET refunded = ? WHERE intent = ?').run(charge.amount_refunded,charge.payment_intent);
}

async function webhook(request) {
  const raw = await request.text();
  if (!signedStripeEvent(raw,request.headers.get('stripe-signature'))) return json({error:'Invalid signature.'},400);
  const event = JSON.parse(raw);
  if (event.livemode) return json({error:'Live webhooks are disabled in this build.'},400);
  if (['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type)) await acceptPayment(event.data.object);
  if (event.type === 'checkout.session.expired' && event.data.object.metadata?.store === 'ny-blendin-test') releaseReservation(event.data.object.id);
  if (['charge.refunded','refund.updated'].includes(event.type)) {
    const object = event.data.object;
    const charge = await stripe('charges/' + encodeURIComponent(object.object === 'charge' ? object.id : object.charge));
    await updateRefund(charge);
  }
  return json({received:true});
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    if (url.searchParams.get('action') === 'admin') {
      if (!authenticated(request)) return json({error:'Invalid admin token.'},401);
      return json({orders:db().prepare('SELECT * FROM orders ORDER BY created DESC LIMIT 100').all()});
    }
    const id = url.searchParams.get('session_id');
    if (!/^cs_test_[a-zA-Z0-9]+$/.test(id || '')) return json({error:'Invalid order reference.'},400);
    const order = lookup(id);
    return order ? json({order:publicOrder(order)}) : json({order:null},202);
  } catch (error) {
    console.error(error);
    return json({error:'Order lookup is unavailable.'},500);
  }
}

export async function POST(request) {
  const action = new URL(request.url).searchParams.get('action');
  try {
    if (action === 'webhook') return await webhook(request);
    const body = await request.json().catch(() => null);
    if (!body) return json({error:'Invalid request.'},400);
    if (action === 'checkout') return await checkout(body);
    if (!authenticated(request)) return json({error:'Invalid admin token.'},401);
    const order = lookup(body.id);
    if (!order) return json({error:'Order not found.'},404);

    if (action === 'refund') {
      if (order.refunded >= order.total) return json({error:'Order is already fully refunded.'},409);
      if (process.env.ORDERS_DEMO === '1' && order.id.startsWith('cs_test_demo')) {
        db().prepare('UPDATE orders SET refunded=total WHERE id=?').run(order.id);
        return json({status:'simulated'});
      }
      const refund = await stripe('refunds',{payment_intent:order.intent},'full-refund/' + order.id);
      if (refund.charge) await updateRefund(await stripe('charges/' + encodeURIComponent(refund.charge)));
      return json({status:refund.status});
    }
    if (action === 'ship') {
      const {carrier,number,url} = body;
      if (typeof carrier !== 'string' || !carrier.trim() || carrier.length > 60 ||
          typeof number !== 'string' || !number.trim() || number.length > 100 ||
          typeof url !== 'string' || url.length > 500 || URL.parse(url)?.protocol !== 'https:') {
        return json({error:'Enter a carrier, tracking number, and HTTPS tracking link.'},400);
      }
      if (order.refunded >= order.total) return json({error:'A fully refunded order cannot be shipped.'},409);
      db().prepare('UPDATE orders SET shipment = ? WHERE id = ? AND shipment IS NULL').run(JSON.stringify({carrier,number,url}),order.id);
      return json({emailSent:await notify(lookup(order.id),'tracking')});
    }
    if (action === 'confirm') return json({emailSent:await notify(order,'confirmation')});
    return json({error:'Unknown action.'},400);
  } catch (error) {
    console.error(error);
    return json({error:action === 'checkout' ? 'Stripe checkout could not start. Check the test account and Stripe Tax configuration.' : 'The order action could not be completed.'},502);
  }
}









