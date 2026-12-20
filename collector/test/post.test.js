const test = require('node:test');
const assert = require('node:assert/strict');
const { shortTitle, selectOffers, buildPost, prunePosted, markPosted, parsePostArgs } = require('../src/post');

const offer = (id, discount, extra = {}) => ({
  id,
  title: `Produto ${id}`,
  price: 100,
  originalPrice: 200,
  discount,
  link: `https://meli.la/${id}`,
  freeShipping: false,
  category: 'Casa',
  ...extra,
});

test('shortTitle corta em vírgula/parêntese e no limite sem quebrar palavra', () => {
  assert.equal(shortTitle('Celular Samsung A17, 128gb, 4gb'), 'Celular Samsung A17');
  assert.equal(shortTitle('Monitor Gamer (24 polegadas)'), 'Monitor Gamer');
  assert.equal(shortTitle('Lixeira Smart Automática com Sensor Infravermelho', 30), 'Lixeira Smart Automática com');
});

test('selectOffers pega os maiores descontos acima do mínimo, sem repetir os já postados', () => {
  const offers = [offer('a', 10), offer('b', 70), offer('c', 50), offer('d', 60), offer('e', 45)];
  const picked = selectOffers(offers, { min: 40, qtd: 2, postedIds: new Set(['b']) });
  assert.deepEqual(picked.map((o) => o.id), ['d', 'c']);
});

test('selectOffers filtra categoria sem ligar para acento ou maiúscula', () => {
  const offers = [offer('a', 50, { category: 'Eletrônicos' }), offer('b', 60, { category: 'Casa' })];
  const picked = selectOffers(offers, { min: 0, qtd: 5, categoria: 'eletronicos', postedIds: new Set() });
  assert.deepEqual(picked.map((o) => o.id), ['a']);
});

test('buildPost usa formatação do WhatsApp, frete grátis e aviso de afiliado', () => {
  const text = buildPost([offer('x', 50, { freeShipping: true, price: 1234.5, originalPrice: 2469 })]);
  assert.match(text, /\*OFERTAS DO DIA\*/);
  assert.match(text, /~R\$\s2\.469,00~ por \*R\$\s1\.234,50\* \(-50%\)/);
  assert.match(text, /Frete grátis/);
  assert.match(text, /👉 https:\/\/meli\.la\/x/);
  assert.match(text, /Links de afiliado/);
});

test('buildPost omite preço antigo quando não há desconto', () => {
  const text = buildPost([offer('y', 0, { originalPrice: null })]);
  assert.match(text, /💰 \*R\$\s100,00\*/);
  assert.doesNotMatch(text, /~/);
});

test('markPosted grava a data e prunePosted esquece registros antigos', () => {
  const log = markPosted({ old: '2026-12-01' }, [offer('n', 50)], '2026-12-20');
  assert.deepEqual(log, { old: '2026-12-01', n: '2026-12-20' });
  assert.deepEqual(prunePosted(log, '2026-12-20', 3), { n: '2026-12-20' });
});

test('parsePostArgs lê opções e valida números', () => {
  assert.deepEqual(parsePostArgs(['--min', '50', '--qtd', '3', '--categoria', 'Casa', '--repetir']), {
    min: 50, qtd: 3, categoria: 'Casa', repetir: true,
  });
  assert.deepEqual(parsePostArgs([]), { min: 30, qtd: 5, categoria: null, repetir: false });
  assert.throws(() => parsePostArgs(['--qtd', 'abc']), /--qtd/);
});
