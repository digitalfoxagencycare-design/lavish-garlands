# Payments, delivery and admin

This page covers the commerce API in `backend/` and the admin console at `/admin`.

## Order lifecycle

Statuses are stored with their original names. The labels used in the brief map to them like this.

| Brief              | Stored value       | Who moves it                                               |
| ------------------ | ------------------ | ---------------------------------------------------------- |
| `pending`          | `placed`           | Checkout                                                   |
| `confirmed`        | `confirmed`        | Admin, or automatically when Razorpay captures the payment |
| `preparing`        | `crafting`         | Admin                                                      |
| `out_for_delivery` | `out_for_delivery` | Dispatch (self delivery or courier)                        |
| `delivered`        | `delivered`        | Admin (self delivery) or courier webhook                   |
| `cancelled`        | `cancelled`        | Admin before dispatch, or a processed refund               |

Only the next step is allowed. Cancelling restores stock. Each change is added to `statusHistory` with the time and actor, and written to the audit log (`GET /api/v1/admin/audit`).

## Payments

- `POST /payments/razorpay/create-order` creates the Razorpay order on the server from the stored total. The browser never sends the amount.
- `POST /payments/razorpay/verify` checks the HMAC-SHA256 signature of `order_id|payment_id` and then fetches the payment from Razorpay before marking the order paid.
- `POST /payments/razorpay/webhook` checks `X-Razorpay-Signature` over the raw request body. It handles `payment.captured`, `payment.failed` and `refund.processed`. Repeated events do not change the order again.
- COD orders are marked paid when the admin confirms cash at delivery, or with **Mark paid** (cash, UPI or bank transfer).
- Refunds are full refunds with a stable idempotency key. A failed gateway call releases the lock so the admin can retry.
- **Advance payment** (Settings → Advance payment): when it is on and the order total reaches the minimum, checkout offers _Pay full online_, _Pay advance online (rest on delivery)_ or _COD_. The server works out `advanceAmount = ceil(total × percent / 100)` and `balanceDue = total − advanceAmount` from its own prices and ignores any amount the browser sends. Razorpay is asked for exactly the advance, and verify, webhook and refund all check that amount. After capture the payment status is `advance_paid`.
- The balance is collected by hand: **Mark Balance Collected** (cash, UPI or bank transfer), or **Confirm balance & deliver** for self delivery. Courier dispatch is blocked while a balance is due, because courier COD would ask for the full total. A refund returns only the online advance; any balance already collected is noted in the audit log for the florist to return by hand.
- Revenue counts money received: the advance until the balance is collected, then the full total.

## Product options

Each product can have up to 12 options, written in the product form as `Label | price | SKU | off`. For example, `4 ft | 2999 | RRL-4FT` adds an option, and `| off` at the end hides it. Each option has its own price. Stock is shared by all options of a product. A product with options must be ordered by SKU, and a product without options is ordered exactly as before. Order lines store `variantSku` and `variantLabel`.

## Delivery

- **Serviceable PINs**: Settings → Serviceable PIN codes.
- **Zones**: Settings → Delivery zones, one per line, `Name | fee | PIN, PIN`. A PIN outside every zone pays the flat delivery fee. Orders at or above the free-delivery amount pay nothing.
- **Slots**: four fixed IST slots. Turn them on or off in Settings.
- **Same-day cutoff**: an IST time. After it, customers can't book delivery for today. Leave it blank to turn the cutoff off.
- **No-delivery dates**: comma-separated `YYYY-MM-DD` dates.
- **Rider**: open an order, then **Assign rider** (name, phone, notes). **Self delivery** dispatch keeps those details. Customers see the rider's name and phone only while the order is out for delivery.
- **Couriers**: Shiprocket Quick, Shadowfax and Borzo adapters live in `backend/services/delivery/`. Without keys they are disabled in production and simulated in demo mode.

Manual admin orders (WhatsApp or walk-in) skip the PIN, cutoff and blocked-date rules on purpose, so the florist can make exceptions.

## Customer tracking

`/track` asks for the order number and the phone number used at checkout and calls `GET /api/v1/track?order=…&phone=…`. The response leaves out internal IDs, the street address and payment references. The endpoint allows 30 requests per IP every 15 minutes.

## Before go-live

1. Set the secrets in `backend/.env.example` in Secret Manager: `MONGODB_URI`, `JWT_SECRET` (32+ random bytes), `ADMIN_PHONE`, `ADMIN_PASSWORD`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. Set `NODE_ENV=production`.
2. In the Razorpay dashboard, add the webhook `https://lavishgarlands.com/api/v1/payments/razorpay/webhook` with the three events above and the same secret.
3. Test the full flow with `rzp_test_` keys, then switch to `rzp_live_` keys.
4. Optional: courier keys and `DELIVERY_WEBHOOK_SECRET`.
