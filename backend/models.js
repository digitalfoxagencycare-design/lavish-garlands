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
  },
  Order: {
    orderNumber: { ...str, unique: true },
    customerId: ref('User'),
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
    paymentStatus: choice(['pending', 'paid', 'failed', 'refunded']),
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
  StoreSettings: {
    key: { ...str, unique: true },
    pickupAddress: str,
    pincodes: [String],
    freeDeliveryThreshold: number,
    deliveryFee: number,
    whatsapp: str,
    deliverySlots: [{ type: String, enum: slots }],
    categories: [String],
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
