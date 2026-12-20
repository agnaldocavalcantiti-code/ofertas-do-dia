import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_CATEGORIES,
  filterOffers,
  formatExpiry,
  formatPrice,
  formatSoldCount,
  formatUpdatedAt,
  isExpired,
  isStale,
  listCategories,
  STALE_AFTER_MS,
  parseFeed,
  parseOffer,
} from '../src/offers.ts';

const valid = {
  id: 'Shopee:1',
  title: 'Fone Bluetooth Ação',
  store: 'Shopee',
  price: 50,
  originalPrice: 100,
  discount: 50,
  image: 'https://img/x.jpg',
  link: 'https://s.shopee.com.br/a',
  category: 'Eletrônicos',
  coupon: null,
};

test('parseOffer aceita oferta válida', () => {
  assert.equal(parseOffer(valid)?.discount, 50);
});

test('parseOffer rejeita links não https e preços inválidos', () => {
  assert.equal(parseOffer({ ...valid, link: 'javascript:alert(1)' }), null);
  assert.equal(parseOffer({ ...valid, link: 'http://inseguro.com' }), null);
  assert.equal(parseOffer({ ...valid, price: -1 }), null);
  assert.equal(parseOffer('texto'), null);
});

test('parseOffer limpa imagem insegura e preço original incoerente', () => {
  const o = parseOffer({ ...valid, image: 'data:xyz', originalPrice: 10, category: '' });
  assert.equal(o?.image, null);
  assert.equal(o?.originalPrice, null);
  assert.equal(o?.category, 'Geral');
});

test('parseFeed descarta itens inválidos e erra com formato errado', () => {
  const feed = parseFeed({ updatedAt: '2026-12-20T10:00:00Z', offers: [valid, { id: 1 }] });
  assert.equal(feed.offers.length, 1);
  assert.throws(() => parseFeed({ foo: 1 }), /inválido/);
});

test('filterOffers busca sem acento e filtra por categoria', () => {
  const offers = [parseOffer(valid)!, parseOffer({ ...valid, id: '2', title: 'Panela', category: 'Casa' })!];
  assert.equal(filterOffers(offers, 'acao', ALL_CATEGORIES).length, 1);
  assert.equal(filterOffers(offers, '', 'Casa')[0].title, 'Panela');
  assert.equal(filterOffers(offers, 'shopee', ALL_CATEGORIES).length, 2);
});

test('listCategories começa com Todas e não repete', () => {
  const offers = [parseOffer(valid)!, parseOffer({ ...valid, id: '2', category: 'Casa' })!, parseOffer(valid)!];
  assert.deepEqual(listCategories(offers), ['Todas', 'Casa', 'Eletrônicos']);
});

test('parseOffer traz validade, vendedor, parcelas, frete, avaliação e vendidos', () => {
  const o = parseOffer({
    ...valid,
    expiresAt: '2026-12-27',
    seller: 'TNT Info',
    officialStore: true,
    installments: '10x R$ 254,89 sem juros',
    freeShipping: true,
    rating: 4.8,
    soldCount: 1000,
  });
  assert.equal(o?.expiresAt, '2026-12-27');
  assert.equal(o?.seller, 'TNT Info');
  assert.equal(o?.officialStore, true);
  assert.equal(o?.installments, '10x R$ 254,89 sem juros');
  assert.equal(o?.freeShipping, true);
  assert.equal(o?.rating, 4.8);
  assert.equal(o?.soldCount, 1000);
});

test('parseOffer descarta extras com formato errado', () => {
  const o = parseOffer({ ...valid, expiresAt: '27/12/2026', rating: 'cinco', soldCount: -3, freeShipping: 'sim' });
  assert.equal(o?.expiresAt, null);
  assert.equal(o?.rating, null);
  assert.equal(o?.soldCount, null);
  assert.equal(o?.freeShipping, false);
});

test('parseOffer trata avaliação zerada ou fora de 0–5 como sem avaliação', () => {
  assert.equal(parseOffer({ ...valid, rating: 0 })?.rating, null);
  assert.equal(parseOffer({ ...valid, rating: 7 })?.rating, null);
  assert.equal(parseOffer({ ...valid, rating: 4.8 })?.rating, 4.8);
});

test('parseFeed esconde ofertas vencidas (a validade vale até o fim do dia)', () => {
  const now = new Date('2026-12-27T15:00:00');
  const feed = parseFeed(
    { offers: [{ ...valid, id: 'hoje', expiresAt: '2026-12-27' }, { ...valid, id: 'ontem', expiresAt: '2026-12-26' }, { ...valid, id: 'sem' }] },
    now,
  );
  assert.deepEqual(feed.offers.map((o) => o.id), ['hoje', 'sem']);
});

test('isExpired, formatExpiry e formatSoldCount', () => {
  const o = parseOffer({ ...valid, expiresAt: '2026-12-27' })!;
  assert.equal(isExpired(o, new Date('2026-12-28T00:00:01')), true);
  assert.equal(isExpired(o, new Date('2026-12-27T23:00:00')), false);
  assert.equal(isExpired(parseOffer(valid)!), false);
  assert.equal(formatExpiry('2026-12-27'), '27/12');
  assert.equal(formatSoldCount(1000), '+1 mil vendidos');
  assert.equal(formatSoldCount(250), '+250 vendidos');
});

test('formatUpdatedAt mostra tempo relativo', () => {
  const now = new Date('2026-12-20T15:00:00Z');
  assert.equal(formatUpdatedAt('2026-12-20T14:59:40Z', now), 'agora');
  assert.equal(formatUpdatedAt('2026-12-20T14:48:00Z', now), 'há 12 min');
  assert.equal(formatUpdatedAt('2026-12-20T12:00:00Z', now), 'há 3 h');
  assert.equal(formatUpdatedAt('2026-12-18T12:00:00Z', now), '18/12');
  assert.equal(formatUpdatedAt('lixo', now), '');
});

test('isStale pede nova busca só depois de 5 minutos', () => {
  const now = 1_000_000_000;
  assert.equal(isStale(null, now), true);
  assert.equal(isStale(now - 60_000, now), false);
  assert.equal(isStale(now - STALE_AFTER_MS, now), true);
  assert.equal(isStale(now - 10_000, now, 5_000), true);
});

test('formatPrice usa reais', () => {
  assert.match(formatPrice(1234.5), /R\$\s?1\.234,50/);
});
