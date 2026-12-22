'use client';

import { Button } from '@/components/ui/button';
import { Input, NativeSelect, Textarea } from '@/components/ui/fields';

import { useState } from 'react';
import { collections, listingPrice, money, variantLabel, variantSize } from '../catalog';
import { SizeChartEditor } from '../product-extras';

const blank = {id:'',name:'',category:collections[0][0],price:'',regular:null,description:'',photo:'',published:false,sizes:['One size'],stock:{'One size':0}};

function ProductEditor({ value, save, busy }) {
  const [product,setProduct] = useState(value || blank);
  const field = (key,value) => setProduct(previous => ({...previous,[key]:value}));
  const [newSize,setNewSize] = useState('');
  const [newColor,setNewColor] = useState('');
  return <form className="admin-form" onSubmit={event => {
    event.preventDefault();
    const chartRows = product.sizeChart?.rows.filter(row => Object.entries(row).some(([key,value]) => key !== 'size' && value != null));
    save({action:'product',creating:!value,product:{...product,photo:product.photo || '',description:product.description || '',
      sizeChart:chartRows?.length ? {...product.sizeChart,rows:chartRows} : null,price:product.price ? Number(product.price) : null,regular:product.regular ? Number(product.regular) : null}});
  }}>
    <label>Name<Input required maxLength={160} value={product.name} onChange={event => field('name',event.target.value)} /></label>
    <label>Product URL slug<Input required readOnly={!!value} maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" placeholder="embroidered-suit" value={product.id} onChange={event => field('id',event.target.value)} /></label>
    <label>Category<NativeSelect value={product.category} onChange={event => field('category',event.target.value)}>{collections.map(([name]) => <option key={name}>{name}</option>)}</NativeSelect></label>
    <label>Selling price (USD)<Input required={!value || !!product.priceVerified} type="number" step=".01" min=".01" max="10000" value={product.price ?? ""} onChange={event => field('price',event.target.value)} /></label>
    {value?.source === "wix" && <label className="check"><Input type="checkbox" checked={!!product.priceVerified} onChange={event => field("priceVerified",event.target.checked)} /> Selling price confirmed</label>}
    <label>Original price (optional)<Input type="number" step=".01" min=".01" max="10000" value={product.regular || ''} onChange={event => field('regular',event.target.value)} /></label>
    <label>Photo URL<Input maxLength={500} value={product.photo || ''} onChange={event => field('photo',event.target.value)} /></label>
    <label className="admin-wide">Description<Textarea maxLength={4000} rows={3} value={product.description || ''} onChange={event => field('description',event.target.value)} /></label>
    <fieldset className="admin-wide"><legend>Variants</legend>
      <p>Leave color blank for a size-only variant. Every color variant needs its own SKU.</p>
      <div className="admin-variants">{product.sizes.map(key => {
        const option = product.variants?.[key];
        return <div key={key}>
          <h4>{variantLabel(product,key)}</h4>
          <label>Color<Input maxLength={40} value={option?.color || ''} onChange={event => {
            const color = event.target.value;
            const variants = {...product.variants};
            if (color || key.startsWith('variant-')) variants[key] = {size:variantSize(product,key),color};
            else delete variants[key];
            field('variants',variants);
          }} /></label>
          <label>SKU<Input maxLength={100} required={!!option} value={product.skus?.[key] || ''} onChange={event =>
            field('skus',{...product.skus,[key]:event.target.value})} /></label>
          <label>Available stock<Input required type="number" min="0" max="100000" readOnly={!!value?.sizes.includes(key)}
            value={product.stock[key]} onChange={event => field('stock',{...product.stock,[key]:event.target.valueAsNumber})} /></label>
          {!value?.sizes.includes(key) && product.sizes.length > 1 && <button type="button" className="text-button" onClick={() =>
            field('sizes',product.sizes.filter(item => item !== key))}>Remove variant</button>}
        </div>;
      })}</div>
      <div className="admin-tools">
        <label>New size<Input value={newSize} maxLength={40} onChange={event => setNewSize(event.target.value)} /></label>
        <label>New color (optional)<Input value={newColor} maxLength={40} onChange={event => setNewColor(event.target.value)} /></label>
        <Button type="button" variant="outline" disabled={!newSize.trim() || (!newColor.trim() && product.sizes.includes(newSize.trim()))} onClick={() => {
          const size = newSize.trim();
          const color = newColor.trim();
          const key = color ? 'variant-' + crypto.randomUUID() : size;
          setProduct(previous => ({...previous,sizes:[...previous.sizes,key],stock:{...previous.stock,[key]:0},
            variants:color ? {...previous.variants,[key]:{size,color}} : previous.variants}));
          setNewSize('');
          setNewColor('');
        }}>Add variant</Button>
      </div>
    </fieldset>
    <SizeChartEditor chart={product.sizeChart} sizes={[...new Set([...product.sizes.map(key => variantSize(product,key)),...(product.sizeChart?.rows || []).map(row => row.size)])]} onChange={value => field("sizeChart",value)} />
    <label className="check"><Input type="checkbox" checked={product.published} onChange={event => field('published',event.target.checked)} /> Show in storefront</label>
    <div><Button className="button" disabled={busy}>Save product</Button></div>
  </form>;
}

