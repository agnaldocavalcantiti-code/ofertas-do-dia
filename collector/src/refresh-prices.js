// Atualiza os preços das ofertas do Mercado Livre em manual-offers.json.
// Uso: npm run refresh                    (confere agora)
//      npm run refresh -- --se-passou 10  (só confere se a última conferência tem 10 horas ou mais)
// O GitHub Actions roda a segunda forma em toda coleta: se ele pular um horário, a próxima compensa.
//
// Regras:
// - preço igual ou menor que o do cadastro (basePrice): atualiza preço, desconto e parcelas;
//   se o anúncio não tem preço antigo e o preço caiu, o do cadastro vira o preço riscado;
// - preço maior que o do cadastro: esconde a oferta (hidden: true) até o preço voltar;
// - produto sumiu da página: esconde a oferta;
// - página não abriu (erro de rede, bloqueio): não mexe na oferta.
// Cada consulta abre o link de afiliado (conta 1 clique no painel), porque é a única página
// do Mercado Livre que responde a acessos de servidores.
const fs = require('node:fs');
const path = require('node:path');
const { parseMercadoLivrePage } = require('./mercadolivre-page');
const { fetchPage } = require('./add-offer');

const MANUAL_FILE = path.resolve(__dirname, '..', 'manual-offers.json');
const PAUSE_MS = 2000;

function isMercadoLivre(offer) {
  return offer.store === 'Mercado Livre' && typeof offer.link === 'string';
}

function isExpired(offer, now) {
  return Boolean(offer.expiresAt) && new Date(offer.expiresAt).getTime() <= now.getTime();
}

/** Data da conferência mais recente (checkedAt), ou null se nunca conferiu. */
function lastCheckedAt(list) {
  const times = list.map((o) => Date.parse(o.checkedAt ?? '')).filter(Number.isFinite);
  return times.length ? new Date(Math.max(...times)) : null;
}

/** true se nunca conferiu ou se a última conferência tem `hours` horas ou mais. */
function isDue(list, now, hours) {
  const last = lastCheckedAt(list);
  return last === null || now.getTime() - last.getTime() >= hours * 3600000;
}

/** Nova oferta com os dados da página aplicados. `page` null = produto não está mais na página. */
function applyRefresh(offer, page, now = new Date()) {
  const basePrice = offer.basePrice ?? offer.price;
  const checkedAt = now.toISOString();
  if (!page) return { ...offer, basePrice, hidden: true, hiddenReason: 'indisponível', checkedAt };

  const updated = {
    ...offer,
    basePrice,
    price: page.price,
    // Sem preço antigo no anúncio e o preço caiu: o preço do cadastro aparece riscado.
    originalPrice: page.originalPrice ?? (page.price < basePrice ? basePrice : null),
    installments: page.installments ?? offer.installments,
    freeShipping: page.freeShipping,
    rating: page.rating ?? offer.rating,
    soldCount: page.soldCount ?? offer.soldCount,
    checkedAt,
  };
  if (page.price > basePrice + 0.009) return { ...updated, hidden: true, hiddenReason: 'preço subiu' };
  const { hidden, hiddenReason, ...visible } = updated;
  return visible;
}

/** Lê a página; null se o produto não está nela; lança erro se a página não abriu. */
async function readPage(link, fetcher) {
  const html = await fetcher(link);
  try {
    return parseMercadoLivrePage(html);
  } catch {
    return null;
  }
}

async function refreshOffers(list, { fetcher = fetchPage, now = new Date(), pauseMs = PAUSE_MS, log = console.info } = {}) {
  const results = new Map();
  let checked = 0;
  for (const offer of list) {
    if (!isMercadoLivre(offer) || isExpired(offer, now)) continue;
    if (checked > 0 && pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
    checked += 1;
    try {
      results.set(offer, await readPage(offer.link, fetcher));
    } catch (error) {
      log(`… ${offer.title.slice(0, 50)}: não abriu (${error.message}), mantida como estava`);
    }
  }

  // Se a maioria das páginas abriu mas nenhuma tinha o produto, o site mudou de formato:
  // melhor não esconder nada do que esconder tudo.
  const missing = [...results.values()].filter((p) => p === null).length;
  if (results.size >= 4 && missing > results.size / 2) {
    throw new Error(`Não achei o produto em ${missing} de ${results.size} páginas; o Mercado Livre mudou a página? Nada foi alterado.`);
  }

  return list.map((offer) => {
    if (!results.has(offer)) return offer;
    const updated = applyRefresh(offer, results.get(offer), now);
    const brl = (v) => `R$ ${v.toFixed(2).replace('.', ',')}`;
    if (updated.hidden && !offer.hidden) log(`✖ escondida (${updated.hiddenReason}): ${offer.title.slice(0, 60)}`);
    else if (!updated.hidden && offer.hidden) log(`✔ voltou: ${offer.title.slice(0, 60)}`);
    else if (updated.price !== offer.price) log(`↻ ${brl(offer.price)} → ${brl(updated.price)}: ${offer.title.slice(0, 60)}`);
    return updated;
  });
}

function parseArgs(argv) {
  if (argv.length === 0) return { minHours: null };
  const hours = Number(argv[1]);
  if (argv[0] !== '--se-passou' || argv.length !== 2 || !(hours >= 0)) {
    throw new Error('Uso: npm run refresh [-- --se-passou HORAS]');
  }
  return { minHours: hours };
}

async function main(argv) {
  const { minHours } = parseArgs(argv);
  const list = JSON.parse(fs.readFileSync(MANUAL_FILE, 'utf8'));
  if (minHours !== null && !isDue(list, new Date(), minHours)) {
    const last = lastCheckedAt(list).toISOString();
    console.info(`Última conferência em ${last}, há menos de ${minHours} horas. Nada a fazer.`);
    return;
  }
  const updated = await refreshOffers(list);
  fs.writeFileSync(MANUAL_FILE, JSON.stringify(updated, null, 2) + '\n');
  const hidden = updated.filter((o) => o.hidden).length;
  console.info(`Preços conferidos. ${updated.length - hidden} ofertas visíveis, ${hidden} escondidas.`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  });
}

module.exports = { applyRefresh, refreshOffers, isDue, lastCheckedAt, parseArgs };
