# Limitations and external accounts

## Needs an account or a decision from you

| Item | Until then |
|---|---|
| Razorpay account | Online payment is hidden. The code is tested against stubbed replies, not against Razorpay itself |
| Google OAuth client | The Google button is hidden. The code is tested against a stand-in, not against Google itself |
| SMTP email provider | No email leaves the server. Links appear in the terminal in development |
| S3-compatible bucket | Files stay on the local disk |
| Tax rates and whether prices include tax | Tax is off and checkout says so. CGST, SGST and IGST are not split |
| Commission rate | None is recorded |
| Policy pages | Marked as drafts. A legal review is needed |
| GSTIN check | The format and check character are tested. Registration must be confirmed by hand |

## Not built

- Courier integration. Sellers enter the carrier and tracking number themselves.
- Automatic payouts. Administrators pay by bank and record the reference.
- Automatic invoice creation. Sellers attach their own PDF.
- PDF export for a bill of materials. Use CSV, or print the page.
- Partial cancellation of one item within a seller's part of an order.
- Order updates by email. They appear as notifications in the account.

## Catalogue

- Seven starter products have a photo, credited in [PHOTOS.md](PHOTOS.md). The ESP32-DevKitC V4, SX1278 and TLV1117LV33 have only an illustration of the package style. Upload photos from **Products** in the admin portal.
- Values that the source page did not state are missing on purpose. For example, the ESP32-DevKitC page gives no logic level, so the compatibility checker answers "Insufficient data" for it. Add the value and its source in the admin portal to complete it.
- Three SX1278 values come from a distributor listing and are labelled that way. The Raspberry Pi datasheet and one Arduino sheet were read from copies hosted by distributors.
- Specifications were read in December 2026. Check current datasheets before you sell.
