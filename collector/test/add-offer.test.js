const test = require('node:test');
const assert = require('node:assert/strict');
const { parseMercadoLivrePage, exactPrice, sliceJsonArray } = require('../src/mercadolivre-page');
const { buildOffer, upsertOffer, guessCategory, parseArgs, validateLink } = require('../src/add-offer');

// Recorte no mesmo formato da página real do link de afiliado.
function card({ featured, title, value, inst, prev }) {
  return {
    metadata: {
      id: 'MLB5486771545',
      product_id: featured ? 'MLB77247350' : 'MLB1',
      category_id: 'MLB1658',
      url_fragments: featured ? '#c_id=/home/card-featured/element' : '#c_id=/home/carousel',
      signal: { ship_fs: true, official_store: true, reviews_rating: 4.8, sales: 1000 },
    },
    pictures: { pictures: [{ id: '801416-MLA116120319105_082026' }] },
    components: [
      { type: 'title', title: { text: title } },
      { type: 'seller', seller: { text: 'Por TNT Info {icon_cockade}' } },
      {
        type: 'price',
        price: {
          current_price: { value },
          ...(prev ? { previous_price: { value: prev } } : {}),
          installments: { text: `${inst[0]}x {price} sem juros`, no_interest: true, values: [{ price: { value: inst[1] } }] },
        },
      },
    ],
  };
}

const html = `<html><script>{"polycards":${JSON.stringify([
  card({ featured: false, title: 'Outro "produto" ]', value: 99, inst: [1, 99] }),
  card({ featured: true, title: 'Placa gráfica Gigabyte RX 9050', value: 2548, inst: [10, 254.89], prev: 3100 }),
])}}</script></html>`;

test('parseMercadoLivrePage pega o card em destaque com preço exato e imagem', () => {
  const page = parseMercadoLivrePage(html);
  assert.equal(page.id, 'MLB77247350');
  assert.equal(page.title, 'Placa gráfica Gigabyte RX 9050');
  assert.equal(page.price, 2548.9);
  assert.equal(page.originalPrice, 3100);
  assert.equal(page.image, 'https://http2.mlstatic.com/D_NQ_NP_2X_801416-MLA116120319105_082026-F.webp');
});

test('parseMercadoLivrePage traz vendedor, parcelas, frete, avaliação e vendidos', () => {
  const page = parseMercadoLivrePage(html);
  assert.equal(page.seller, 'TNT Info');
  assert.equal(page.officialStore, true);
  assert.equal(page.installments, '10x R$ 254,89 sem juros');
  assert.equal(page.freeShipping, true);
  assert.equal(page.rating, 4.8);
  assert.equal(page.soldCount, 1000);
});

test('parseMercadoLivrePage usa as meta tags quando não há cards', () => {
  const meta = '<meta property="og:title" content="Fone JBL &amp; Cia - R$ 1.299,90"/><meta property="og:image" content="https://img/x.webp"/>';
  const page = parseMercadoLivrePage(meta);
  assert.equal(page.title, 'Fone JBL & Cia');
  assert.equal(page.price, 1299.9);
  assert.equal(page.image, 'https://img/x.webp');
  assert.equal(page.seller, null);
});

test('parseMercadoLivrePage dá erro claro em página sem produto', () => {
  assert.throws(() => parseMercadoLivrePage('<html>captcha</html>'), /Não encontrei nome e preço/);
});

test('exactPrice só usa as parcelas quando batem com o preço arredondado', () => {
  const base = { current_price: { value: 100 }, installments: { text: '12x', no_interest: true, values: [{ price: { value: 9.5 } }] } };
  assert.equal(exactPrice(base), 100); // 12 × 9,50 = 114 → não bate, mantém 100
  assert.equal(exactPrice({ ...base, installments: { ...base.installments, no_interest: false } }), 100);
  assert.equal(exactPrice({}), null);
});

test('sliceJsonArray ignora colchetes dentro de strings', () => {
  assert.equal(sliceJsonArray('x[1,"a]b",[2]]y', 1), '[1,"a]b",[2]]');
  assert.equal(sliceJsonArray('[1,2', 0), null);
});