export default function AdminPanels({tab, data, save, busy, revision}) {
  const [selection,setSelection] = useState('');
  const [query,setQuery] = useState('');
  const match = value => value.toLowerCase().includes(query.trim().toLowerCase());
  const items = data.products.filter(product => match(product.name + ' ' + product.id));
  if (tab === 'Products') return <section>
    <h2>Products</h2><div className="admin-tools">
      <label>Find products<Input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <Button className="button" onClick={() => setSelection('!new')}>New product</Button>
    </div>
    <ul className="admin-list">{items.map(product => <li key={product.id}><span>{product.name} · {listingPrice(product) === null ? "Price pending" : money(listingPrice(product)) + (product.source === "wix" && !product.priceVerified ? " reference" : "")} · {product.published?'Published':'Draft'}</span>
      <button className="text-button" onClick={() => setSelection(product.id)}>Edit {product.name}</button></li>)}</ul>
    {selection && <div className="admin-box"><h3>{selection === '!new' ? 'New product' : 'Edit product'}</h3>
      <ProductEditor key={selection + revision} value={data.products.find(product => product.id === selection)} busy={busy}
        save={async body => { if (await save(body)) setSelection(body.product.id); }} /></div>}
  </section>;
  if (tab === 'Inventory') return <section><h2>Inventory</h2>
    <label className="admin-search">Find products<Input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {items.map(product => <details key={product.id}><summary>{product.name} · {Object.values(product.stock).reduce((a,b)=>a+b,0)} available</summary>
      {product.sizes.map(size => <form key={size} className="admin-tools" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        if (await save({action:'inventory',id:product.id,size,delta:Number(new FormData(form).get('delta'))})) form.reset();
      }}>
        <span>{variantLabel(product,size)} · {product.skus?.[size] ? "SKU " + product.skus[size] + " · " : ""}{product.stock[size]} available</span><label>Adjustment for {variantLabel(product,size)}<Input name="delta" type="number" required placeholder="+5 or -2" /></label>
        <Button className="button" disabled={busy}>Apply</Button>
      </form>)}</details>)}
  </section>;
  if (tab === 'Customers') return <section><h2>Customers</h2>
    <label className="admin-search">Find by email<Input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
    {!data.customers.length && <p>Customers appear after their first paid order.</p>}
    {data.customers.filter(customer => match(customer.email)).map(customer => <details key={customer.email}>
      <summary>{customer.email} · {customer.orders} {customer.orders === 1?'order':'orders'}</summary>
      <p>Net spend {money(customer.spent/100)} · Last order {new Date(customer.lastOrder).toLocaleDateString()}</p>
      <form className="contact-form" onSubmit={event => {
        event.preventDefault();
        save({action:'customer',email:customer.email,note:new FormData(event.currentTarget).get('note')});
      }}><label>Internal notes<Textarea name="note" maxLength={2000} defaultValue={customer.note} /></label><Button className="button" disabled={busy}>Save note</Button></form>
    </details>)}
  </section>;
  if (tab === 'Contact') return <section><h2>Contact messages</h2>
    {!data.contactMessages.length && <p>No contact messages yet.</p>}
    <ul className="admin-list">{data.contactMessages.map(message => <li key={message.id}>
      <div><h3>{message.first_name} {message.last_name}</h3>
        <p><a href={'mailto:' + message.email}>{message.email}</a> · <time dateTime={new Date(message.created).toISOString()}>{new Date(message.created).toLocaleString()}</time> · {message.read_at ? 'Read' : 'Unread'}</p>
        <p style={{whiteSpace:'pre-wrap'}}>{message.message}</p></div>
      <button className="text-button" disabled={busy} onClick={() => save({action:'contact-read',id:message.id,read:!message.read_at})}>{message.read_at ? 'Mark unread' : 'Mark read'}</button>
    </li>)}</ul>
  </section>;
  if (tab === 'Newsletter') return <section><h2>Newsletter subscribers</h2>
    <p>{data.newsletterSignups.length} {data.newsletterSignups.length === 1 ? 'signup' : 'signups'}</p>
    <ul className="admin-list">{data.newsletterSignups.map(signup => <li key={signup.email}>
      <span>{signup.email}</span><time dateTime={new Date(signup.created).toISOString()}>{new Date(signup.created).toLocaleString()}</time>
    </li>)}</ul>
  </section>;
  if (tab === 'Reviews') return <section><h2>Reviews</h2>
    {!data.reviews.length && <p>No reviews submitted yet.</p>}
    <ul className="admin-list">{data.reviews.map(review => <li key={review.id}>
      <div><h3>{data.products.find(product => product.id === review.product)?.name || review.product}</h3>
        <p>{review.name} · {review.rating} out of 5 · {review.status}</p><p>{review.message}</p></div>
      <div className="admin-tools">
        {review.status !== 'approved' && <Button className="button" disabled={busy} onClick={() => save({action:'review',id:review.id,status:'approved'})}>Approve</Button>}
        {review.status !== 'hidden' && <Button className="button outline" variant="outline" disabled={busy} onClick={() => save({action:'review',id:review.id,status:'hidden'})}>Hide</Button>}
      </div>
    </li>)}</ul>
  </section>;
  return <section><h2>Discounts</h2>
    <p>Enabled percentage codes apply to merchandise when a shopper enters the code at checkout.</p>
    <form className="admin-tools" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      if (await save({action:'discount',code:values.get('code').trim().toUpperCase(),percent:Number(values.get('percent')),enabled:true})) form.reset();
    }}>
      <label>Code<Input name="code" minLength={2} maxLength={25} required /></label>
      <label>Percent off<Input name="percent" type="number" required min="1" max="99" /></label>
      <Button className="button" disabled={busy}>Save and enable</Button>
    </form>
    {!data.discounts.length && <p>No discount codes yet.</p>}
    <ul className="admin-list">{data.discounts.map(({code,percent,enabled}) => <li key={code}>
      <span>{code} · {percent}% off · {enabled?'Enabled':'Disabled'}</span>
      <button className="text-button" disabled={busy} onClick={() => save({action:'discount',code,percent,enabled:!enabled})}>{enabled?'Disable':'Enable'} {code}</button>
    </li>)}</ul>
  </section>;
}







