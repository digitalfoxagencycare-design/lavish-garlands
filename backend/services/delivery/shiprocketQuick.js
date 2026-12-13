// Only use the contract's Quick courier ID. Never substitute a national carrier.
export function shiprocketQuick(e, send) {
  const root = 'https://apiv2.shiprocket.in/v1/external/';
  const courier = Number(e.SHIPROCKET_QUICK_COURIER_ID);
  const auth = async () => {
    const token =
      e.SHIPROCKET_TOKEN ||
      (
        await send(root + 'auth/login', {
          email: e.SHIPROCKET_EMAIL,
          password: e.SHIPROCKET_PASSWORD,
        })
      ).token;
    if (!token) throw Error('Authentication failed');
    return { Authorization: 'Bearer ' + token };
  };
  const weight = Number(e.PARCEL_WEIGHT_KG || 1);
  return {
    configured: !!(e.SHIPROCKET_TOKEN || e.SHIPROCKET_EMAIL || e.SHIPROCKET_PASSWORD),
    ready:
      !!(e.SHIPROCKET_TOKEN || (e.SHIPROCKET_EMAIL && e.SHIPROCKET_PASSWORD)) &&
      Number.isInteger(courier) &&
      courier > 0 &&
      !!e.SHIPROCKET_PICKUP_LOCATION,
    async quote({ pickup, drop, cod, o }) {
      const params = new URLSearchParams({
        pickup_postcode: pickup.pincode,
        delivery_postcode: drop.pincode,
        cod: cod ? '1' : '0',
        weight,
        declared_value: o.total,
        is_hyperlocal: 1,
      });
      const result = await send(
        root + 'courier/serviceability/?' + params,
        undefined,
        await auth(),
        'GET'
      );
      const q = result.data.available_courier_companies.find(
        (v) => Number(v.courier_company_id) === courier
      );
      return { fee: q.rate, pickupEta: q.pickup_eta_minutes, deliveryEta: q.delivery_eta_minutes };
    },
    async book({ o, drop, cod }) {
      const headers = await auth();
      const shipment = await send(
        root + 'orders/create/adhoc',
        {
          order_id: o.orderNumber,
          order_date: new Date(Date.now() + 19800000).toISOString().slice(0, 16).replace('T', ' '),
          pickup_location: e.SHIPROCKET_PICKUP_LOCATION,
          billing_customer_name: drop.name,
          billing_last_name: '',
          billing_address: drop.address,
          billing_city: drop.city,
          billing_pincode: drop.pincode,
          billing_state: 'Telangana',
          billing_country: 'India',
          billing_phone: drop.phone,
          billing_email: e.SHIPROCKET_BILLING_EMAIL || e.SHIPROCKET_EMAIL,
          shipping_is_billing: true,
          order_items: o.items.map((i) => ({
            name: i.name,
            sku: i.productId,
            units: i.qty,
            selling_price: i.price,
          })),
          payment_method: cod ? 'COD' : 'Prepaid',
          shipping_charges: o.deliveryFee,
          sub_total: o.subtotal,
          total_discount: o.discount,
          length: Number(e.PARCEL_LENGTH_CM || 30),
          breadth: Number(e.PARCEL_WIDTH_CM || 20),
          height: Number(e.PARCEL_HEIGHT_CM || 12),
          weight,
        },
        headers
      );
      if (!shipment.shipment_id) throw Error('Missing shipment');
      const response = await send(
        root + 'courier/assign/awb',
        { shipment_id: shipment.shipment_id, courier_id: courier },
        headers
      );
      const id = response.response?.data?.awb_code;
      if (!id) throw Error('Missing AWB');
      await send(
        root + 'courier/generate/pickup',
        { shipment_id: [shipment.shipment_id] },
        headers
      );
      return { id, url: 'https://shiprocket.co/tracking/' + encodeURIComponent(id) };
    },
  };
}
