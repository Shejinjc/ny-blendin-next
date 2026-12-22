'use client';

import { Button } from '@/components/ui/button';
import { Input, NativeSelect, Textarea } from '@/components/ui/fields';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Reviews, SizeChart } from './product-extras';
import { useEffect, useRef, useState } from 'react';
import { checkoutPrice, collections, compareSizes, hero, image, listingPrice, money, variantColor, variantLabel, variantSize } from './catalog';

const sections = {
  'readymade-indian-suits-salwar-kameez':'Suits', sarees:'Sarees', 'tops-tunics':'Tops & Tunics',
  kurtis:'Kurtis', leggings:'Leggings', 'kids-wear':'Kids Wear', accessories:'Accessories',
  handbags:'Handbags', jewelry:'Jewelry'
};
const collectionUrl = name => '/' + Object.keys(sections).find(key => sections[key] === name) + '/';
const productUrl = product => '/product-page/' + product.id + '/';
const email = 'nyblendin@gmail.com';
const returnForm = 'https://forms.gle/imYbJSx1ndZkNXWE9';

function Photo({ src, alt, eager = false }) {
  if (!src) return <div className="placeholder" aria-hidden="true">NY<span>BlendIn</span></div>;
  return <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} />;
}

function Price({ product, size }) {
  const amount = listingPrice(product,size);
  if (amount === null) return <span className="price">Price pending</span>;
  return <span className="price">{product.regular && <del>{money(product.regular)}</del>} {money(amount)}
    {product.source === 'wix' && !product.priceVerified && ' · inventory reference'}
  </span>;
}

function ProductGallery({ product }) {
  const photos = [...new Set([product.photo,...(product.gallery || [])].filter(Boolean))];
  const [selected,setSelected] = useState(0);
  const index = selected < photos.length ? selected : 0;
  return <div className="product-gallery">
    <div className="product-photo"><Photo src={photos[index]} alt={photos.length > 1 ? product.name + ' · photo ' + (index+1) : product.name} eager /></div>
    {photos.length > 1 && <div className="gallery-thumbnails" role="group" aria-label="Product photos">
      {photos.map((photo,position) => <button type="button" key={photo} aria-pressed={position === index}
        aria-label={'View photo ' + (position+1) + ' of ' + photos.length} onClick={() => setSelected(position)}>
        <Photo src={photo} alt="" />
      </button>)}
    </div>}
  </div>;
}

