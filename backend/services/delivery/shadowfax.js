export function shadowfax(e, send) {
  const host = e.SHADOWFAX_ORIGIN;
  const request = (path, data, method) =>
    send(host + path, data, { Authorization: 'Token ' + e.SHADOWFAX_API_KEY }, method);
  const point = (p) => ({
    city: p.city,
    contact_number: p.phone,
    name: p.name,
    address: p.address,
    latitude: p.lat,
    longitude: p.lng,
  });
  return {
    configured: !!e.SHADOWFAX_API_KEY,
    ready: !!e.SHADOWFAX_CLIENT_CODE && /^https:\/\/[a-z0-9.-]+\.shadowfax\.in$/.test(host),
    async quote({ pickup: p, drop: d, o, cod }) {
      if (![p.lat, p.lng, d.lat, d.lng].every(Number.isFinite)) throw Error('Coordinates required');
      const res = await request(
        '/api/v1/order-serviceability/',
        {
          pickup_latitude: String(p.lat),
          pickup_longitude: String(p.lng),
          drop_latitude: String(d.lat),
          drop_longitude: String(d.lng),
          paid: String(!cod),
          COID: o.orderNumber,
          stage_of_check: 'post_order',
          order_value: o.total,
        },
        'PUT'
      );
      const q = res.data || res;
      if (q.serviceable !== true) throw Error('Unavailable');
      return { fee: q.delivery_cost, pickupEta: q.pickup_eta, deliveryEta: q.drop_eta };
    },
    async book({ pickup, drop, o, cod }) {
      const res = await request('/api/v2/orders/', {
        client_code: e.SHADOWFAX_CLIENT_CODE,
        order_details: { order_value: o.total, paid: String(!cod), client_order_id: o.orderNumber },
        pickup_details: point(pickup),
        drop_details: point(drop),
        order_items: o.items.map((i) => ({
          id: i.productId,
          name: i.name,
          price: i.price,
          quantity: i.qty,
        })),
      });
      const data = res.data || res;
      return { id: data.sfx_order_id, url: data.track_url };
    },
  };
}
