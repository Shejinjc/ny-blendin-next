import { collections, products as samples } from '../app/catalog.js';
import wixInventory from './wix-inventory.json';
import wixGalleries from './wix-galleries.json';
import wixProducts from './wix-products.json';
import { mergeColorways } from './merge-colorways.js';
import { db, secretMatches } from './commerce.js';

let initialized;
export function storeDb() {
  const database = db();
  if (initialized) return database;
  database.exec(`
    CREATE TABLE IF NOT EXISTS catalog (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS discounts (code TEXT PRIMARY KEY, percent INTEGER NOT NULL, enabled INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS reservations (session TEXT PRIMARY KEY, lines TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY, product TEXT NOT NULL, name TEXT NOT NULL,
      rating INTEGER NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending'
    );
    CREATE INDEX IF NOT EXISTS reviews_product_status ON reviews(product,status,created);
    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY, first_name TEXT NOT NULL, last_name TEXT NOT NULL,
      email TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL,
      read_at INTEGER, request_id TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS newsletter_signups (
      email TEXT PRIMARY KEY, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS customer_notes (email TEXT PRIMARY KEY, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS store_setup (id INTEGER PRIMARY KEY);
  `);
  transaction(database, () => {
    if (database.prepare('INSERT OR IGNORE INTO store_setup VALUES (1)').run().changes) {
      for (const sample of samples) {
        saveCatalog(database, {...sample, published:true, stock:Object.fromEntries(sample.sizes.map(size => [size,sample.available ? 10 : 0]))});
      }
    }
    if (database.prepare('INSERT OR IGNORE INTO store_setup VALUES (3)').run().changes) {
      const current = new Map(readCatalog(database).map(product => [product.id,product]));
      for (const [id,product] of current) {
        if (/^sample-\d+$/.test(id)) saveCatalog(database,{...product,published:false,archivedSample:true});
      }
      for (const product of wixInventory) saveCatalog(database,{...current.get(product.id),...product});
    }
    if (database.prepare('INSERT OR IGNORE INTO store_setup VALUES (4)').run().changes) {
      for (const product of readCatalog(database)) {
        const details = wixProducts[product.id];
        if (product.source !== 'wix' || !details) continue;
        const localPhotos = new Map((wixGalleries[product.id] || []).map(url => [url.split('/').at(-1),url]));
        const photos = details.images.map(id => localPhotos.get(id) ||
          'https://static.wixstatic.com/media/' + id + '/v1/fit/w_1000,h_1400,q_88/file.' + id.split('.').at(-1));
        saveCatalog(database,{
          ...product,price:details.price,regular:details.regular,priceVerified:true,
          description:details.description || product.description,
          details:details.details,
          photo:photos[0] || product.photo,
          gallery:photos.length ? photos.slice(1) : product.gallery
        });
      }
    }
    if (database.prepare('INSERT OR IGNORE INTO store_setup VALUES (5)').run().changes) {
      mergeColorways(database,readCatalog(database),saveCatalog);
    }
  });
  initialized = true;
  return database;
}

