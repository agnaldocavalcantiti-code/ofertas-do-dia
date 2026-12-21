// Cadastra uma oferta só com o link de afiliado:
//   npm run add -- https://meli.la/XXXX [--categoria "Casa"] [--cupom CUPOM10] [--dias 7]
// Abre o link uma vez (conta 1 clique, como se você mesmo abrisse), lê nome/preço/imagem,
// grava em manual-offers.json e atualiza o offers.json (e a cópia do app, se existir).
const fs = require('node:fs');
const path = require('node:path');
const { parseMercadoLivrePage } = require('./mercadolivre-page');

const ROOT = path.resolve(__dirname, '..', '..');
const MANUAL_FILE = path.join(ROOT, 'collector', 'manual-offers.json');
const DEFAULT_DAYS = 7;
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36';
const ALLOWED_HOSTS = ['meli.la', 'mercadolivre.com', 'www.mercadolivre.com', 'mercadolivre.com.br', 'www.mercadolivre.com.br'];

// Palavra no título -> categoria do app (primeira que bater).
const CATEGORY_KEYWORDS = [
  ['Games', ['playstation', 'ps5', 'ps4', 'xbox', 'nintendo', 'joystick', 'dualsense', 'dualshock', 'console', 'gift card', 'razer gold', 'headset gamer', 'fone de ouvido gamer']],
  ['Informática', ['placa de vídeo', 'placa gráfica', 'placa grafica', 'placa mãe', 'placa-mãe', 'placa mae', 'notebook', 'ssd', 'processador', 'monitor', 'teclado', 'mouse', 'memória ram', 'gabinete', 'cartão de memória', 'micro sd', 'pendrive']],
  ['Eletrônicos', ['fone', 'celular', 'smartphone', 'smartwatch', 'carregador', 'tv ', 'smart tv', 'caixa de som', 'tablet']],
  ['Casa', ['mesa', 'sala', 'copo', 'garrafa', 'flanela', 'limpa', 'balança', 'toalha', 'cadeira de escritório', 'cadeira escritório', 'soprador', 'churrasqueira', 'espelho', 'torneira', 'manta', 'sofá', 'lixeira', 'cozinha', 'banheiro', 'furadeira', 'parafusadeira', 'ferramenta', 'air fryer', 'fritadeira', 'panela', 'aspirador', 'cafeteira', 'liquidificador', 'organizador', 'colchão', 'refil', 'chaleira', 'mixer', 'cozedor', 'ventilador']],
  ['Moda', ['cueca', 'meia', 'tênis', 'camiseta', 'vestido', 'calça', 'jaqueta', 'bolsa', 'relógio']],
  ['Beleza', ['faciais', 'creme', 'sérum', 'facial', 'labial', 'gloss', 'batom', 'perfume', 'skincare', 'maquiagem', 'shampoo', 'secador', 'chapinha']],
  ['Esporte', ['triciclo', 'pesca', 'camping', 'bicicleta', 'patins', 'academia', 'esteira', 'halter']],
  ['Infantil', ['brinquedo', 'baralho', 'jogos', 'boneca', 'lego', 'infantil']],
];

// Minúsculas e sem acento: "Placa De Video" e "placa de vídeo" viram a mesma coisa.
function normalizeText(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function guessCategory(title) {
  const plain = ` ${normalizeText(title)} `;
  const match = CATEGORY_KEYWORDS.find(([, words]) => words.some((w) => plain.includes(normalizeText(w))));
  return match?.[0] ?? 'Geral';
}

function parseArgs(argv) {
  const [link, ...rest] = argv;
  const options = { link, category: null, coupon: null, days: DEFAULT_DAYS };
  for (let i = 0; i < rest.length; i += 2) {
    const value = rest[i + 1];
    if (rest[i] === '--categoria') options.category = value;
    else if (rest[i] === '--cupom') options.coupon = value;
    else if (rest[i] === '--dias') options.days = Number(value);
    else throw new Error(`Opção desconhecida: ${rest[i]}`);
  }
  return options;
}

function validateLink(link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    throw new Error('Cole o link completo, começando com https://');
  }
  if (url.protocol !== 'https:' || !ALLOWED_HOSTS.includes(url.hostname)) {
    throw new Error('Por enquanto só links do Mercado Livre (meli.la ou mercadolivre.com/sec/...).');
  }
  return url.toString();
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86400000).toISOString().slice(0, 10);
}