function Product({ product, add, demo }) {
  const sizes = [...new Set(product.sizes.map(key => variantSize(product,key)))].sort(compareSizes);
  const [selectedSize, setSize] = useState(sizes.length === 1 ? sizes[0] : '');
  const [selectedColor, setColor] = useState('');
  const matching = product.sizes.filter(key => variantSize(product,key) === selectedSize);
  const needsColor = matching.some(key => variantColor(product,key));
  const size = needsColor ? matching.find(key => key === selectedColor) : matching[0];
  const [quantity, setQuantity] = useState(1);
  const available = size ? product.stock?.[size] ?? 0 : 0;
  const canBuy = product.sizes.some(option => product.stock[option] > 0 && checkoutPrice(product,option,demo) !== null);
  const unitPrice = size ? checkoutPrice(product,size,demo) : null;
  const [added, setAdded] = useState(false);
  const color = size ? variantColor(product,size) : '';
  const media = color && Object.hasOwn(product.colorMedia || {},color) ? product.colorMedia[color] : null;
  return <div className="product-detail">
    <ProductGallery key={color} product={media ? {...product,...media} : product} />
    <div><p className="eyebrow">{product.category}</p><h1>{product.name}</h1><Price product={product} size={size} />
      {product.description && <p style={{whiteSpace:"pre-line"}}>{product.description}</p>}
      {canBuy ? <form onSubmit={event => { event.preventDefault(); if (!available || unitPrice === null || Number(quantity) > available) return; add(product.id, size, Number(quantity)); setAdded(true); }}>
        <label>Size<NativeSelect required value={selectedSize} onChange={event => {
          setSize(event.target.value);
          setColor('');
          setQuantity(1);
          setAdded(false);
        }}>
          <option value="">Choose size</option>{sizes.map(option => {
            const keys = product.sizes.filter(key => variantSize(product,key) === option);
            const outOfStock = !keys.some(key => product.stock[key] > 0);
            const label = (product.variantLabels?.[option] || option).replace(/(?:\s*[·–-]\s*|\s+)out of stock$/i, '');
            return <option key={option} value={option} disabled={outOfStock || !keys.some(key => checkoutPrice(product,key,demo) !== null && product.stock[key] > 0)}>
              {label}{outOfStock ? ' · Out of stock' : ''}
            </option>;
          })}
        </NativeSelect></label>
        {needsColor && <label>Color<NativeSelect required value={selectedColor} onChange={event => {
          setColor(event.target.value);
          setQuantity(1);
          setAdded(false);
        }}>
          <option value="">Choose color</option>{matching.map(key => <option key={key} value={key}
            disabled={!product.stock[key] || checkoutPrice(product,key,demo) === null}>
            {variantColor(product,key) || 'Color not specified'}{!product.stock[key] ? ' · Out of stock' : ''}
          </option>)}
        </NativeSelect></label>}
        <label>Quantity<Input required type="number" min="1" max={available ? Math.min(available,99) : 99} value={quantity} onChange={event => { setQuantity(event.target.value); setAdded(false); }} /></label>
        {size && <p aria-live="polite">{available ? available + " available in " + variantLabel(product,size) : "This size is sold out."}</p>}<Button className="button" disabled={!available || unitPrice === null || Number(quantity) > available}>Add to cart</Button>
        {added && <p role="status">Added to your cart. <Link href="/cart/">View cart</Link></p>}
      </form> : <p>{product.available ? "Selling price pending" : "Sold out"}</p>}
      <SizeChart chart={media?.sizeChart ?? product.sizeChart} />
            {(media?.details ?? product.details)?.map(({title,body},index) => <details key={index}>
        <summary>{title}</summary><p style={{whiteSpace:'pre-line'}}>{body}</p>
      </details>)}
      <details><summary>Shipping</summary><p>Free shipping within the United States. See the <Link href="/faq/">FAQ</Link> for details.</p></details>
      <details><summary>Returns</summary><p>See the <Link href="/return-policy/">return policy</Link> for eligibility and fees.</p></details>
    </div>
  </div>;
}

function Shop({ section, open, products }) {
  const [query, setQuery] = useState('');
  const [price, setPrice] = useState('');
  const [sort, setSort] = useState('featured');
  const [inStock, setInStock] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery(params.get('q') || '');
    setPrice(params.get('max') || '');
  }, []);
  const title = sections[section] || 'Shop all';
  const filtered = products.filter(product => {
    const inCategory = section === 'shop' || product.category === title ||
      (section === 'accessories' && ['Jewelry','Handbags'].includes(product.category));
    return inCategory && (!price || (listingPrice(product) !== null && listingPrice(product) <= Number(price))) && (!inStock || product.available) &&
      (product.name + ' ' + product.category + ' ' + Object.values(product.skus || {}).join(' ')).toLowerCase().includes(query.trim().toLowerCase());
  });
  if (sort === 'asc') filtered.sort((a,b) => (listingPrice(a) ?? Infinity) - (listingPrice(b) ?? Infinity));
  if (sort === 'desc') filtered.sort((a,b) => (listingPrice(b) ?? -Infinity) - (listingPrice(a) ?? -Infinity));
  return <section className="wrap section">
    <h1>{title}</h1>
    <div className="filters">
      <label>Search<Input type="search" placeholder="Search the collection" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Price<NativeSelect value={price} onChange={event => setPrice(event.target.value)}><option value="">Any price</option>
        {[25,50,100].map(limit => <option key={limit} value={limit}>{money(limit)} & under</option>)}</NativeSelect></label>
      <label>Sort by<NativeSelect value={sort} onChange={event => setSort(event.target.value)}>
        <option value="featured">Featured</option><option value="asc">Price, low to high</option><option value="desc">Price, high to low</option>
      </NativeSelect></label>
      <label className="check"><Input type="checkbox" checked={inStock} onChange={event => setInStock(event.target.checked)} /> In stock only</label>
    </div>
    <p role="status">{filtered.length} {filtered.length === 1 ? 'item' : 'items'}</p>
    {filtered.length ? <Grid products={filtered} open={open} /> : <p>Try another search or clear a filter.</p>}
  </section>;
}

