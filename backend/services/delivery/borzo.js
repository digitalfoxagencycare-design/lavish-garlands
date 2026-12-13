export function borzo(e, send) {
  const request = async (action, { pickup, drop, o, cod }) => {
    const result = await send(
      'https://robot-in.borzodelivery.com/api/business/1.8/' + action,
      {
        type: 'standard',
        matter: 'Fresh flower garlands',
        total_weight_kg: Number(e.PARCEL_WEIGHT_KG || 1),
        vehicle_type_id: 8,
        points: [pickup, drop].map((p, index) => ({
          address: p.address,
          latitude: p.lat,
          longitude: p.lng,
          contact_person: { name: p.name, phone: '91' + p.phone },
          client_order_id: o.orderNumber,
          ...(cod && index ? { taking_amount: String(o.total) } : {}),
        })),
      },
      { 'X-DV-Auth-Token': e.BORZO_AUTH_TOKEN }
    );
    if (!result.is_successful) throw Error('Unavailable');
    return result.order;
  };
  return {
    configured: !!e.BORZO_AUTH_TOKEN,
    ready: true,
    async quote(ctx) {
      const q = await request('calculate-order', ctx);
      const eta = (i) =>
        q.points?.[i]?.required_start_datetime
          ? Math.max(
              0,
              Math.ceil((Date.parse(q.points[i].required_start_datetime) - Date.now()) / 60000)
            )
          : null;
      return { fee: q.payment_amount, pickupEta: eta(0), deliveryEta: eta(1) };
    },
    async book(ctx) {
      const ride = await request('create-order', ctx);
      return { id: ride.order_id, url: ride.points?.[1]?.tracking_url };
    },
  };
}
