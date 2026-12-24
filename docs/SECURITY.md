# Security checklist

## Built in

| Area | How |
|---|---|
| Passwords | Argon2id. Unknown emails take the same time to refuse as wrong passwords |
| Sessions | Random tokens, stored hashed. HttpOnly, SameSite=Lax, Secure on HTTPS. Password change ends all sessions |
| Google login | State, nonce and PKCE tie each reply to one browser. Existing accounts are linked only when Google runs the mailbox. Unconfirmed passwords are cancelled on linking. Administrators cannot use it |
| Reset and email links | Single use, expire after 30 minutes and 24 hours, stored hashed |
| Roles | Checked on the server in every page, action and download. The proxy redirect is only a convenience |
| Row-level security | Forced on private tables and on writes to offers, stock and delivery methods. With no identity set, private tables read as empty |
| Input | Validated on the server. SQL always uses bound parameters |
| Output | Escaped by React. Page text accepts no HTML. Content-Security-Policy with a new nonce per request |
| CSRF | Origin check on form actions, SameSite cookies, signed webhooks |
| Rate limits | Login, registration, resets, checkout, payment, contact and uploads. Counted in the database |
| Uploads | Type read from file content, size limits, generated names. Photos are re-encoded. Documents are private and admin access is logged |
| Payments | Signature check plus a lookup of amount and status. No card data reaches the server. Refund retries reuse an earlier attempt |
| Bank details | AES-256-GCM. Only the last four digits are shown |
| Audit log | Append-only, enforced by a database trigger |

## Before you launch

- [ ] Serve only over HTTPS with `APP_URL` set to the `https://` address
- [ ] Connect the app as `electrohub_app`, never as the database owner
- [ ] Store secrets in the host's settings and back up `APP_ENCRYPTION_KEY` separately
- [ ] Confirm the storage bucket is private
- [ ] Confirm your proxy overwrites `X-Real-IP`, or rate limits can be avoided
- [ ] Turn on automatic database backups and test a restore
- [ ] Use a unique, long password for each administrator
- [ ] Run `npm audit` and update dependencies regularly
- [ ] Get an independent security test before you accept live payments

Not included: two-factor login for administrators and malware scanning of uploaded documents. Add both before real business documents are collected at scale.