function Grid({ products: items, open }) {
  return <div className="grid">{items.map(product => <article key={product.id}>
    <Link href={productUrl(product)} className="tile"><Photo src={product.photo} alt={product.photo ? product.name : ''} /></Link>
    <h3><Link href={productUrl(product)}>{product.name}</Link></h3><Price product={product} />
    <button className="text-button" onClick={() => open(product)}>{product.available ? 'Quick view' : 'Quick view · Sold out'}</button>
  </article>)}</div>;
}

function Home({ open, products }) {
  return <>
    <section className="hero wrap">
      <div className="hero-copy"><p className="eyebrow">Readymade Indian ethnic wear</p>
        <h1>Indian style,<br /><i>timeless elegance.</i></h1>
        <p>Discover sarees, salwar kameez, kurtis and more for every occasion.</p>
        <div className="hero-actions"><Button asChild className="button"><Link href="/shop/">Shop the collection</Link></Button><Link className="hero-secondary" href="/readymade-indian-suits-salwar-kameez/">Explore suits</Link></div>
      </div>
      <div className="hero-photo"><Photo src={hero} alt="Indian ethnic wear from NY BlendIn" eager /></div>
    </section>
    <nav className="wrap shopping-guide" aria-label="Shopping information"><Link href="/faq/">Free U.S. shipping</Link><Link href="/return-policy/">Returns policy</Link><Link href="/contact/">Need a hand? Contact us</Link></nav>
    <section className="wrap section"><div className="section-heading"><h2>Shop by category</h2><Link href="/shop/">View all products</Link></div><div className="grid categories">
      {collections.map(([name, photo]) => <Link key={name} href={collectionUrl(name)}>
        <div className="tile"><Photo src={photo ? image(photo) : products.find(product => product.category === name && product.photo)?.photo} alt="" /></div><h3>{name}</h3>
      </Link>)}
    </div></section>
    <section className="price-band"><div className="wrap section"><h2>Shop by price</h2><div className="price-links">
      {[25,50,100].map(price => <Button key={price} asChild className="button outline" variant="outline"><Link href={'/shop/?max=' + price}>${price} & under</Link></Button>)}
    </div></div></section>
    <section className="wrap section"><div className="section-heading"><h2>Featured styles</h2><Link href="/shop/">Shop all styles</Link></div><Grid products={products.filter(product => product.available && product.photo).slice(0,4)} open={open} /></section>
    <section className="price-band"><div className="wrap section"><h2>Stay connected</h2><p>Sign up for news about new arrivals and sales.</p>
      <SubmissionForm newsletter />
    </div></section>
  </>;
}

