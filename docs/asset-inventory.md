# Asset Inventory

All assets under `dist/` are verified by `scripts/verify-assets.mjs` for UTF-8 validity, active references, and zero unused files.

## Root Icons & Entry

| File                        | Purpose                                                       |
| --------------------------- | ------------------------------------------------------------- |
| `dist/index.html`           | Semantic storefront and booking document                      |
| `dist/favicon.png`          | `64×64` PNG browser tab icon (gold flower on `#640f29` badge) |
| `dist/favicon.ico`          | Multi-size (`16/32/48`) ICO fallback                          |
| `dist/apple-touch-icon.png` | `180×180` PNG mobile home-screen icon                         |

## Stylesheets (`dist/css/`)

| File                   | Purpose                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `dist/css/main.css`    | Storefront layout, hero slideshow, petals, gallery, 3D studio, delivery section, footer |
| `dist/css/booking.css` | Full-screen booking modal, image zoom, accordions, cart modal, social icons             |

## JavaScript Modules (`dist/js/`)

| File                    | Purpose                                                                        |
| ----------------------- | ------------------------------------------------------------------------------ |
| `dist/js/catalog.js`    | Product catalogue, hero slide definitions, gallery looks, 3D studio config     |
| `dist/js/canvas3d.js`   | Procedural 3D garland renderer & drag/keyboard rotation                        |
| `dist/js/delivery.js`   | IST slot validation, WhatsApp URL builder, quote fetch client                  |
| `dist/js/storefront.js` | Storefront UI, lazy 3D studio observer, delivery & bouquet forms               |
| `dist/js/booking.js`    | Booking modal, zoom, quantity/subtotal, `sessionStorage` cart, related designs |
| `dist/js/main.js`       | Application bootstrap & `localStorage` saved-designs store                     |

## Brand & Social Assets (`dist/images/`)

| File                           | Dimensions | Purpose                                                 |
| ------------------------------ | ---------- | ------------------------------------------------------- |
| `dist/images/lavish-logo.webp` | `420×144`  | 3x Retina transparent gold brand logo (navbar & footer) |
| `dist/images/flower.png`       | `128×128`  | Gold flower crest in booking modal header               |
| `dist/images/facebook.svg`     | Vector     | Facebook icon link (`61597671862495`)                   |
| `dist/images/instagram.svg`    | Vector     | Instagram icon link (`lavishgarlands`)                  |

## Hero Banners (`dist/images/`, `1280×720` Progressive JPEG)

- `e86f4936fac7c4.jpeg` — Wedding florals (Hero slide 1 & LCP preload)
- `2c97afada215ed.jpeg` — Deepavali (Hero slide 2)
- `574dbce0836529.jpeg` — Bathukamma (Hero slide 3)
- `47347f61cad1d3.jpeg` — Ugadi (Hero slide 4)
- `8742f4b7dbb32d.jpeg` — Pelli poola dandalu (Hero slide 5)

## Featured Products (`dist/images/`, `600×600` WebP)

- `4b413844dfec63.webp` — Red Rose Lotus Garland (`₹2,499`)
- `9236e66b953ef9.webp` — Baby Pink Rose & Gypsy Garland (`₹2,199`)
- `b1f952101ef9be.webp` — Red Gold Special Garland (`₹2,199`)
- `963c68766c7d04.webp` — Daily Chamanti Garland (`₹249`)

## Occasion Edit Gallery (`dist/images/`, `621×621` Progressive JPEG)

- `aee400cd04aedf.jpeg` — `LG201` Ruby Jasmine
- `81842a02a6ae82.jpeg` — `LG202` Blush Garden
- `2232a9b288df6c.jpeg` — `LG203` Ivory Lotus
- `b53ebfcc4db19a.jpeg` — `LG204` Rose Royale
- `57be0bd559a75b.jpeg` — `LG205` Orchid Mist
- `17e87d7b8e9e5e.jpeg` — `LG206` Emerald Malli
- `6629b40c774c52.jpeg` — `LG207` Peach Whisper
- `12ac64fe8e0eaa.jpeg` — `LG208` Pink Lotus
- `193539347c431f.jpeg` — `LG209` Golden Marigold
- `9100e3976ac84c.jpeg` — `LG210` Saffron Rose
- `6675dd8bf2731f.jpeg` — `LG211` Chamanti Glow
- `5e60118d6e25d9.jpeg` — `LG212` Temple Sunrise