test('parcelas com marcador desconhecido ou fora do padrão "Nx" são descartadas', () => {
  const weird = html.replace('10x {price} sem juros', 'ou {price_total} em outros meios');
  assert.equal(parseMercadoLivrePage(weird).installments, null);
});

test('guessCategory acerta pelo título e cai em Geral', () => {
  assert.equal(guessCategory('Placa gráfica Gigabyte'), 'Informática');
  assert.equal(guessCategory('Controle Sem Fio Sony DualSense para PlayStation 5'), 'Games');
  assert.equal(guessCategory('Chaleira Elétrica 1,8l Inox'), 'Casa');
  assert.equal(guessCategory('Cartão de Memória Micro SD SanDisk 128GB'), 'Informática');
  assert.equal(guessCategory('Placa Mãe Asus Tuf Gaming B550m'), 'Informática');
  assert.equal(guessCategory('Placa De Video Amd Radeon Rx580 8gb'), 'Informática');
  assert.equal(guessCategory('PLACA MAE GIGABYTE B550M'), 'Informática');
  assert.equal(guessCategory('Torneira Cozinha Lorenzetti'), 'Casa');
  assert.equal(guessCategory('Bicicleta Elétrica 1000w'), 'Esporte');
  assert.equal(guessCategory('Cadeira De Pesca Dobrável'), 'Esporte');
  assert.equal(guessCategory('Cadeira Escritório Ergonômica'), 'Casa');
  assert.equal(guessCategory('Eps-6905 Balanca Inteligente Bluetooth'), 'Casa');
  assert.equal(guessCategory('Secret Boom Box Metallic Gloss Labial'), 'Beleza');
  assert.equal(guessCategory('Kit 10 Cuecas Boxer Zorba'), 'Moda');
  assert.equal(guessCategory('Air Fryer Mondial 4L'), 'Casa');
  assert.equal(guessCategory('Coisa qualquer'), 'Geral');
});

test('parseArgs e validateLink aceitam só links do Mercado Livre', () => {
  assert.deepEqual(parseArgs(['https://meli.la/x', '--cupom', 'A1', '--dias', '3']), {
    link: 'https://meli.la/x', category: null, coupon: 'A1', days: 3,
  });
  assert.throws(() => parseArgs(['x', '--foo', '1']), /desconhecida/);
  assert.equal(validateLink('https://meli.la/13aRZzz'), 'https://meli.la/13aRZzz');
  assert.throws(() => validateLink('https://evil.com/x'), /Mercado Livre/);
  assert.throws(() => validateLink('meli.la/x'), /https/);
});

test('buildOffer monta a oferta completa com data de expiração', () => {
  const page = parseMercadoLivrePage(html);
  const offer = buildOffer(page, { link: 'https://meli.la/x', category: null, coupon: null, days: 7 }, new Date('2026-12-20T12:00:00Z'));
  assert.equal(offer.category, 'Informática');
  assert.equal(offer.expiresAt, '2026-12-27');
  assert.equal(offer.store, 'Mercado Livre');
  assert.equal(offer.seller, 'TNT Info');
  assert.equal(offer.installments, '10x R$ 254,89 sem juros');
  assert.equal(offer.freeShipping, true);
});

test('upsertOffer substitui o mesmo produto sem duplicar e sem alterar a lista original', () => {
  const original = [{ id: 'A', link: 'l1' }, { id: 'B', link: 'l2' }];
  const updated = upsertOffer(original, { id: 'A', link: 'l9', price: 5 });
  assert.deepEqual(updated.map((o) => o.id), ['B', 'A']);
  assert.equal(original.length, 2);
  assert.equal(original[0].price, undefined);
});

test('guessCategory: palavras que vêm antes das outras', () => {
  assert.equal(guessCategory('Mini Triturador Elétrico Processador de Alimentos'), 'Casa');
  assert.equal(guessCategory('Mochila Executiva Notebook'), 'Moda');
  assert.equal(guessCategory('Smartwatch com monitor cardíaco'), 'Eletrônicos');
  assert.equal(guessCategory('Pasta Térmica para Processador PS4'), 'Informática');
  assert.equal(guessCategory('Memória Kingston DDR4 8GB'), 'Informática');
});
