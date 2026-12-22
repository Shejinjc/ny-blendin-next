import Store from './store';
import { getCatalog } from '../lib/store-admin';
export const dynamic = 'force-dynamic';
export default function Page() { return <Store initialPage="home" products={getCatalog()} demo={process.env.ORDERS_DEMO === "1"} />; }

