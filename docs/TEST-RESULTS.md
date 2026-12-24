# Test results

Run on 23 December 2026 with Node.js 22 on Linux, against a production build and real PostgreSQL 17.

| Check | Result |
|---|---|
| ESLint | No errors or warnings |
| TypeScript, strict mode | No errors |
| Production build | Passed |
| `npm audit` | 0 known vulnerabilities |
| Unit and database tests | 59 of 59 passed |
| Browser tests | 17 of 17 passed |

## Covered by browser tests

Registration, email confirmation, login, logout, password reset, search, filters, sorting, product details, wishlist, guest cart, quantity limits, checkout validation, order creation, supplier application, document privacy, seller approval and suspension, delivery setup, listing existing and new products, photo upload, product and offer approval, order processing, invoices, inventory, reviews, returns, cash records, refunds, comparison, compatibility, BOM export, themes, blocked admin access, every internal link, and sideways overflow on 58 pages at 1920, 1440, 1366, 1024, 768, 390 and 360 pixels.

## Covered by database tests

Seller and customer isolation, tampered totals, two buyers racing for the last unit, double submission, tax rules, return window, payment signatures, short payments, webhook signatures, late payments, duplicate refunds, rate limits, disguised uploads, SMTP delivery and signed S3 storage.

## Not tested

Razorpay, email and storage with real provider accounts, Windows and macOS, Safari and Firefox, screen readers, and heavy traffic.