/** Monta a oferta a partir dos dados da página. */
function buildOffer(page, options, today = new Date()) {
  const slug = page.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  return {
    id: page.id ?? slug,
    title: page.title,
    store: 'Mercado Livre',
    price: page.price,
    // Preço do cadastro: se o preço na loja passar dele, a atualização automática esconde a oferta.
    basePrice: page.price,
    originalPrice: page.originalPrice,
    image: page.image,
    link: options.link,
    category: options.category ?? guessCategory(page.title),
    coupon: options.coupon,
    expiresAt: addDays(today, options.days),
    seller: page.seller,
    officialStore: page.officialStore,
    installments: page.installments,
    freeShipping: page.freeShipping,
    rating: page.rating,
    soldCount: page.soldCount,
  };
}

/** Nova lista com a oferta inserida (ou substituída, se o mesmo produto já existir). */
function upsertOffer(list, offer) {
  return [...list.filter((o) => o.id !== offer.id && o.link !== offer.link), offer];
}

async function fetchPage(link) {
  const res = await fetch(link, {
    redirect: 'follow',
    headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'pt-BR,pt;q=0.9' },
  });
  if (!res.ok) throw new Error(`O Mercado Livre respondeu ${res.status}. Tente de novo em instantes.`);
  // Tela de "verificação de conta": o site barrou o acesso automático, não é a página do produto.
  if (res.url.includes('/account-verification')) throw new Error('O Mercado Livre pediu verificação de conta.');
  return res.text();
}

async function main(argv) {
  const options = parseArgs(argv);
  if (!options.link) throw new Error('Uso: npm run add -- https://meli.la/XXXX');
  options.link = validateLink(options.link);
  if (!(options.days > 0)) throw new Error('--dias precisa ser um número maior que zero');

  const page = parseMercadoLivrePage(await fetchPage(options.link));
  const offer = buildOffer(page, options);
  const current = fs.existsSync(MANUAL_FILE) ? JSON.parse(fs.readFileSync(MANUAL_FILE, 'utf8')) : [];
  fs.writeFileSync(MANUAL_FILE, JSON.stringify(upsertOffer(current, offer), null, 2) + '\n');

  const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const lines = [
    `✔ ${offer.title}`,
    `  Preço: ${brl(offer.price)}${offer.originalPrice ? ` (antes ${brl(offer.originalPrice)})` : ''}`,
    offer.installments && `  Parcelas: ${offer.installments}`,
    offer.seller && `  Vendedor: ${offer.seller}${offer.officialStore ? ' (loja oficial)' : ''}`,
    `  Frete grátis: ${offer.freeShipping ? 'sim' : 'não'}`,
    offer.rating && `  Avaliação: ${offer.rating} · ${offer.soldCount ?? '?'}+ vendidos`,
    `  Categoria: ${offer.category}${offer.coupon ? ` · Cupom: ${offer.coupon}` : ''}`,
    `  Válida até: ${offer.expiresAt.split('-').reverse().join('/')}`,
    `  Imagem: ${offer.image ?? '(sem imagem)'}`,
    '  Para ver no app de teste: npm run collect  ·  Para publicar: envie para o GitHub',
  ];
  console.info(lines.filter(Boolean).join('\n'));
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

module.exports = { fetchPage, buildOffer, upsertOffer, guessCategory, parseArgs, validateLink };
