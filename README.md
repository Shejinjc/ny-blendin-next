# NY BlendIn

A Next.js storefront and admin dashboard with product galleries, variants, customer accounts, and Stripe sandbox checkout.

## Run the demo locally

Use Node.js 24 or later and run `npm ci`. Copy `.env.example` to `.env.local` and set these values:

- `ORDERS_DEMO=1` enables dummy checkout.
- `ORDERS_ADMIN_TOKEN` is a private token you choose for the local dashboard.
- `AUTH_SECRET` is a random secret you generate locally with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"`.
- `AUTH_URL=http://localhost:3000` and `STOREFRONT_URL=http://localhost:3000` identify the demo origin.

Run `npm run dev`, open http://localhost:3000, and use http://localhost:3000/admin/ for the dashboard. The catalog uses demo stock quantities. SQLite creates a local database on first use.

## Stripe sandbox setup

The Next.js app now needs a Node.js server and a persistent SQLite volume for commerce. Use Node.js 24 or later. The previously published static Sites preview cannot run these server routes. Its URL remains a storefront demo.

1. Copy .env.example to .env.local. Set a Stripe test-mode secret key, a unique high-entropy order admin token, and the store origin. Keep secrets in runtime configuration.
2. In the Stripe test environment, set the business origin and applicable test tax registrations. Configure STRIPE_PRODUCT_TAX_CODE for the catalog. The default is the general tangible-goods code. Automatic tax is enabled and Stripe shows any tax before payment.
3. Forward test webhooks to http://localhost:3000/api/commerce/?action=webhook and set STRIPE_WEBHOOK_SECRET to the forwarder's signing secret. For a hosted server, register the HTTPS endpoint and use its signing secret. Select checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.expired, charge.refunded, and refund.updated.
4. For emails, set RESEND_API_KEY and ORDER_FROM_EMAIL using a sender on a verified domain. Use an address you control when testing.
5. Run npm run dev, add a sample item, and continue to Stripe Checkout. Use a Stripe test card and a test shipping address. Check the order status page and confirmation email.
6. Open /admin/ with the admin token. Record a carrier, tracking number, and tracking URL to mark an order shipped. The app does not buy labels or ship parcels. Try a full refund on another test order and verify it in Stripe.

For a hosted server run npm run build followed by npm start. Use HTTPS and retain the SQLite volume across restarts and deployments. Back up the database and restrict access to store administrators. The app rejects live Stripe keys and live webhook events while the catalog contains sample data.


## Store dashboard

Open /admin/ with ORDERS_ADMIN_TOKEN. The database seeds the existing sample products once. Products can be saved as drafts or published immediately. Inventory counts represent units currently available to sell. Checkout holds stock until Stripe reports a paid or expired session, so keep the expiration webhook enabled. Use Inventory to restock returns after inspection. Customers come from paid test orders, and their notes are visible only to admins. Enabled percentage discount codes apply when shoppers enter them before starting Stripe Checkout.

## Customer accounts

Customer accounts use NextAuth and the same SQLite database as the active store. Set a high-entropy AUTH_SECRET at runtime, and set AUTH_URL to the storefront's public HTTPS origin when deploying. Keep the SQLite database and the same AUTH_SECRET across deployments.

To enable Google, set AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET and register the storefront origin plus /api/auth/callback/google as an authorized redirect URI. To enable Facebook, set AUTH_FACEBOOK_ID and AUTH_FACEBOOK_SECRET and register the storefront origin plus /api/auth/callback/facebook in Facebook Login. The buttons appear when both credentials for the corresponding provider are present. Social identities are kept separate from password accounts, even when they use the same email address.

Password resets need RESEND_API_KEY and either ACCOUNT_FROM_EMAIL or ORDER_FROM_EMAIL using a verified sending address. Reset links expire after 30 minutes. Local dummy checkout mode suppresses reset emails. Admin dashboard access uses its own token.
