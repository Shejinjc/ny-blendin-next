const wix = '/images/';
export const image = (file) => wix + file;
export const hero = image('1facd0_6e138df5a2b2415e9eeeb837562ccf39~mv2.jpg');
export const collections = [
  ['Suits','1facd0_763b2c88b9fc402fae4e1430845f342a~mv2.jpg'],
  ['Sarees','1facd0_9aad980dee43411c8ef40c7556934f9a~mv2.jpg'],
  ['Tops & Tunics','1facd0_a7b6db5b12334f2e944aaa7f0c42e898~mv2.png'],
  ['Kurtis','1facd0_d47540c3b3c84496ba4140f0b5bade67~mv2.jpg'],
  ['Leggings',null], ['Kids Wear',null],
  ['Handbags','11062b_e02aa1b4a9b2407b9c7e40cc05c46e3e~mv2.jpg'],
  ['Jewelry',null]
];
export const products = [
  ['Aster Embroidered Suit','Suits',64.99,79.99,['S','M','L','XL'],true],
  ['Marigold Silk Saree','Sarees',69.99,89.99,['One size'],true],
  ['Noir Embroidered Tunic','Tops & Tunics',34.99,49.99,['S','M','L'],true],
  ['Poppy Printed Kurti','Kurtis',24.99,34.99,['S','M','L','XL'],true],
  ['Everyday Cotton Leggings','Leggings',14.99,null,['S','M','L','XL'],true],
  ['Meadow Festive Set','Kids Wear',49.99,null,['4','6','8','10'],true],
  ['City Crossbody Bag','Handbags',39.99,49.99,['One size'],true],
  ['Petal Stud Earrings','Jewelry',19.99,null,['One size'],false]
].map(([name,category,price,regular,sizes,available], index) => {
  const photo = collections.find(([label]) => label === category)[1];
  return { id: 'sample-' + (index + 1), name,category,price,regular,sizes,available, photo: photo ? image(photo) : null };
});
export const money = (value) => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value);


export function listingPrice(product, size) {
  return product.price ?? (size ? product.variantReferencePrices?.[size] : product.referencePrice) ?? null;
}

export function checkoutPrice(product, size, demo) {
  return product.source !== 'wix' || product.priceVerified ? product.price : demo ? listingPrice(product,size) : null;
}

const sizeCollator = new Intl.Collator('en-US', {numeric: true, sensitivity: 'base'});
function sizeRank(label) {
  const numeric = label.match(/^(?:size\s+)?(\d+(?:\.\d+)?)(?=\s|$)/i);
  if (numeric) return Number(numeric[1]);
  const apparel = label.match(/^(\d+XL|X+L|X+S|S|M|L)(?=\s|\(|$)/i)?.[1].toUpperCase();
  if (!apparel) return Infinity;
  if (apparel === 'S') return -1;
  if (apparel === 'M') return 0;
  if (apparel === 'L') return 1;
  if (apparel.endsWith('S')) return -apparel.length;
  return /^\d/.test(apparel) ? Number.parseInt(apparel,10) + 1 : apparel.length;
}

export function compareSizes(a,b) {
  return sizeRank(a) - sizeRank(b) || sizeCollator.compare(a,b);
}

export function variantSize(product,key) {
  return product.variants?.[key]?.size ?? key;
}

export function variantColor(product,key) {
  return product.variants?.[key]?.color ?? '';
}

export function variantLabel(product,key) {
  const size = product.variantLabels?.[key] || variantSize(product,key);
  const color = variantColor(product,key);
  return color ? size + ' / ' + color : size;
}
