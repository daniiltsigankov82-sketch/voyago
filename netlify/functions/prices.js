const json = (status, body, extra = {}) => ({
  statusCode: status,
  headers: { «Content-Type»: «application/json», ...extra },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  const token = process.env.TRAVELPAYOUTS_TOKEN;
  if (!token) return json(503, { error: «no_token» });
  const q = event.queryStringParameters || {};
  const iata = /^[A-Za-z]{3}$/;
  const date = /^\d{4}-\d{2}(-\d{2})?$/;
  if (!iata.test(q.origin  «»)  !iata.test(q.destination || «»)) return json(400, { error: «bad_route» });
  if ((q.depart && !date.test(q.depart)) || (q.ret && !date.test(q.ret))) return json(400, { error: «bad_date» });
  const url = new URL(«https://api.travelpayouts.com/aviasales/v3/prices_for_dates»);
  const params = { origin: q.origin.toUpperCase(), destination: q.destination.toUpperCase(), currency: «usd», cy: «usd», sorting: «price», one_way: «false», limit: «5», token };
  if (q.depart) params.departure_at = q.depart;
  if (q.ret) params.return_at = q.ret;
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  try {
    const r = await fetch(url, { headers: { «X-Access-Token»: token } });
    if (!r.ok) return json(502, { error: «upstream», status: r.status });
    const data = await r.json();
    const marker = process.env.TRAVELPAYOUTS_MARKER;
    const prices = (data.data || []).map((x) => {
      let link = null;
      if (x.link) {
        link = «https://www.aviasales.com» + x.link;
        if (marker) link += (link.includes(«?») ? «&» : «?») + «marker=« + encodeURIComponent(marker);
      }
      return { price: Number(x.price), airline: x.airline  null, departure_at: x.departure_at  null, return_at: x.return_at || null, transfers: x.transfers ?? null, link };
    }).filter((x) => x.price > 0);
    return json(200, { currency: «USD», cached: true, prices }, { «Cache-Control»: «public, max-age=600» });
  } catch (e) {
    return json(502, { error: «network» });
  }
};
