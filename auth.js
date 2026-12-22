import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import Google from 'next-auth/providers/google';
import Facebook from 'next-auth/providers/facebook';
import { authorizeAccount, passwordVersion, saveSocialAccount } from '@/lib/customer-accounts';

const socialProviders = [
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET ? Google : null,
  process.env.AUTH_FACEBOOK_ID && process.env.AUTH_FACEBOOK_SECRET ? Facebook : null
].filter(Boolean);

export const { handlers, auth } = NextAuth({
  trustHost: true,
  session: { strategy:'jwt', maxAge: 7*24*60*60 },
  pages: { signIn:'/account/', error:'/account/' },
  providers: [
    Credentials({ credentials:{ email:{type:'email'}, password:{type:'password'} }, authorize:authorizeAccount }),
    ...socialProviders
  ],
  callbacks:{
    jwt({token,user,account}) {
      if (account?.provider === 'credentials') token.passwordVersion = user.passwordVersion;
      if (account && account.provider !== 'credentials') token.sub = saveSocialAccount(account,user);
      if (token.passwordVersion !== undefined && passwordVersion(token.sub) !== token.passwordVersion) return null;
      return token;
    }
  }
});

