'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/fields';

import { useState } from 'react';
import { money } from '../catalog';
import AdminPanels from './panels';

export default function ManageOrders() {
  const [token,setToken] = useState('');
  const [orders,setOrders] = useState([]);
  const [data,setData] = useState(null);
  const [tab,setTab] = useState('Orders');
  const [revision,setRevision] = useState(0);
  const [orderQuery,setOrderQuery] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);

  async function request(action,body) {
    const response = await fetch('/api/commerce/?action=' + action,{
      headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},
      ...(body ? {method:'POST',body:JSON.stringify(body)} : {})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  async function adminData(body) {
    const response = await fetch('/api/admin/', {
      headers:{Authorization:'Bearer ' + token,'Content-Type':'application/json'},
      ...(body ? {method:'POST',body:JSON.stringify(body)} : {})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  async function save(body) {
    setBusy(true);
    setMessage('');
    try {
      await adminData(body);
      setData(await adminData());
      setRevision(value => value + 1);
      setMessage('Changes saved.');
      return true;
    } catch (error) {
      setMessage(error.message);
      return false;
    } finally { setBusy(false); }
  }

  async function perform(action, body) {
    setBusy(true);
    setMessage('');
    try {
      const result = await request(action,body);
      setData(await adminData());
      setOrders(action === 'admin' ? result.orders : (await request('admin')).orders);
      const messages = {
        admin:'Dashboard loaded.',
        refund:'Stripe refund status: ' + result.status,
        ship:result.emailSent ? 'Shipment recorded and tracking emailed.' : 'Shipment recorded. Email delivery is unconfigured.',
        confirm:result.emailSent ? 'Confirmation email marked sent.' : 'Confirmation email delivery is unconfigured.'
      };
      setMessage(messages[action]);
    } catch (error) { setMessage(error.message || 'The order action failed.'); }
    finally { setBusy(false); }
  }

  return <main className="wrap section admin-shell">
    <h1>Store dashboard</h1>
    <form className="contact-form" onSubmit={event => {event.preventDefault(); perform('admin');}}>
      <label>Order admin token<Input type="password" disabled={busy} required value={token} autoComplete="off" onChange={event => {setToken(event.target.value);setOrders([]);setData(null);}} /></label>
      <Button className="button" disabled={busy}>{data?"Refresh dashboard":"Open dashboard"}</Button>
    </form>
    {message && <p role="status">{message}</p>}
    {data && <nav className="admin-tabs" aria-label="Dashboard sections">
      {['Products','Inventory','Orders','Customers','Discounts','Reviews','Contact','Newsletter'].map(name => <button key={name} className="button outline" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}
    </nav>}
    {data && tab !== 'Orders' && <AdminPanels key={tab} tab={tab} data={data} save={save} busy={busy} revision={revision} />}
    {data && tab === 'Orders' && <section><h2>Orders</h2><label className="admin-search">Find by email or order reference<Input type="search" value={orderQuery} onChange={event => setOrderQuery(event.target.value)} /></label>{!orders.length && <p>Paid test orders appear here.</p>}</section>}
    {data && tab === 'Orders' && orders.filter(order => (order.email + ' ' + order.id).toLowerCase().includes(orderQuery.trim().toLowerCase())).map(order => {
      const address = JSON.parse(order.address);
      const shipment = order.shipment && JSON.parse(order.shipment);
      return <article key={order.id} style={{borderTop:'1px solid var(--line)',padding:'1rem 0'}}>
        <h2>{money(order.total/100)} · {new Date(order.created).toLocaleDateString()}</h2>
        <p>{order.email}</p><p className="admin-reference">{order.id}</p>
        <p>{[address.name,address.address?.line1,address.address?.line2,address.address?.city,address.address?.state,address.address?.postal_code].filter(Boolean).join(', ')}</p>
        <ul>{JSON.parse(order.items).map((item,index) => <li key={index}>{item.quantity} × {item.description}</li>)}</ul>
        <p>Tax {money(order.tax/100)} · Refunded {money(order.refunded/100)}</p>
        {!order.confirmation_sent && <button disabled={busy} className="text-button" onClick={() => perform('confirm',{id:order.id})}>Send order confirmation</button>}
        {order.refunded < order.total && <button className="text-button" disabled={busy} onClick={() => {
          if (window.confirm('Refund the full remaining amount for this test order?')) perform('refund',{id:order.id});
        }}>Refund remaining amount</button>}
        {shipment && <p>Shipped via {shipment.carrier} · <a href={shipment.url}>{shipment.number}</a></p>}
        {shipment && !order.tracking_sent && <button className="text-button" disabled={busy} onClick={() => perform('ship',{id:order.id,...shipment})}>Send tracking email</button>}
        {!shipment && order.refunded < order.total && <form className="contact-form" onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          perform('ship',{id:order.id,...Object.fromEntries(data)});
        }}>
          <label>Carrier<Input name="carrier" required maxLength="60" placeholder="USPS" /></label>
          <label>Tracking number<Input name="number" required maxLength="100" /></label>
          <label>Tracking URL<Input name="url" type="url" required maxLength="500" placeholder="https://" /></label>
          <Button className="button" disabled={busy}>Mark shipped</Button>
        </form>}
      </article>;
    })}
  </main>;
}