function SubmissionForm({ newsletter = false }) {
  const [status,setStatus] = useState(null);
  const [busy,setBusy] = useState(false);
  const requestId = useRef(null);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    setBusy(true);
    setStatus(null);
    try {
      if (!newsletter) requestId.current ||= crypto.randomUUID();
      const response = await fetch('/api/submissions/',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...values,kind:newsletter ? 'newsletter' : 'contact',requestId:requestId.current})
      });
      const result = await response.json();
      if (!response.ok || !result.saved) throw new Error(result.error || 'The submission could not be saved.');
      form.reset();
      requestId.current = null;
      setStatus({message:newsletter ? 'Thanks. Your newsletter signup is saved.' : 'Thanks. Your message was received.'});
    } catch (error) {
      setStatus({error:true,message:error.message || 'Please try again.'});
    } finally {
      setBusy(false);
    }
  }

  return <form className={newsletter ? 'newsletter' : 'contact-form'} onSubmit={submit} onChange={() => {requestId.current = null;}}>
    <div hidden aria-hidden="true"><label>Website<Input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    {!newsletter && <>
      <label>First name<Input name="firstName" required maxLength={100} autoComplete="given-name" /></label>
      <label>Last name<Input name="lastName" required maxLength={100} autoComplete="family-name" /></label>
    </>}
    <label>Email<Input name="email" type="email" required maxLength={254} autoComplete="email" placeholder={newsletter ? 'Your email address' : undefined} /></label>
    {!newsletter && <label>Message<Textarea name="message" required rows={5} maxLength={4000} /></label>}
    <Button className="button" disabled={busy}>{busy ? 'Saving…' : newsletter ? 'Sign up' : 'Send message'}</Button>
    {status && <p role={status.error ? 'alert' : 'status'}>{status.message}</p>}
  </form>;
}

const faq = [
  ['Shipping','Where do you ship?','Shipping is free within the United States, with no order minimum.'],
  ['Shipping','When will my order ship?','In-stock items ordered before noon Eastern Time typically ship the next business day. USPS delivery usually takes two to five business days.'],
  ['Order','Can I change my delivery address?','Email us within two hours of placing your order to request an address change.'],
  ['Order','How do I track my order?','Tracking information is sent by email after shipping. If a package is marked delivered but missing, email us within 48 hours.'],
  ['Returns','How do I request a return?','See our return policy for eligibility, timing, and the return request form.'],
  ['Payments','Can I pay on this site?','Stripe Checkout is currently available in test mode. No real payments are charged.']
];

