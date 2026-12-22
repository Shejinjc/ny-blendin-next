import colorways from './wix-colorways.json';

export function mergeColorways(database, products, save) {
  const catalog = new Map(products.map(product => [product.id,product]));
  const aliases = new Map();
  for (const group of colorways) {
    const sources = group.items.map(({id,color}) => ({product:catalog.get(id),color}));
    if (catalog.has(group.id) || sources.some(({product}) => product?.source !== 'wix' || !product.published ||
        Object.keys(product.variants || {}).length)) continue;
    const first = sources[0].product;
    if (sources.some(({product}) => product.price !== first.price || product.regular !== first.regular ||
        product.category !== first.category || product.priceVerified !== first.priceVerified)) continue;
    const rows = sources.flatMap(({product,color}) => product.sizes.map(oldKey => ({
      product,color,oldKey,
      size:oldKey.replace(/\(\d+(?:\.\d+)?\)(?:\s+out of stock)?$/i,'').trim(),
      sku:product.skus?.[oldKey],quantity:product.stock[oldKey]
    })));
    const skus = rows.map(row => row.sku?.toUpperCase());
    if (rows.length > 300 || skus.some(sku => !sku) || new Set(skus).size !== rows.length ||
        new Set(rows.map(row => JSON.stringify([row.size.toLowerCase(),row.color.toLowerCase()]))).size !== rows.length) continue;
    const sizes = [];
    const stock = {};
    const variants = {};
    const variantSkus = {};
    const legacyVariants = {};
    for (const [index,row] of rows.entries()) {
      const key = 'variant-' + (index+1);
      sizes.push(key);
      stock[key] = row.quantity;
      variants[key] = {size:row.size,color:row.color};
      variantSkus[key] = row.sku;
      (legacyVariants[row.product.id] ??= {})[row.oldKey] = key;
    }
    const colorMedia = Object.fromEntries(sources.map(({product,color}) => [color,{
      photo:product.photo,gallery:product.gallery ?? [],details:product.details ?? [],sizeChart:product.sizeChart
    }]));
    save(database,{
      ...first,id:group.id,name:group.name,sizes,stock,variants,skus:variantSkus,variantLabels:{},
      legacyVariants,colorMedia,variantReferencePrices:{},wixHandle:undefined
    });
    for (const {product} of sources) {
      aliases.set(product.id,{id:group.id,keys:legacyVariants[product.id]});
      save(database,{...product,published:false,mergedInto:group.id,stock:Object.fromEntries(product.sizes.map(key => [key,0]))});
      database.prepare('UPDATE reviews SET product=? WHERE product=?').run(group.id,product.id);
    }
  }
  const update = database.prepare('UPDATE reservations SET lines=? WHERE session=?');
  for (const reservation of database.prepare('SELECT session,lines FROM reservations').all()) {
    const lines = JSON.parse(reservation.lines);
    if (!lines.some(line => aliases.has(line.id))) continue;
    update.run(JSON.stringify(lines.map(line => {
      const alias = aliases.get(line.id);
      return alias && Object.hasOwn(alias.keys,line.size) ? {...line,id:alias.id,size:alias.keys[line.size]} : line;
    })),reservation.session);
  }
}
