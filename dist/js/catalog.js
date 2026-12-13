export const BRAND = {
  name: 'Lavish Garlands',
  whatsappNumber: '919133886666',
  facebookUrl: 'https://www.facebook.com/people/Lavish-Garlands/61597671862495/',
  instagramUrl: 'https://www.instagram.com/lavishgarlands/reposts/?hl=en',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Lavish+Garlands+Ghatkesar+Hyderabad+501301',
  shopUrl: 'https://lavishgarlands.lentlosites.com/shop',
};

export const HERO_SLIDES = [
  {
    tag: 'Wedding florals',
    headingLine1: 'Two hearts.',
    headingLine2: 'One garland.',
    summary: 'Fresh wedding garlands, handcrafted in Ghatkesar to complement your wedding colours.',
    ctaLabel: 'Shop garlands',
    ctaHref: '#shop',
    lookFilter: 0,
    image: 'images/e86f4936fac7c4.jpeg',
  },
  {
    tag: 'Deepavali',
    headingLine1: 'Petals &',
    headingLine2: 'lamplight.',
    summary:
      'Welcome the festival of lights with marigolds, lotus blooms and the glow of brass lamps.',
    ctaLabel: 'Festive designs',
    ctaHref: '#gallery',
    lookFilter: 2,
    image: 'images/2c97afada215ed.jpeg',
  },
  {
    tag: 'Bathukamma',
    headingLine1: 'Colours of',
    headingLine2: 'Telangana.',
    summary: 'Celebrate Bathukamma with layers of seasonal flowers in saffron, pink and gold.',
    ctaLabel: 'Festive designs',
    ctaHref: '#gallery',
    lookFilter: 2,
    image: 'images/574dbce0836529.jpeg',
  },
  {
    tag: 'Ugadi',
    headingLine1: 'A fresh',
    headingLine2: 'beginning.',
    summary: 'Frame your doorway with mango leaves and bright marigolds for the Telugu New Year.',
    ctaLabel: 'Festive designs',
    ctaHref: '#gallery',
    lookFilter: 2,
    image: 'images/47347f61cad1d3.jpeg',
  },
  {
    tag: 'Pelli poola dandalu',
    headingLine1: 'Blush in',
    headingLine2: 'bloom.',
    summary: 'Delicate rosebuds and soft jasmine for your engagement or wedding ceremony.',
    ctaLabel: 'Wedding pairs',
    ctaHref: '#gallery',
    lookFilter: 1,
    image: 'images/8742f4b7dbb32d.jpeg',
  },
];

export const FEATURED_PRODUCTS = [
  {
    id: 0,
    name: 'Red Rose Lotus Garland',
    price: 2499,
    image: 'images/4b413844dfec63.webp',
    shopSlug: 'pink-royal',
    festival: false,
    description: 'Red roses with lotus accents for the garland exchange.',
  },
  {
    id: 1,
    name: 'Baby Pink Rose & Gypsy Garland',
    price: 2199,
    image: 'images/9236e66b953ef9.webp',
    shopSlug: 'pink-baby-rose-gypsy-garland',
    festival: false,
    description: 'Soft pink roses and fine gypsy flowers for a delicate wedding palette.',
  },
  {
    id: 2,
    name: 'Red Gold Special Garland',
    price: 2199,
    image: 'images/b1f952101ef9be.webp',
    shopSlug: 'ruby-royale-gold-edition',
    festival: false,
    description: 'Red flowers with gold accents for a traditional ceremony.',
  },
  {
    id: 3,
    name: 'Daily Chamanti Garland',
    price: 249,
    image: 'images/963c68766c7d04.webp',
    shopSlug: 'daily-chamanti-garland',
    festival: true,
    description: 'Chamanti flowers for daily worship and festive occasions.',
  },
];

export const GALLERY_LOOKS = [
  {
    id: 4,
    code: 'LG201',
    name: 'Ruby Jasmine',
    image: 'images/aee400cd04aedf.jpeg',
    festival: false,
  },
  {
    id: 5,
    code: 'LG202',
    name: 'Blush Garden',
    image: 'images/81842a02a6ae82.jpeg',
    festival: false,
  },
  {
    id: 6,
    code: 'LG203',
    name: 'Ivory Lotus',
    image: 'images/2232a9b288df6c.jpeg',
    festival: false,
  },
  {
    id: 7,
    code: 'LG204',
    name: 'Rose Royale',
    image: 'images/b53ebfcc4db19a.jpeg',
    festival: false,
  },
  {
    id: 8,
    code: 'LG205',
    name: 'Orchid Mist',
    image: 'images/57be0bd559a75b.jpeg',
    festival: false,
  },
  {
    id: 9,
    code: 'LG206',
    name: 'Emerald Malli',
    image: 'images/17e87d7b8e9e5e.jpeg',
    festival: false,
  },
  {
    id: 10,
    code: 'LG207',
    name: 'Peach Whisper',
    image: 'images/6629b40c774c52.jpeg',
    festival: false,
  },
  {
    id: 11,
    code: 'LG208',
    name: 'Pink Lotus',
    image: 'images/12ac64fe8e0eaa.jpeg',
    festival: false,
  },
  {
    id: 12,
    code: 'LG209',
    name: 'Golden Marigold',
    image: 'images/193539347c431f.jpeg',
    festival: true,
  },
  {
    id: 13,
    code: 'LG210',
    name: 'Saffron Rose',
    image: 'images/9100e3976ac84c.jpeg',
    festival: true,
  },
  {
    id: 14,
    code: 'LG211',
    name: 'Chamanti Glow',
    image: 'images/6675dd8bf2731f.jpeg',
    festival: true,
  },
  {
    id: 15,
    code: 'LG212',
    name: 'Temple Sunrise',
    image: 'images/5e60118d6e25d9.jpeg',
    festival: true,
  },
];

export const CATALOGUE = [
  ...FEATURED_PRODUCTS,
  ...GALLERY_LOOKS.map((look) => ({
    ...look,
    name: `${look.name} · ${look.code}`,
    description:
      'A design reference for a custom arrangement. Request a quote for your preferred colours, flowers and length.',
  })),
];

export const BOUQUET_COLLECTIONS = [
  [5, 8, 10, 11],
  [0, 1, 2, 6],
  [12, 13, 14, 15],
];

export const FEATURED_PICK_IDS = [1, 0, 2, 3, 5, 7, 8, 10];

export const STUDIO_TONES = [
  'Ruby',
  'Blush',
  'Marigold',
  'Orchid',
  'Coral',
  'Emerald',
  'Wine',
  'Saffron',
];

export const STUDIO_COLORS = [
  '#b20928',
  '#ed88a6',
  '#ffad0a',
  '#9d469e',
  '#f06549',
  '#296847',
  '#791438',
  '#ff6600',
];

export const STUDIO_HUES = [351, 338, 42, 289, 12, 146, 345, 25];

export const STUDIO_STYLES = [
  'Temple bands',
  'Pearl drops',
  'Double strands',
  'Ombré',
  'Royal tassels',
];

export function formatCurrencyInr(amountInr) {
  return `₹${amountInr.toLocaleString('en-IN')}`;
}

export function getStudioDesignName(designIndex) {
  return `${STUDIO_TONES[Math.floor(designIndex / 5)]} ${STUDIO_STYLES[designIndex % 5]}`;
}
