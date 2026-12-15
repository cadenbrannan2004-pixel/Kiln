// food-search: proxies USDA FoodData Central and Open Food Facts for signed-in users.
// Returns the raw upstream JSON; the app normalizes it with @kiln/core's zod parsers.
// The USDA key travels only in a request header, so no URL, response, error or log line can carry it.

export type Deps = {
  fetch: typeof fetch;
  /** True when the bearer token is a valid, unexpired user JWT. */
  verifyUser: (jwt: string) => Promise<boolean>;
  usdaKey: string;
  timeoutMs?: number;
};

const CORS = {
  'Access-Control-Allow-Origin': '*', // safe: auth is a bearer token, never a cookie
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
const USER_AGENT = 'Kiln/1.0 (+https://kilnfit.online)'; // OFF asks every client to identify itself
const OFF_FIELDS = 'code,product_name,brands,nutriments,serving_quantity';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

export function makeHandler({ fetch, verifyUser, usdaKey, timeoutMs = 8000 }: Deps) {
  /** Upstream JSON, or null on any failure. Logs the host and status only. `okStatuses` also counts as success. */
  async function get(url: string, headers: Record<string, string>, okStatuses: number[] = []): Promise<unknown> {
    const host = new URL(url).host;
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      if (!res.ok && !okStatuses.includes(res.status)) {
        console.error(`food-search: ${host} returned ${res.status}`);
        return null;
      }
      return await res.json();
    } catch (e) {
      console.error(`food-search: ${host} failed (${e instanceof Error ? e.name : 'error'})`);
      return null;
    }
  }

  const usda = (q: string) =>
    get(
      `https://api.nal.usda.gov/fdc/v1/foods/search?${new URLSearchParams({ query: q, dataType: 'Foundation,SR Legacy', pageSize: '50' })}`,
      { 'X-Api-Key': usdaKey },
    );
  // Most-scanned products first (`-` = descending); the app ranks the page by relevance afterwards.
  const offSearch = (q: string) =>
    get(`https://search.openfoodfacts.org/search?${new URLSearchParams({ q, page_size: '25', sort_by: '-popularity_key', fields: OFF_FIELDS })}`, {
      'User-Agent': USER_AGENT,
    });
  // OFF answers an unknown barcode with 404 + `{ status: 0 }`: that's an answer, not a failure.
  const offProduct = (code: string) =>
    get(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${OFF_FIELDS}`, { 'User-Agent': USER_AGENT }, [404]);

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'GET') return json(405, { error: 'method not allowed' });

    const jwt = req.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    if (!jwt || !(await verifyUser(jwt).catch(() => false))) return json(401, { error: 'unauthorized' });

    const params = new URL(req.url).searchParams;
    const q = params.get('q')?.trim();
    const barcode = params.get('barcode');
    if (q !== undefined && barcode === null && q.length >= 2 && q.length <= 100) {
      const [usdaRes, offRes] = await Promise.all([usda(q), offSearch(q)]);
      return json(200, { usda: usdaRes, off: offRes });
    }
    if (barcode !== null && q === undefined && /^\d{8,14}$/.test(barcode)) {
      const off = await offProduct(barcode);
      return off === null ? json(502, { error: 'upstream unavailable' }) : json(200, { off });
    }
    return json(400, { error: 'expected ?q= (2-100 chars) or ?barcode= (8-14 digits)' });
  };
}
