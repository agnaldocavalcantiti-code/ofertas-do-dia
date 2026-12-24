const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fetchShopee } = require('../src/shopee');
const { fetchAliexpress } = require('../src/aliexpress');
const { loadManualOffers } = require('../src/manual');

function mockFetch(t, response) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, init });
    return { ok: response.ok ?? true, status: response.status ?? 200, json: async () => response.body };
  });
  return calls;
}

const keywords = [{ keyword: 'fone', category: 'Eletrônicos' }];

test('fetchShopee envia assinatura e converte os produtos', async (t) => {
  const calls = mockFetch(t, {
    body: { data: { productOfferV2: { nodes: [
      { itemId: 1, productName: 'Fone', priceMin: '50', priceDiscountRate: 50, offerLink: 'https://s.shopee.com.br/a' },
      { itemId: 2, productName: 'Sem link', priceMin: '10' },
    ] } } },
  });
  const offers = await fetchShopee({ appId: 'id', secret: 's', keywords });
  assert.equal(offers.length, 1);
  assert.match(calls[0].init.headers.Authorization, /^SHA256 Credential=id, Timestamp=\d+, Signature=[0-9a-f]{64}$/);
});

test('fetchShopee lança erro em HTTP ou GraphQL com falha', async (t) => {
  mockFetch(t, { ok: false, status: 401 });
  await assert.rejects(fetchShopee({ appId: 'id', secret: 's', keywords }), /HTTP 401/);
  t.mock.restoreAll();
  mockFetch(t, { body: { errors: [{ message: 'Invalid Signature' }] } });
  await assert.rejects(fetchShopee({ appId: 'id', secret: 's', keywords }), /Invalid Signature/);
});

function mockShopeeSequence(t, bodies) {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    const body = bodies[Math.min(calls, bodies.length - 1)];
    calls += 1;
    return { ok: true, status: 200, json: async () => body };
  });
  return () => calls;
}

const systemError = { errors: [{ message: 'error [10000]: System Error', extensions: { code: 10000 } }] };
const shopeeOk = { data: { productOfferV2: { nodes: [
  { itemId: 1, productName: 'Fone', priceMin: '50', offerLink: 'https://s.shopee.com.br/a' },
] } } };

test('fetchShopee tenta de novo quando a Shopee dá erro interno', async (t) => {
  const calls = mockShopeeSequence(t, [systemError, shopeeOk]);
  const offers = await fetchShopee({ appId: 'id', secret: 's', keywords, retryDelaysMs: [0, 0] });
  assert.equal(offers.length, 1);
  assert.equal(calls(), 2);
});

test('fetchShopee mantém as outras palavras quando uma continua falhando', async (t) => {
  mockShopeeSequence(t, [systemError, systemError, shopeeOk]);
  t.mock.method(console, 'warn', () => {});
  const two = [...keywords, { keyword: 'fone sem fio', category: 'Eletrônicos' }];
  const offers = await fetchShopee({ appId: 'id', secret: 's', keywords: two, retryDelaysMs: [0] });
  assert.deepEqual(offers.map((o) => o.category), ['Eletrônicos']);
});

test('fetchShopee desiste se as primeiras palavras falharem e não repete chave recusada', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const many = Array.from({ length: 10 }, () => keywords[0]);
  const down = mockShopeeSequence(t, [systemError]);
  await assert.rejects(fetchShopee({ appId: 'id', secret: 's', keywords: many, retryDelaysMs: [0] }), /10000/);
  assert.equal(down(), 6);
  const denied = mockShopeeSequence(t, [{ errors: [{ message: 'error [10020]: Invalid Signature', extensions: { code: 10020 } }] }]);
  await assert.rejects(fetchShopee({ appId: 'id', secret: 's', keywords: many, retryDelaysMs: [0] }), /10020/);
  assert.equal(denied(), 1);
});

test('fetchAliexpress envia tracking ID e converte os produtos', async (t) => {
  const calls = mockFetch(t, {
    body: { aliexpress_affiliate_hotproduct_query_response: { resp_result: { result: { products: { product: [
      { product_id: 1, product_title: 'Relógio', target_sale_price: '20', target_original_price: '40', promotion_link: 'https://s.click.aliexpress.com/e/_x' },
    ] } } } } },
  });
  const offers = await fetchAliexpress({ appKey: 'k', secret: 's', trackingId: 'meu_id', keywords });
  assert.equal(offers[0].discount, 50);
  const sent = calls[0].init.body;
  assert.equal(sent.get('tracking_id'), 'meu_id');
  assert.match(sent.get('sign'), /^[0-9A-F]{64}$/);
});

test('fetchAliexpress lança erro quando a API responde com erro', async (t) => {
  mockFetch(t, { body: { error_response: { msg: 'Invalid app key' } } });
  await assert.rejects(fetchAliexpress({ appKey: 'k', secret: 's', trackingId: 't', keywords }), /Invalid app key/);
  t.mock.restoreAll();
  mockFetch(t, { ok: false, status: 500 });
  await assert.rejects(fetchAliexpress({ appKey: 'k', secret: 's', trackingId: 't', keywords }), /HTTP 500/);
});

test('loadManualOffers ignora ofertas vencidas e inválidas', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ofertas-')), 'manual.json');
  fs.writeFileSync(file, JSON.stringify([
    { id: 'a', title: 'Válida', store: 'Amazon', price: 10, link: 'https://amzn.to/x' },
    { id: 'b', title: 'Vencida', store: 'Amazon', price: 10, link: 'https://amzn.to/y', expiresAt: '2000-01-01' },
    { id: 'c', title: 'Sem link', store: 'Amazon', price: 10 },
  ]));
  assert.deepEqual(loadManualOffers(file).map((o) => o.id), ['Amazon:a']);
  assert.deepEqual(loadManualOffers(path.join(path.dirname(file), 'nao-existe.json')), []);
  fs.writeFileSync(file, '{}');
  assert.throws(() => loadManualOffers(file), /precisa ser uma lista/);
});

test('shopeeCategory: categoria pelo título e descarta o que não tem relação com a busca', () => {
  const { shopeeCategory } = require('../src/shopee');
  assert.equal(shopeeCategory('Mini Triturador Elétrico - Processador de Alimentos', 'processador', 'Informática'), 'Casa');
  assert.equal(shopeeCategory('300 Folhas Notas Adesivas Bookmarks', 'notebook', 'Informática'), null);
  assert.equal(shopeeCategory('Mochila Executiva Notebook', 'notebook', 'Informática'), 'Moda');
  assert.equal(shopeeCategory('Processador AMD Ryzen 5 5500', 'processador', 'Informática'), 'Informática');
  assert.equal(shopeeCategory('Base Blocos de Montar Placa Clássica', 'placa mãe', 'Informática'), 'Infantil');
  assert.equal(shopeeCategory('Organizador de gaveta', 'organizador', 'Casa'), 'Casa'); // título sem categoria: usa a da busca
  assert.equal(shopeeCategory('Insulfilm Película fume', 'organizador', 'Casa'), null);
});