function Info({ page }) {
  const titles = {'about-us':'About us', contact:'Contact us', faq:'Frequently asked questions',
    'return-policy':'Return policy','social-new-york-blendin':'Connect with us'};
  return <section className="wrap section reading"><h1>{titles[page]}</h1>
    {page === 'about-us' && <><p>Founded in New York in 2018, NY BlendIn brings together readymade Indian suits, sarees, kurtis, tunics and accessories.</p><Button asChild className="button"><Link href="/shop/">Explore the collection</Link></Button></>}
    {page === 'contact' && <><SubmissionForm /><p><a href={'mailto:' + email}>{email}</a></p></>}
    {page === 'faq' && <>{faq.map(([group, question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p>{group === 'Returns' && <Link href="/return-policy/">Read the return policy</Link>}</details>)}</>}
    {page === 'return-policy' && <><p>Eligible items can be returned within 30 days of purchase. Items must be unused, unwashed and unworn, with original tags and packaging. Final sale items cannot be returned or exchanged.</p>
      <p>A $5.99 return fee is deducted from the refund. After the returned item passes inspection, refunds are issued within five to seven business days.</p>
      <p>For damaged or defective items, request a return within 30 days and retain your proof of purchase and photos.</p>
      <p>Submit the return form or email us your order or invoice number and reason for return. Wait for the prepaid label and confirmation before mailing your package.</p>
      <a className="button" href={returnForm}>Open return form</a></>}
    {page === 'social-new-york-blendin' && <p>Find NY BlendIn on <a href="https://www.instagram.com/nyblendin/">Instagram</a> or email <a href={'mailto:' + email}>{email}</a>.</p>}
  </section>;
}

function Bag({ cart, update, checkout, products, demo }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [discount,setDiscount] = useState("");
  async function startCheckout() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/commerce/?action=checkout', {
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({cart,discount})
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      try { sessionStorage.setItem("nyblendin-checkout-bag", JSON.stringify(cart)); } catch {}
      window.location.assign(result.url);
    } catch (reason) {
      setError(reason.message || 'Checkout is unavailable.');
      setBusy(false);
    }
  }
  const lines = cart.map(line => ({...line, product: products.find(product => product.id === line.id)})).filter(line => line.product);
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
  const total = lines.reduce((sum, line) => sum + (checkoutPrice(line.product,line.size,demo) ?? 0) * line.quantity, 0);
  return <section className="wrap section reading">
    <h1>{checkout ? 'Preview checkout' : 'Your cart'}</h1>
    {!checkout && <p aria-live="polite">{itemCount} {itemCount === 1 ? 'item' : 'items'}</p>}
    {
      lines.length ? <>
        {lines.map(({id,size,quantity,product}) => {
          const price = checkoutPrice(product,size,demo);
          return <article className="bag-line" key={id + size}>
            <Link className="cart-photo" href={productUrl(product)} aria-label={'View ' + product.name}>
              <Photo src={product.colorMedia?.[variantColor(product,size)]?.photo || product.photo} alt="" />
            </Link>
            <div className="cart-item-details">
              <h2><Link href={productUrl(product)}>{product.name}</Link></h2>
              <p>Size {variantLabel(product,size)}</p>
              <p>{price === null ? 'Price pending' : money(price) + ' each'}</p>
              {checkout ? <p>Quantity {quantity}</p> : <div className="cart-item-controls">
                <label>Quantity<Input aria-label={product.name + ' size ' + variantLabel(product,size) + ' quantity'} type="number" min="1" max={Math.max(1,Math.min(product.stock[size] ?? 0,99))} value={quantity}
                  onChange={event => { if (event.target.value && event.target.validity.valid) update(id,size,Number(event.target.value)); }} /></label>
                <button className="text-button" onClick={() => update(id,size,0)}>Remove</button>
              </div>}
            </div>
            {price !== null && <strong className="cart-line-total" aria-label="Item total">{money(price * quantity)}</strong>}
          </article>;
        })}
        <p>U.S. shipping <strong>Free</strong></p><p>Subtotal <strong>{money(total)}</strong></p>
        {checkout ? <><p>{demo ? "This demo uses a fictional shipping address and sample 8% tax. No card or personal information is needed." : "Stripe test checkout collects your U.S. shipping and billing addresses and calculates applicable sales tax before you pay. Use Stripe test details."}</p>
          <label>Discount code<Input value={discount} maxLength={25} onChange={event => setDiscount(event.target.value.toUpperCase())} /></label><Button className="button" disabled={busy} onClick={startCheckout}>{busy ? "Please wait…" : demo ? "Place dummy order" : "Continue to Stripe test checkout"}</Button>{error && <p role="alert">{error}</p>}</> :
          <Button asChild className="button"><Link href="/checkout/">Preview checkout</Link></Button>}
      </> : <><p>Your cart is empty.</p><Button asChild className="button"><Link href="/shop/">Continue shopping</Link></Button></>}
  </section>;
}

