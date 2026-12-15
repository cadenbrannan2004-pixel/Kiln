import { assert, assertEquals, assertStringIncludes } from '@std/assert';

import { makeHandler } from './handler.ts';

const KEY = 'usda-test-key-123';
const GOOD = 'good.jwt';

type Call = { url: string; headers: Record<string, string> };
function setup(respond: (url: string, signal?: AbortSignal) => Response | Promise<Response> = () => Response.json({ ok: true })) {
  const calls: Call[] = [];
  const logs: string[] = [];
  const fetch = ((input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), headers: Object.fromEntries(new Headers(init?.headers)) });
    return Promise.resolve(respond(String(input), init?.signal ?? undefined));
  }) as typeof globalThis.fetch;
  const handler = makeHandler({ fetch, usdaKey: KEY, verifyUser: (jwt) => Promise.resolve(jwt === GOOD), timeoutMs: 50 });
  const origError = console.error;
  console.error = (...a: unknown[]) => logs.push(a.join(' '));
  const req = (path: string, init: RequestInit = {}, token: string | null = GOOD) =>
    handler(
      new Request(`http://localhost/food-search${path}`, {
        ...init,
        headers: token === null ? {} : { Authorization: `Bearer ${token}` },
      }),
    );
  return { calls, logs, req, restore: () => (console.error = origError) };
}

function assertCors(res: Response) {
  assertEquals(res.headers.get('Access-Control-Allow-Origin'), '*');
  assertEquals(res.headers.get('Access-Control-Allow-Headers'), 'authorization, x-client-info, apikey, content-type');
  assertEquals(res.headers.get('Access-Control-Allow-Methods'), 'GET, OPTIONS');
}

Deno.test('OPTIONS → 204 with CORS, no auth check', async () => {
  const t = setup();
  const res = await t.req('', { method: 'OPTIONS' }, null);
  assertEquals(res.status, 204);
  assertCors(res);
  assertEquals(t.calls.length, 0);
  t.restore();
});

Deno.test('missing, garbage or rejected bearer → 401 with CORS and no upstream call', async () => {
  const t = setup();
  for (const token of [null, '', 'garbage', 'expired.jwt']) {
    const res = await t.req('?q=chicken', {}, token);
    assertEquals(res.status, 401);
    assertCors(res);
    await res.body?.cancel();
  }
  assertEquals(t.calls.length, 0);
  t.restore();
});

Deno.test('a verifier that throws counts as unauthorized', async () => {
  const handler = makeHandler({ fetch: globalThis.fetch, usdaKey: KEY, verifyUser: () => Promise.reject(new Error('jwks down')) });
  const res = await handler(new Request('http://localhost/?q=chicken', { headers: { Authorization: `Bearer ${GOOD}` } }));
  assertEquals(res.status, 401);
  await res.body?.cancel();
});

Deno.test('bad params → 400; other methods → 405', async () => {
  const t = setup();
  for (const path of ['', '?q=a', `?q=${'a'.repeat(101)}`, '?q=%20%20a%20%20', '?barcode=12ab', '?barcode=1234567', '?barcode=123456789012345', '?q=milk&barcode=12345678']) {
    const res = await t.req(path);
    assertEquals(res.status, 400, path);
    assertCors(res);
    await res.body?.cancel();
  }
  const post = await t.req('?q=milk', { method: 'POST' });
  assertEquals(post.status, 405);
  assertCors(post);
  await post.body?.cancel();
  assertEquals(t.calls.length, 0);
  t.restore();
});

Deno.test('?q= calls both upstreams in parallel with the right URLs; the key is only in the USDA header', async () => {
  const t = setup((url) => Response.json({ from: new URL(url).host }));
  const res = await t.req(`?q=${encodeURIComponent('  chicken breast ')}`);
  assertEquals(res.status, 200);
  assertCors(res);
  assertEquals(await res.json(), { usda: { from: 'api.nal.usda.gov' }, off: { from: 'search.openfoodfacts.org' } });

  const usda = new URL(t.calls[0]!.url);
  assertEquals(usda.origin + usda.pathname, 'https://api.nal.usda.gov/fdc/v1/foods/search');
  assertEquals(Object.fromEntries(usda.searchParams), { query: 'chicken breast', dataType: 'Foundation,SR Legacy', pageSize: '50' });
  assertEquals(t.calls[0]!.headers['x-api-key'], KEY);

  const off = new URL(t.calls[1]!.url);
  assertEquals(off.origin + off.pathname, 'https://search.openfoodfacts.org/search');
  assertEquals(Object.fromEntries(off.searchParams), {
    q: 'chicken breast',
    page_size: '25',
    sort_by: '-popularity_key',
    fields: 'code,product_name,brands,nutriments,serving_quantity',
  });
  assertStringIncludes(t.calls[1]!.headers['user-agent']!, 'Kiln/');
  assert(!JSON.stringify(t.calls).replace(`"x-api-key":"${KEY}"`, '').includes(KEY), 'key leaked outside the USDA header');
  t.restore();
});

Deno.test('one failing upstream gives null for it, not a 500', async () => {
  const t = setup((url) => (url.includes('nal.usda.gov') ? new Response('boom', { status: 500 }) : Response.json({ hits: [] })));
  const res = await t.req('?q=chicken');
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { usda: null, off: { hits: [] } });
  assertEquals(t.logs, ['food-search: api.nal.usda.gov returned 500']);
  t.restore();
});

Deno.test('a thrown or timed-out upstream never leaks the key into the response or logs', async () => {
  const t = setup((url, signal) =>
    url.includes('nal.usda.gov')
      ? Promise.reject(new Error(`connect failed for ${url} key=${KEY}`))
      : new Promise<Response>((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason))), // hangs until the 50 ms timeout
  );
  const res = await t.req('?q=chicken');
  assertEquals(res.status, 200);
  const body = await res.text();
  assertEquals(JSON.parse(body), { usda: null, off: null });
  assert(!body.includes(KEY));
  assert(!t.logs.join('\n').includes(KEY), t.logs.join('\n'));
  assertEquals(t.logs, ['food-search: api.nal.usda.gov failed (Error)', 'food-search: search.openfoodfacts.org failed (TimeoutError)']);
  t.restore();
});

Deno.test('?barcode= → OFF product; unknown barcode (404) passes through; upstream failure → 502', async () => {
  const product = { status: 1, product: { code: '3017624010701' } };
  const t = setup((url) =>
    url.includes('/3017624010701') ? Response.json(product)
    : url.includes('/3017624010799') ? Response.json({ status: 0, status_verbose: 'product not found' }, { status: 404 })
    : new Response('down', { status: 503 }),
  );
  const found = await t.req('?barcode=3017624010701');
  assertEquals(await found.json(), { off: product });
  assertEquals(t.calls[0]!.url, 'https://world.openfoodfacts.org/api/v2/product/3017624010701?fields=code,product_name,brands,nutriments,serving_quantity');
  assertEquals(t.calls[0]!.headers['x-api-key'], undefined);

  const missing = await t.req('?barcode=3017624010799');
  assertEquals(missing.status, 200);
  assertEquals(await missing.json(), { off: { status: 0, status_verbose: 'product not found' } });

  const down = await t.req('?barcode=12345678');
  assertEquals(down.status, 502);
  assertCors(down);
  await down.body?.cancel();
  t.restore();
});
