'use client';

import Link from 'next/link';
import { useState } from 'react';
import { signIn, signOut } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/fields';

const labels={signin:'Sign in',signup:'Create an account',forgot:'Reset your password',reset:'Set your new password'};

export function AccountSignOut() {
  return <Button className="button" onClick={()=>signOut({redirectTo:'/account/'})}>Sign out</Button>;
}

export function AccountForm({view,token,providers,authError}) {
  const [notice,setNotice]=useState(authError ? {error:true,text:'Sign-in could not be completed. Try again.'} : null);
  const [busy,setBusy]=useState(false);
  const [finished,setFinished]=useState(false);
  const credentials=view==='signin'||view==='signup';
  const requirePassword=credentials||view==='reset';
  const newPassword=view==='signup'||view==='reset';

  async function submit(event) {
    event.preventDefault();
    const form=event.currentTarget;
    const {email,name,password,confirm}=Object.fromEntries(new FormData(form));
    setNotice(null);
    if (newPassword && password!==confirm) {
      setNotice({error:true,text:'The passwords do not match.'});
      return;
    }
    setBusy(true);
    try {
      if (view!=='signin') {
        const action=view==='signup'?'register':view;
        const response=await fetch('/api/account/',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action,name,email,password,token})});
        const result=await response.json();
        if (!response.ok) throw new Error(result.error);
        if (!credentials) {
          form.reset();
          setFinished(true);
          if (view==='reset') window.history.replaceState(null,'','/account/');
          setNotice({text:view==='forgot'?'If an account exists for that email, a reset link will be sent.':'Your password was updated. You can sign in now.'});
          return;
        }
      }
      const result=await signIn('credentials',{email,password,redirect:false,redirectTo:'/account/'});
      if (!result?.ok || result.error) throw new Error(view==='signup'?'Account created. Sign in with your new password.':'Email or password is incorrect, or there have been too many attempts.');
      window.location.assign('/account/');
    } catch (error) {
      setNotice({error:true,text:error.message});
    } finally { setBusy(false); }
  }

  return <>
    <h1>{labels[view]}</h1>
    {!finished && (view!=='reset'||token) && <form className="contact-form" onSubmit={submit}>
      {view==='signup' && <label>Name<Input name="name" autoComplete="name" required maxLength={100} /></label>}
      {view!=='reset' && <label>Email<Input name="email" type="email" autoComplete={credentials?'username':'email'} required maxLength={254} /></label>}
      {requirePassword && <label>Password<Input name="password" type="password" autoComplete={newPassword?'new-password':'current-password'}
        minLength={newPassword?12:undefined} maxLength={128} required />{newPassword && <small>Use at least 12 characters.</small>}</label>}
      {newPassword && <label>Confirm password<Input name="confirm" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>}
      <Button className="button" disabled={busy}>{busy?'Please wait…':view==='forgot'?'Send reset link':view==='reset'?'Save new password':labels[view]}</Button>
    </form>}
    {view==='reset' && !token && !finished && <p>Open the reset link from your email or request a new one.</p>}
    {notice && <p role={notice.error?'alert':'status'}>{notice.text}</p>}
    {credentials && providers.some(provider=>provider.enabled) && <div className="price-links">
      {providers.filter(provider=>provider.enabled).map(provider=><Button key={provider.id} variant="outline" disabled={busy}
        onClick={()=>signIn(provider.id,{redirectTo:'/account/'})}>Continue with {provider.name}</Button>)}
    </div>}
    <nav className="price-links" aria-label="Account options">
      {view!=='signin' && <Link href="/account/">Sign in</Link>}
      {view!=='signup' && <Link href="/account/?view=signup">Create an account</Link>}
      {view!=='forgot' && <Link href="/account/?view=forgot">Forgot password?</Link>}
    </nav>
  </>;
}
