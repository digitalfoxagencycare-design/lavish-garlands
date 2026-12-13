# Integrations & Domain Routing

## Active Production Integrations

### 1. Cloudflare Edge & DNS (`lavishgarlands.com`)

- **Nameservers:** `anna.ns.cloudflare.com`, `gordon.ns.cloudflare.com`
- **SSL/TLS Mode:** `Full` (validates Google-managed TLS on Cloud Run origin)
- **Worker (`lavish-garlands-proxy`):**
  - Custom domains attached: `lavishgarlands.com` and `www.lavishgarlands.com` (`AAAA 100::`, Proxied, Cloudflare-managed)
  - Redirects `https://www.lavishgarlands.com/*` (`301`) to `https://lavishgarlands.com/*`
  - Serves Google Search Console ownership verification (`/google761ee6a15351c637.html`)
  - Reverse-proxies all application routes to `https://lavish-garlands-web-hz7i2cbuoa-el.a.run.app`
- **Preserved Mail Records (`DNS only`):**
  - `MX` (`mx1.hostinger.com`, `mx2.hostinger.com`)
  - `TXT` (`SPF`, `_dmarc`)
  - `CNAME` (`autoconfig`, `autodiscover`, `hostingermail-a/b/c._domainkey`)

### 2. Social & Enquiry Channels

- **WhatsApp:** `https://wa.me/919133886666` (pre-filled enquiry drafts generated client-side)
- **Phone / Email:** `+91 91338 86666` / `lavishgarlands@gmail.com`
- **Facebook:** `https://www.facebook.com/people/Lavish-Garlands/61597671862495/`
- **Instagram:** `https://www.instagram.com/lavishgarlands/reposts/?hl=en`
- **Google Maps:** `https://www.google.com/maps/search/?api=1&query=Lavish+Garlands+Ghatkesar+Hyderabad+501301`
- **External Shop Link:** `https://lavishgarlands.lentlosites.com/shop`

## Planned Future Integrations (Not Active Yet)

- **Delivery Quote Aggregation (`/api/delivery/quote`):** Currently returns `503 {"error":"delivery_quotes_unavailable"}` from Nginx. Future backend must validate pickup/drop coordinates, package specs, ETA, and serviceability; aggregate and deduplicate Shiprocket Quick, Shadowfax, and Borzo quotes; round average in paise; apply approved discounts with a zero floor; and store server-issued quote IDs and expiries.
- **Payments & Messaging:** Razorpay checkout, atomic slot reservation, WhatsApp Business API bot, admin panel, and Android apps (Customer, Delivery, Admin).
