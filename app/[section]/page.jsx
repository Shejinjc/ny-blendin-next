import { notFound } from 'next/navigation';
import Store from '../store';
import { getCatalog } from '../../lib/store-admin';
export const dynamic = 'force-dynamic';

const sections = ['shop','readymade-indian-suits-salwar-kameez','sarees','tops-tunics','kurtis','leggings','kids-wear','accessories','handbags','jewelry','about-us','contact','faq','return-policy','social-new-york-blendin','cart','checkout'];
export const dynamicParams = false;
export function generateStaticParams() { return sections.map(section => ({section})); }

export default async function Page({ params }) {
  const {section} = await params;
  if (!sections.includes(section)) notFound();
  return <Store initialPage={section} products={getCatalog()} demo={process.env.ORDERS_DEMO === "1"} />;
}