export default function Store({ initialPage: page, productId, products, demo }) {
  const [cart, setCart] = useState([]);
  const [ready, setReady] = useState(false);
  const [quick, setQuick] = useState(null);
  const dialog = useRef(null);
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh(); };
    const timer = setInterval(refresh,10000);
    window.addEventListener('focus',refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus',refresh); };
  },[router]);
  const quickProduct = quick && products.find(product => product.id === quick.id);
  useEffect(() => { if (quick && !quickProduct) dialog.current?.close(); },[quick,quickProduct]);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem('nyblendin-preview-bag') || '[]');
      if (Array.isArray(stored)) {
        const items = new Map();
        for (const entry of stored) {
          if (!entry || typeof entry.id !== 'string' || typeof entry.size !== 'string' ||
              !Number.isInteger(entry.quantity) || entry.quantity < 1 || entry.quantity > 99) continue;
          const product = products.find(item => item.id === entry.id ||
            Object.hasOwn(item.legacyVariants || {},entry.id));
          if (!product) continue;
          const size = product.id === entry.id ? entry.size : product.legacyVariants[entry.id][entry.size];
          if (!product.sizes.includes(size)) continue;
          const key = JSON.stringify([product.id,size]);
          items.set(key,{id:product.id,size,quantity:Math.min(99,(items.get(key)?.quantity ?? 0)+entry.quantity)});
        }
        setCart([...items.values()]);
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) {
      try { localStorage.setItem('nyblendin-preview-bag', JSON.stringify(cart)); } catch {}
    }
  }, [cart, ready]);
  useEffect(() => { if (quick && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [quick]);
  function change(id, size, quantity, increment = false) {
    setCart(previous => {
      const existing = previous.find(line => line.id === id && line.size === size);
      const count = Math.min(99, quantity + (increment ? existing?.quantity ?? 0 : 0));
      const rest = previous.filter(line => line !== existing);
      return count > 0 ? [...rest,{id,size,quantity:count}] : rest;
    });
  }
  const add = (id,size,quantity) => change(id,size,quantity,true);
  const cartCount = cart.reduce((total,line) => total + line.quantity,0);
  return <>
    <a href="#main" className="skip">Skip to content</a>
    <div className="announcement">Free shipping within the U.S. <span>Storefront preview · Wix inventory</span></div>
    <header className="wrap"><div className="header-row"><Link className="brand" href="/">NY <i>BlendIn</i></Link>
      <nav aria-label="Main navigation"><Link href="/shop/">Shop</Link><Link href="/about-us/">About</Link><Link href="/contact/">Contact</Link><Link href="/account/">Account</Link></nav>
      <Link href="/cart/" className="cart-link" aria-label={`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 3h3l2.4 11.2a2 2 0 0 0 2 1.6h8.8a2 2 0 0 0 2-1.6L22 7H6" />
          <circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" />
        </svg>
        <span className="cart-count" aria-hidden="true">{cartCount}</span>
      </Link></div>
      <nav className="category-nav" aria-label="Collections">{Object.entries(sections).slice(0,7).map(([slug,name]) => <Link key={slug} href={'/' + slug + '/'}>{name}</Link>)}</nav>
    </header>
    <main id="main">
      {page === 'home' ? <Home open={setQuick} products={products} /> :
        page === 'shop' || sections[page] ? <Shop key={page} section={page} open={setQuick} products={products} /> :
        page === 'product' ? <section className="wrap section"><Product key={productId} product={products.find(product => product.id === productId)} add={add} demo={demo} /><Reviews key={productId} productId={productId} /></section> :
        ['cart','checkout'].includes(page) ? <Bag key={page} cart={cart} update={change} products={products} demo={demo} checkout={page === 'checkout'} /> :
        <Info page={page} />}
    </main>
    <footer><div className="wrap footer-grid"><div><Link className="brand" href="/">NY <i>BlendIn</i></Link><p>Readymade Indian ethnic wear</p></div>
      <nav aria-label="Customer care"><Link href="/faq/">FAQ</Link><Link href="/return-policy/">Return policy</Link><Link href="/contact/">Contact</Link><Link href="/account/">Account</Link></nav>
      <nav aria-label="About NY BlendIn"><Link href="/about-us/">About us</Link><Link href="/social-new-york-blendin/">Connect socially</Link><a href={'mailto:' + email}>{email}</a></nav>
    </div></footer>
    <dialog ref={dialog} aria-label="Product quick view" onClose={() => setQuick(null)}>
      {quickProduct && <><button className="dialog-close" aria-label="Close quick view" onClick={() => dialog.current.close()}>×</button>
        <Product key={quickProduct.id} product={quickProduct} add={add} demo={demo} /><p><Link href={productUrl(quickProduct)}>View full listing</Link></p></>}
    </dialog>
  </>;
}
























