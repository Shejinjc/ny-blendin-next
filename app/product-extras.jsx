'use client';

import { Button } from '@/components/ui/button';
import { Input, NativeSelect, Textarea } from '@/components/ui/fields';

import { useEffect, useState } from 'react';

const measurements = [['bust','Bust'],['waist','Waist'],['hips','Hips'],['length','Length']];

export function SizeChart({ chart }) {
  if (!chart?.rows.length) return null;
  const fields = measurements.filter(([field]) => chart.rows.some(row => row[field] != null));
  return <details><summary>Size chart</summary><div className="size-table"><table>
    <caption>Measurements in {chart.unit === 'cm' ? 'centimeters' : 'inches'}</caption>
    <thead><tr><th scope="col">Size</th>{fields.map(([field,label]) => <th key={field} scope="col">{label}</th>)}</tr></thead>
    <tbody>{chart.rows.map(row => <tr key={row.size}><th scope="row">{row.size}</th>
      {fields.map(([field]) => <td key={field}>{row[field] ?? '–'}</td>)}</tr>)}</tbody>
  </table></div></details>;
}

export function SizeChartEditor({ chart, sizes, onChange }) {
  const rows = chart?.rows || [];
  return <fieldset className="admin-wide"><legend>Size chart</legend>
    <p>Use the measurements for this product. Leave a size blank to omit it.</p>
    <label>Measurement unit<NativeSelect value={chart?.unit || 'in'}
      onChange={event => onChange({unit:event.target.value,rows})}>
      <option value="in">Inches</option><option value="cm">Centimeters</option>
    </NativeSelect></label>
    {sizes.map(size => <div className="admin-variants" key={size}>
      {measurements.map(([field,label]) => <label key={field}>{size} {label}
        <Input type="number" min=".1" max="500" step="any" value={rows.find(row => row.size === size)?.[field] ?? ''} onChange={event => {
          const row = {...rows.find(item => item.size === size),size,[field]:event.target.value === '' ? null : event.target.valueAsNumber};
          onChange({unit:chart?.unit || 'in',rows:[...rows.filter(item => item.size !== size),row]});
        }} />
      </label>)}
    </div>)}
  </fieldset>;
}

export function Reviews({ productId }) {
  const [result,setResult] = useState(null);
  const [loadError,setLoadError] = useState(false);
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/reviews/?product=' + encodeURIComponent(productId),{signal:abort.signal})
      .then(response => {if (!response.ok) throw new Error();return response.json();})
      .then(setResult).catch(error => {if (error.name !== 'AbortError') setLoadError(true);});
    return () => abort.abort();
  },[productId]);
  return <section className="product-reviews" aria-label="Product reviews"><h2>Product reviews</h2>
    {loadError ? <p>Reviews could not be loaded.</p> : !result ? <p>Loading reviews…</p> : result.count === 0 ?
      <p>No published reviews yet.</p> : <>
        <p>{Number(result.average).toFixed(1)} out of 5 · {result.count} {result.count === 1 ? 'review' : 'reviews'}</p>
        {result.reviews.map(review => <article key={review.id}><h3>{review.name} · {review.rating} out of 5</h3><p>{review.message}</p></article>)}
      </>}
    <details><summary>Write a review</summary>
      <form className="contact-form" onSubmit={async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        setBusy(true);
        setMessage('');
        try {
          const response = await fetch('/api/reviews/',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({id:productId,name:values.get('name'),rating:Number(values.get('rating')),message:values.get('message')})});
          const data = await response.json();
          if (!response.ok) throw new Error(data.error);
          form.reset();
          setMessage('Thanks. Your review is awaiting moderation.');
        } catch (error) { setMessage(error.message || 'The review could not be submitted.'); }
        finally {setBusy(false);}
      }}>
        <label>Display name<Input required name="name" maxLength={60} /></label>
        <label>Rating<NativeSelect name="rating" required defaultValue=""><option value="">Choose a rating</option>
          {[5,4,3,2,1].map(rating => <option key={rating}>{rating}</option>)}</NativeSelect></label>
        <label>Review<Textarea required name="message" maxLength={1500} rows={4} /></label>
        <Button className="button" disabled={busy}>Submit review</Button>
        {message && <p role="status">{message}</p>}
      </form>
    </details>
  </section>;
}

