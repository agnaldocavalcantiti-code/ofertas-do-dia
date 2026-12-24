const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { createOffer, mergeOffers } = require('../src/offer');
const { shopeeAuthHeader, mapShopeeNode } = require('../src/shopee');
const { aliexpressSign, mapAliexpressProduct } = require('../src/aliexpress');
const { buildSources } = require('../src/index');

const base = { id: '1', title: 'Fone', store: 'Shopee', price: 50, link: 'https://s.shopee.com.br/abc' };

test('createOffer calcula o desconto a partir do preço original', () => {
  const offer = createOffer({ ...base, originalPrice: 100 });
  assert.equal(offer.discount, 50);
  assert.equal(offer.id, 'Shopee:1');
});

test('createOffer rejeita link inválido, preço zero e campos faltando', () => {
  assert.equal(createOffer({ ...base, link: 'javascript:alert(1)' }), null);
  assert.equal(createOffer({ ...base, price: 0 }), null);
  assert.equal(createOffer({ ...base, title: '' }), null);
});

test('createOffer ignora preço original menor que o preço atual', () => {
  const offer = createOffer({ ...base, originalPrice: 40 });
  assert.equal(offer.originalPrice, null);
  assert.equal(offer.discount, 0);
});

test('createOffer descarta avaliação zerada ou fora de 0–5', () => {
  assert.equal(createOffer({ ...base, rating: 0 }).rating, null);
  assert.equal(createOffer({ ...base, rating: 9 }).rating, null);
  assert.equal(createOffer({ ...base, rating: 4.7 }).rating, 4.7);
});

test('mergeOffers remove duplicadas e ordena pelo maior desconto', () => {
  const a = createOffer({ ...base, id: 'a', originalPrice: 60 });
  const b = createOffer({ ...base, id: 'b', originalPrice: 200 });
  const merged = mergeOffers([[a, b], [a]]);
  assert.deepEqual(merged.map((o) => o.id), ['Shopee:b', 'Shopee:a']);
});

test('mergeOffers mantém as ofertas manuais mesmo com desconto menor que as das lojas', () => {
  const manual = createOffer({ ...base, id: 'm', store: 'Mercado Livre' });
  const shopee = [60, 80, 100].map((originalPrice) => createOffer({ ...base, id: originalPrice, originalPrice }));
  const merged = mergeOffers([shopee], { guaranteed: [manual], limit: 3 });
  assert.deepEqual(merged.map((o) => o.id), ['Shopee:100', 'Shopee:80', 'Mercado Livre:m']);
});

test('mergeOffers respeita o limite e não repete oferta manual que também veio da loja', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => createOffer({ ...base, id }));
  assert.deepEqual(mergeOffers([[a, c]], { guaranteed: [a, b], limit: 3 }).map((o) => o.id), ['Shopee:a', 'Shopee:b', 'Shopee:c']);
  assert.equal(mergeOffers([[c]], { guaranteed: [a, b], limit: 1 }).length, 1);
});

test('buildSources garante vaga só para as ofertas manuais', () => {
  const sources = buildSources({ SHOPEE_APP_ID: 'a', SHOPEE_SECRET: 'b' }, []);
  assert.deepEqual(sources.filter((s) => s.guaranteed).map((s) => s.name), ['Manuais']);
});

test('shopeeAuthHeader assina appId+timestamp+payload+secret com SHA256', () => {
  const expected = crypto.createHash('sha256').update('123' + '1700' + '{}' + 'sec').digest('hex');
  assert.equal(
    shopeeAuthHeader('123', 'sec', '{}', 1700),
    `SHA256 Credential=123, Timestamp=1700, Signature=${expected}`,
  );
});

test('mapShopeeNode reconstrói o preço original pela taxa de desconto', () => {
  const offer = mapShopeeNode(
    { itemId: 9, productName: 'X', priceMin: '75', priceDiscountRate: 25, offerLink: 'https://s.shopee.com.br/x' },
    'Casa',
  );
  assert.equal(offer.originalPrice, 100);
  assert.equal(offer.discount, 25);
  assert.equal(offer.category, 'Casa');
});

test('aliexpressSign ordena parâmetros e usa HMAC-SHA256 em maiúsculas', () => {
  const expected = crypto.createHmac('sha256', 's').update('a1b2').digest('hex').toUpperCase();
  assert.equal(aliexpressSign({ b: '2', a: '1' }, 's'), expected);
});

test('mapAliexpressProduct usa o link promocional de afiliado', () => {
  const offer = mapAliexpressProduct(
    {
      product_id: 7,
      product_title: 'Relógio',
      target_sale_price: '30.00',
      target_original_price: '60.00',
      promotion_link: 'https://s.click.aliexpress.com/e/_abc',
    },
    'Eletrônicos',
  );
  assert.equal(offer.link, 'https://s.click.aliexpress.com/e/_abc');
  assert.equal(offer.discount, 50);
});

test('buildSources só ativa lojas com credenciais configuradas', () => {
  assert.deepEqual(buildSources({}, []).map((s) => s.name), ['Manuais']);
  const all = buildSources(
    { SHOPEE_APP_ID: 'a', SHOPEE_SECRET: 'b', ALIEXPRESS_APP_KEY: 'c', ALIEXPRESS_SECRET: 'd', ALIEXPRESS_TRACKING_ID: 'e' },
    [],
  );
  assert.deepEqual(all.map((s) => s.name), ['Manuais', 'Shopee', 'AliExpress']);
});
