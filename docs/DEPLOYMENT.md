# Deployment

**Vercel and Neon (database and file storage):** run `npm run online`, fill in the `.env.online` file it creates and run it again. It does steps 1 and 2 below and writes `.env.vercel` to paste into Vercel. `vercel.json` runs the scheduled job once a day, the most Vercel's free plan allows. That plan is for non-commercial use only.

## 1. Database

Create a PostgreSQL 15 or newer database (Supabase, Neon, RDS or your own server). Set in your shell or `.env`:

- `DATABASE_ADMIN_URL`: the owner account from your provider, with `?sslmode=require`.
- `DATABASE_URL`: the same host and database with the user `electrohub_app` and a long password you choose. On Supabase's pooled connection the user is `electrohub_app.PROJECT_REF`.

```
npm run db:migrate
npm run db:seed
npm run admin:create -- you@example.com
```

`db:migrate` creates `electrohub_app`. Always serve requests with this role. The owner account can bypass row-level security. On a serverless host use the provider's pooled address for `DATABASE_URL` and set `DATABASE_POOL_SIZE=3`.

## 2. File storage

Create a **private** bucket in any S3-compatible service and set the `S3_` variables. Serverless hosts have no permanent disk, so this is required on Vercel. The app serves product photos itself; the bucket must not be public.

## 3. Host

**Vercel:** push the project to GitHub, import it, add the environment variables and deploy. Do not add `DATABASE_ADMIN_URL` to the host. Vercel limits a request to about 4.5 MB, so every form keeps its files below 4 MB in total: large photos are made smaller in the browser, and larger PDFs are refused with a message.

**Your own server:** `npm ci && npm run build && npm start` behind a reverse proxy that provides HTTPS and sets `X-Real-IP`.

Set `APP_URL` to the final `https://` address before you build.

The administrator and seller websites have their own addresses. Point two more domains, such as `admin.example.com` and `seller.example.com`, at the same deployment and set `ADMIN_URL` and `SELLER_URL` to them. The proxy must pass the original `Host` header.

## 4. Scheduled job

Call this every 5 to 10 minutes from any scheduler. It releases stock held by unpaid orders and clears expired sessions. Unpaid orders are also released whenever someone places an order.

```
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR-DOMAIN/api/cron/expire
```

## 5. Email

Set `SMTP_URL` and `MAIL_FROM` from any provider. Then test a password reset.

## 6. Google login

1. In [Google Cloud](https://console.cloud.google.com/auth/clients), create a project, fill in the consent screen and create an OAuth client of type **Web application**.
2. Add the redirect address `https://YOUR-DOMAIN/api/auth/google/callback`. If the seller site has its own address, also add `https://YOUR-SELLER-DOMAIN/api/auth/google/callback`. For your own computer add `http://localhost:3000/api/auth/google/callback`.
3. Put the client ID and secret in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
4. Publish the app on the consent screen, or only the test users you list can log in.

Google login is for customers on the shop and for sellers who already applied. Administrators always use a password. Mention it in your privacy policy.

## 7. Razorpay

1. Create an account and copy the **test** key ID and secret into `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Add a webhook to `https://YOUR-DOMAIN/api/razorpay/webhook` for `payment.captured`, `refund.processed` and `refund.failed`. Put its secret in `RAZORPAY_WEBHOOK_SECRET`.
3. Place a test order, pay with Razorpay's test details, cancel it and send the refund from **Refunds**.
4. After Razorpay activates your account, use live keys and set `RAZORPAY_LIVE=true`.

## 8. Check

Open `/api/health`, then work through the list on the admin dashboard.
