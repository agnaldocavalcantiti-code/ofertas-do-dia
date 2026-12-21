const test = require('node:test');
const assert = require('node:assert/strict');
const { applyRefresh, refreshOffers } = require('../src/refresh-prices');
const { loadManualOffers } = require('../src/manual');

const now = new Date('2026-12-21T12:00:00Z');
const offer = (extra = {}) => ({
  id: 'MLB1',
  title: 'Cadeira',
  store: 'Mercado Livre',
  price: 100,
  originalPrice: 200,
  link: 'https://meli.la/abc',
  expiresAt: '2026-12-27',
  installments: null,
  freeShipping: false,
  rating: 4.5,
  soldCount: 10,
  ...extra,
});
const page = (price, extra = {}) => ({ price, originalPrice: 250, installments: '10x R$ 9,00', freeShipping: true, rating: null, soldCount: 20, ...extra });

test('preço caiu: atualiza e guarda o preço do cadastro', () => {
  const o = applyRefresh(offer(), page(90), now);
  assert.equal(o.price, 90);
  assert.equal(o.basePrice, 100);
  assert.equal(o.originalPrice, 250);
  assert.equal(o.installments, '10x R$ 9,00');
  assert.equal(o.rating, 4.5); // página sem nota mantém a anterior
  assert.equal(o.hidden, undefined);
  assert.equal(o.checkedAt, now.toISOString());
});

test('preço subiu acima do cadastro: esconde', () => {
  const o = applyRefresh(offer({ basePrice: 100, price: 90 }), page(299.9), now);
  assert.equal(o.hidden, true);
  assert.equal(o.hiddenReason, 'preço subiu');
  assert.equal(o.price, 299.9);
});

test('preço voltou para o do cadastro: mostra de novo', () => {
  const o = applyRefresh(offer({ basePrice: 100, price: 150, hidden: true, hiddenReason: 'preço subiu' }), page(100), now);
  assert.equal(o.hidden, undefined);
  assert.equal(o.hiddenReason, undefined);
  assert.equal(o.price, 100);
});

test('produto sumiu da página: esconde', () => {
  const o = applyRefresh(offer(), null, now);
  assert.equal(o.hidden, true);
  assert.equal(o.hiddenReason, 'indisponível');
});

test('loadManualOffers ignora as escondidas', (t) => {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ofertas-')), 'm.json');
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true }));
  fs.writeFileSync(file, JSON.stringify([offer({ expiresAt: null }), offer({ id: 'MLB2', expiresAt: null, hidden: true })]));
  assert.deepEqual(loadManualOffers(file).map((o) => o.id), ['Mercado Livre:MLB1']);
});

const html = (price) =>
  `<meta property="og:title" content="Cadeira - R$ ${price}">`; // plano B do leitor de página

test('refreshOffers: atualiza, pula outras lojas e vencidas, mantém as que não abriram', async () => {
  const list = [
    offer({ id: 'a', link: 'https://meli.la/a' }),
    offer({ id: 'b', link: 'https://meli.la/b' }),
    offer({ id: 'c', store: 'Amazon' }),
    offer({ id: 'd', expiresAt: '2026-12-01' }),
  ];
  const seen = [];
  const fetcher = async (link) => {
    seen.push(link);
    if (link.endsWith('/b')) throw new Error('rede');
    return html('80,00');
  };
  const out = await refreshOffers(list, { fetcher, now, pauseMs: 0, log: () => {} });
  assert.deepEqual(seen, ['https://meli.la/a', 'https://meli.la/b']);
  assert.equal(out[0].price, 80);
  assert.deepEqual(out.slice(1), list.slice(1));
});

test('refreshOffers: se a maioria das páginas não tem o produto, não altera nada', async () => {
  const list = ['a', 'b', 'c', 'd'].map((id) => offer({ id, link: `https://meli.la/${id}` }));
  const fetcher = async (link) => (link.endsWith('/a') ? html('80,00') : '<html></html>');
  await assert.rejects(refreshOffers(list, { fetcher, now, pauseMs: 0, log: () => {} }), /mudou a página/);
});

test('isDue: confere se nunca conferiu ou se passou o intervalo', () => {
  const { isDue, parseArgs } = require('../src/refresh-prices');
  assert.equal(isDue([offer()], now, 10), true);
  const at = (h) => offer({ checkedAt: new Date(now.getTime() - h * 3600000).toISOString() });
  assert.equal(isDue([at(9), offer()], now, 10), false);
  assert.equal(isDue([at(10)], now, 10), true);
  assert.equal(isDue([at(12), at(3)], now, 10), false); // vale a mais recente
  assert.deepEqual(parseArgs([]), { minHours: null });
  assert.deepEqual(parseArgs(['--se-passou', '10']), { minHours: 10 });
  assert.throws(() => parseArgs(['--se-passou']), /Uso/);
});

test('anúncio sem preço antigo: preço do cadastro fica riscado se o preço cair', () => {
  const caiu = applyRefresh(offer({ originalPrice: null }), page(90, { originalPrice: null }), now);
  assert.equal(caiu.originalPrice, 100);
  const igual = applyRefresh(offer({ originalPrice: null }), page(100, { originalPrice: null }), now);
  assert.equal(igual.originalPrice, null);
  const comDe = applyRefresh(offer(), page(90, { originalPrice: 120 }), now);
  assert.equal(comDe.originalPrice, 120); // o "de" do anúncio tem preferência
});
