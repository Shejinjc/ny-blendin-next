import { notFound, redirect } from 'next/navigation';
import { getCatalog, readCatalog } from '../../../lib/store-admin';
import Store from '../../store';

export const dynamic = 'force-dynamic';
export default async function Page({ params }) {
  const {slug} = await params;
  const products = getCatalog();
  if (!products.some(product => product.id === slug)) {
    const destination = readCatalog().find(product => product.id === slug)?.mergedInto;
    if (destination) redirect("/product-page/" + destination + "/");
    notFound();
  }
  return <Store initialPage="product" productId={slug} products={products} demo={process.env.ORDERS_DEMO === "1"} />;
}


