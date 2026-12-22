import { auth } from '@/auth';
import { AccountForm, AccountSignOut } from './account-form';
import Link from 'next/link';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

export default async function AccountPage({ searchParams }) {
  const [requestHeaders,query] = await Promise.all([headers(),searchParams]);
  const authOrigin = URL.parse(process.env.AUTH_URL || '');
  if (authOrigin?.hostname === 'localhost' &&
      requestHeaders.get('host') === authOrigin.host.replace(/^localhost/,'127.0.0.1')) {
    const canonical = new URL('/account/',authOrigin);
    for (const key of ['view','token','error']) {
      if (typeof query[key] === 'string') canonical.searchParams.set(key,query[key]);
    }
    redirect(canonical.href);
  }
  const session = await auth();
  const view = ['signup','forgot','reset'].includes(query.view) ? query.view : 'signin';
  const providers = [
    { id:'google', name:'Google', enabled:!!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) },
    { id:'facebook', name:'Facebook', enabled:!!(process.env.AUTH_FACEBOOK_ID && process.env.AUTH_FACEBOOK_SECRET) }
  ];
  if (session?.user && view !== 'reset') return <main className="wrap section reading">
    <h1>Your account</h1>
    <p>Signed in as {session.user.name || session.user.email || 'a NY BlendIn customer'}.</p>
    <AccountSignOut />
    <p><Link href="/shop/">Continue shopping</Link></p>
  </main>;
  return <main className="wrap section reading">
    <AccountForm key={view} view={view} token={typeof query.token === 'string' ? query.token : null}
      providers={providers} authError={!!query.error} />
  </main>;
}

