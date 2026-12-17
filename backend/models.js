import mongoose from 'mongoose';
export const slots = ['Morning 6-9 AM', 'Midday 9 AM-1 PM', 'Afternoon 1-5 PM', 'Evening 5-9 PM'];
export const steps = ['placed', 'confirmed', 'crafting', 'out_for_delivery', 'delivered'];
const { Schema } = mongoose;
const str = { type: String, required: true },
  number = { type: Number, min: 0, required: true },
  ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });
const active = { type: Boolean, default: true },
  choice = (values) => ({ ...str, enum: values });
const address = new Schema(
  {
    label: String,
    line1: str,
    landmark: String,
    area: str,
    city: str,
    pincode: { ...str, match: /^\d{6}$/ },
    lat: { type: Number, min: -90, max: 90 },
    lng: { type: Number, min: -180, max: 180 },
  },
  { _id: false }
);
const defs = {
  User: {
    name: str,
    phone: { ...str, unique: true, match: /^[6-9]\d{9}$/ },
    email: String,
    passwordHash: str,
    pinHash: String,
    role: choice(['admin', 'customer']),
    addresses: [address],
    isActive: active,
  },
  Customer: {
    name: str,
    phone: { ...str, unique: true, match: /^[6-9]\d{9}$/ },
    addresses: [address],
  },
  Product: {
    name: str,
    slug: { ...str, unique: true },
    category: str,
    price: number,
    mrp: number,
    description: str,
    images: [String],
    isFeatured: Boolean,
    isActive: active,
    leadTimeHours: number,
    freshnessNote: String,
    tags: [String],
    stockQty: { ...number, default: 50 },
    lowStockThreshold: { ...number, default: 5 },
    trackStock: { type: Boolean, default: true },
    // Optional sellable options (e.g. "3 ft", "Pair"), each with its own explicit price.
    variants: [
      {
        _id: false,
        sku: { ...str, match: /^[A-Z0-9-]{1,40}$/ },
        label: str,
        price: { ...number, min: 1 },
        isActive: { type: Boolean, default: true },
      },
    ],
  },
  Order: {
    source: { ...choice(['online', 'whatsapp', 'walkin']), default: 'online' },
    paymentMethod: { ...choice(['razorpay', 'upi', 'cash', 'bank_transfer']), default: 'razorpay' },
    customNotes: String,
    failedPaymentId: String,
    stockRestored: Boolean,
    orderNumber: { ...str, unique: true },
    customerModel: { ...choice(['Customer', 'User']), default: 'User' },
    customerId: { type: Schema.Types.ObjectId, refPath: 'customerModel', required: true },
    customerName: str,
    customerPhone: str,
    items: [
      {
        _id: false,
        productId: ref('Product'),
        name: str,
        price: number,
        qty: { ...number, min: 1 },
        customNote: String,
        stockDeducted: Boolean,
        variantSku: String,
        variantLabel: String,
      },
    ],
    deliveryAddress: { type: address, required: true },
    deliveryDate: str,
    deliverySlot: choice(slots),
    subtotal: number,
    deliveryFee: number,
    discount: number,
    total: number,
    paymentMode: choice(['RAZORPAY', 'COD']),
    paymentStatus: choice(['pending', 'advance_paid', 'paid', 'refunded']),
    // 'advance': only advanceAmount is charged online; balanceDue is collected later.
    paymentPlan: { type: String, enum: ['full', 'advance'] },
    advanceAmount: { type: Number, min: 0 },
    balanceDue: { type: Number, min: 0 },
    balanceCollected: { type: Number, min: 0 },
    balanceMethod: String,
    balanceCollectedAt: Date,
    gatewayMode: String,
    paymentPending: Boolean,
    refundState: String,
    refundId: String,
    dispatchPending: Boolean,
    dispatchActor: Schema.Types.ObjectId,
    courierMode: String,
    courierTrackingUrl: String,
    courierStatus: String,
    riderName: String,
    riderPhone: String,
    deliveryNotes: String,
    courierHistory: [{ _id: false, status: str, at: Date }],
    razorpayOrderId: String,
    razorpayPaymentId: String,
    orderStatus: choice([...steps, 'cancelled']),
    courierPartner: String,
    courierTrackingId: String,
    statusHistory: [{ _id: false, status: str, at: Date, actor: ref('User') }],
    requestKey: str,
    fingerprint: str,
  },
  FlowerInventoryItem: {
    name: { ...str, unique: true },
    unit: choice(['kg', 'bunches', 'pcs']),
    currentQty: number,
    minQty: number,
    lastUpdated: { type: Date, default: Date.now },
  },
  StockMovement: {
    itemId: ref('FlowerInventoryItem'),
    type: choice(['in', 'used', 'wastage']),
    qty: number,
    afterQty: number,
    notes: String,
    actor: ref('User'),
  },
  Vendor: {
    name: str,
    phone: { ...str, match: /^[6-9]\d{9}$/ },
    category: str,
    notes: String,
    active,
  },
  VendorPurchase: {
    vendorId: ref('Vendor'),
    date: str,
    itemsSummary: str,
    totalAmount: number,
    paidAmount: number,
    balanceDue: number,
    paymentMode: str,
    notes: String,
    payments: [
      { _id: false, amount: number, mode: str, at: Date, actor: ref('User'), key: String },
    ],
  },
  StoreSettings: {
    key: { ...str, unique: true },
    pickupAddress: str,
    pincodes: [String],
    freeDeliveryThreshold: number,
    deliveryFee: number,
    whatsapp: str,
    deliverySlots: [{ type: String, enum: slots }],
    categories: [String],
    // Optional zone pricing. A PIN outside every zone uses the flat deliveryFee.
    zones: [
      {
        _id: false,
        name: str,
        fee: number,
        pincodes: [String],
      },
    ],
    // Latest IST time (HH:MM) a same-day order is accepted. Empty disables the cutoff.
    sameDayCutoff: String,
    // IST dates (YYYY-MM-DD) with no deliveries, e.g. florist holidays.
    blockedDates: [String],
    advancePaymentEnabled: Boolean,
    // Whole percent of the order total charged online for an advance payment.
    advancePercent: { type: Number, min: 10, max: 90 },
    // Orders below this total (INR) cannot use advance payment.
    advanceMinOrder: { type: Number, min: 0 },
  },
  Audit: {
    actorId: Schema.Types.ObjectId,
    action: str,
    subject: String,
    detail: Schema.Types.Mixed,
  },
  Photo: { content: str },
};
export function makeModels(connection) {
  return Object.fromEntries(
    Object.entries(defs).map(([k, v]) => {
      const s = new Schema(v, { timestamps: true, versionKey: false, strict: 'throw' });
      if (k === 'Order') {
        for (const field of ['razorpayOrderId', 'razorpayPaymentId'])
          s.index({ [field]: 1 }, { unique: true, sparse: true });
        s.index(
          { courierPartner: 1, courierTrackingId: 1 },
          { unique: true, partialFilterExpression: { courierTrackingId: { $gt: '' } } }
        );
        s.index({ customerId: 1, requestKey: 1 }, { unique: true });
        s.index({ orderStatus: 1, createdAt: -1 });
      }
      return [k, connection.model(k, s)];
    })
  );
}
