'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { money } from '../catalog';

export default function Orders() {
  const [order,setOrder] = useState(null);
  const [status,setStatus] = useState('Looking up your order…');
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('session_id');
    if (!id) { setStatus('Open the order link from your Stripe checkout to see its status.'); return; }
    let stopped = false;
    let timer;
    async function poll(attempt = 0) {
      try {
        const response = await fetch('/api/commerce/?session_id=' + encodeURIComponent(id),{cache:'no-store'});
        const data = await response.json();
        if (stopped) return;
        if (!response.ok) throw new Error(data.error);
        if (data.order) {
          setOrder(data.order);
          // Preserve items added after payment. Only clear an unchanged checkout bag.
          try {
            const purchased = JSON.parse(sessionStorage.getItem('nyblendin-checkout-bag') || 'null');
            if (purchased && JSON.stringify(purchased) === JSON.stringify(JSON.parse(localStorage.getItem('nyblendin-preview-bag') || '[]'))) {
              localStorage.removeItem('nyblendin-preview-bag');
            }
            sessionStorage.removeItem('nyblendin-checkout-bag');
          } catch {}
        } else if (attempt < 10) {
          setStatus('Waiting for Stripe to confirm payment…');
          timer = setTimeout(() => poll(attempt+1),2000);
        } else {
          setStatus('Payment confirmation is still pending. Reload this page to check again.');
        }
      } catch (error) { if (!stopped) setStatus(error.message || 'Order lookup failed.'); }
    }
    poll();
    return () => { stopped = true; clearTimeout(timer); };
  }, []);
  return <main className="wrap section reading">
    <h1>Order status</h1>
    {!order ? <p role="status">{status}</p> : <>
      <p>{order.refunded >= order.total ? 'Test order fully refunded.' : order.id.startsWith('cs_test_demo') ? 'Dummy order placed. No card was charged.' : 'Test payment confirmed.'}</p>
      <ul>{order.items.map((item,index) => <li key={index}>{item.quantity} × {item.description}</li>)}</ul>
      <p>Sales tax {money(order.tax/100)}</p><p>Total {money(order.total/100)}</p>
      {order.refunded > 0 && <p>Refunded {money(order.refunded/100)}</p>}
      {order.shipment ? <p>{order.shipment.carrier} · <a href={order.shipment.url}>{order.shipment.number}</a></p> :
        order.refunded < order.total && <p>Awaiting shipment.</p>}
    </>}
    <Link href="/shop/">Return to the shop</Link>
  </main>;
}