export function transaction(database, run) {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function saveCatalog(database, product) {
  database.prepare('INSERT INTO catalog VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').run(product.id,JSON.stringify(product));
}

export function readCatalog(database = storeDb()) {
  return database.prepare('SELECT data FROM catalog ORDER BY rowid').all().map(row => JSON.parse(row.data));
}

export function getCatalog() {
  return readCatalog().filter(product => product.published).map(product => ({
    ...product,gallery:product.gallery ?? wixGalleries[product.id] ?? [],available:product.sizes.some(size => product.stock[size] > 0)
  }));
}

export function parseProduct(raw) {
  const {id,name,category,price,regular,sizes,stock,description,photo,published,sizeChart,variants,skus} = raw || {};
  const validPrice = amount => typeof amount === 'number' && Number.isFinite(amount) && amount > 0 && amount <= 10000;
  const safePhoto = typeof photo === 'string' && (photo === '' || /^\/images\/[a-zA-Z0-9_.~-]+$/.test(photo) ||
    (URL.parse(photo)?.protocol === 'https:' && photo.length <= 500));
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || id.length > 100 ||
      typeof name !== 'string' || !name.trim() || name.length > 160 ||
      !collections.some(([label]) => label === category) || (price !== null && !validPrice(price)) ||
      (regular !== null && (!validPrice(regular) || regular < price)) ||
      typeof description !== 'string' || description.length > 4000 || typeof published !== 'boolean' || !safePhoto ||
      !Array.isArray(sizes) || !sizes.length || sizes.length > 300 || new Set(sizes).size !== sizes.length ||
      sizes.some(size => typeof size !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9 .+/_()&-]{0,79}$/.test(size) ||
        !Number.isInteger(stock?.[size]) || stock[size] < 0 || stock[size] > 100000)) return null;
  const normalizedVariants = {};
  const normalizedSkus = {};
  const combinations = new Set();
  const seenSkus = new Set();
  for (const key of sizes) {
    const option = Object.hasOwn(variants || {},key) ? variants[key] : null;
    const sku = Object.hasOwn(skus || {},key) ? skus[key] : '';
    if (typeof sku !== 'string' || sku.length > 100) return null;
    if (option && (typeof option.size !== 'string' || !option.size.trim() || option.size.length > 40 ||
        typeof option.color !== 'string' || !option.color.trim() || option.color.length > 40 || !sku.trim())) return null;
    const identity = JSON.stringify([option?.size.trim() ?? key,option?.color.trim() ?? '']).toLowerCase();
    if (combinations.has(identity)) return null;
    combinations.add(identity);
    if (sku.trim()) {
      const normalized = sku.trim().toUpperCase();
      if (seenSkus.has(normalized) && (option || sizes.some(other => Object.hasOwn(variants || {},other) &&
          typeof skus?.[other] === 'string' && skus[other].trim().toUpperCase() === normalized))) return null;
      seenSkus.add(normalized);
      Object.defineProperty(normalizedSkus,key,{value:sku.trim(),enumerable:true});
    }
    if (option) Object.defineProperty(normalizedVariants,key,{value:{size:option.size.trim(),color:option.color.trim()},enumerable:true});
  }
  const chart = parseSizeChart(sizeChart);
  if (sizeChart && !chart) return null;
  return {variants:normalizedVariants,skus:normalizedSkus,sizeChart:chart,id,name:name.trim(),category,price:price === null ? null : Math.round(price*100)/100,regular,sizes,
    stock:Object.fromEntries(sizes.map(size => [size,stock[size]])), description:description.trim(),photo:photo || null,published};
}

function parseSizeChart(chart) {
  if (!chart || !['in','cm'].includes(chart.unit) || !Array.isArray(chart.rows) ||
      !chart.rows.length || chart.rows.length > 30 || new Set(chart.rows.map(row => row?.size)).size !== chart.rows.length) return null;
  const fields = ['bust','waist','hips','length'];
  if (chart.rows.some(row => typeof row?.size !== 'string' || !row.size.trim() || row.size.length > 40 ||
      !fields.some(field => row[field] != null) ||
      fields.some(field => row[field] != null && (!Number.isFinite(row[field]) || row[field] <= 0 || row[field] > 500)))) return null;
  return {unit:chart.unit,rows:chart.rows.map(row => ({size:row.size,...Object.fromEntries(fields.filter(field => row[field] != null).map(field => [field,row[field]]))}))};
}

export function adminAllowed(request) {
  const header = request.headers.get('authorization') || '';
  return header.startsWith('Bearer ') && secretMatches(header.slice(7),process.env.ORDERS_ADMIN_TOKEN);
}

export function adjustStock(database, lines, direction) {
  const catalog = new Map(readCatalog(database).map(product => [product.id,product]));
  for (const {id,size,quantity} of lines) {
    const product = catalog.get(id);
    if (direction < 0 && (!product?.published || !Object.hasOwn(product.stock,size) || product.stock[size] < quantity)) {
      throw new Error('Some items in your cart are no longer available in that quantity.');
    }
    if (product && Object.hasOwn(product.stock,size)) {
      product.stock[size] += direction * quantity;
      saveCatalog(database,product);
    }
  }
}

export function releaseReservation(session) {
  const database = storeDb();
  transaction(database, () => {
    const reservation = database.prepare('SELECT lines FROM reservations WHERE session=?').get(session);
    if (!reservation) return;
    adjustStock(database,JSON.parse(reservation.lines),1);
    database.prepare('DELETE FROM reservations WHERE session=?').run(session);
  });
}











