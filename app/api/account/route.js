import { createAccount, normalizedEmail, registerAllowed, requestPasswordReset, resetPassword, validPassword } from '@/lib/customer-accounts';

const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
export const runtime='nodejs';

export async function POST(request) {
  const requestOrigin=request.headers.get('origin');
  if (requestOrigin && requestOrigin !== new URL(request.url).origin &&
      requestOrigin !== URL.parse(process.env.AUTH_URL || '')?.origin) return json({error:'Invalid request origin.'},403);
  const body=await request.json().catch(()=>null);
  const email=normalizedEmail(body?.email);
  if (body?.action === 'register') {
    const name=typeof body.name === 'string' ? body.name.trim() : '';
    if (!email || !name || name.length>100 || !validPassword(body.password)) return json({error:'Enter a name, a valid email, and a password of 12–128 characters.'},400);
    if (!registerAllowed()) return json({error:'Too many requests. Try again later.'},429);
    const created=await createAccount(email,name,body.password);
    return created ? json({ok:true},201) : json({error:'An account already exists. Sign in or reset your password.'},409);
  }
  if (body?.action === 'forgot') {
    if (!email) return json({error:'Enter a valid email address.'},400);
    return await requestPasswordReset(email) ? json({ok:true}) : json({error:'Password reset email is not configured for this preview.'},503);
  }
  if (body?.action === 'reset') {
    if (!validPassword(body.password)) return json({error:'Use at least 12 characters for your new password.'},400);
    return await resetPassword(body.token,body.password) ? json({ok:true}) : json({error:'This reset link is invalid or expired. Request a new one.'},400);
  }
  return json({error:'Invalid account action.'},400);
}
