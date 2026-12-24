// Coletor: busca ofertas nas lojas e grava public/offers.json, que o app lê.
// Uso: node collector/src/index.js   (credenciais via variáveis de ambiente)
const fs = require('node:fs');
const path = require('node:path');
const { mergeOffers } = require('./offer');
const { fetchShopee } = require('./shopee');
const { fetchAliexpress } = require('./aliexpress');
const { loadManualOffers } = require('./manual');

const ROOT = path.resolve(__dirname, '..', '..');
const KEYWORDS_FILE = path.join(ROOT, 'collector', 'keywords.json');
const MANUAL_FILE = path.join(ROOT, 'collector', 'manual-offers.json');
const OUTPUT_FILE = path.join(ROOT, 'public', 'offers.json');
const APP_DEV_FILE = path.join(ROOT, 'app', 'public', 'offers.json');

function buildSources(env, keywords) {
  const sources = [{ name: 'Manuais', guaranteed: true, run: async () => loadManualOffers(MANUAL_FILE) }];
  if (env.SHOPEE_APP_ID && env.SHOPEE_SECRET) {
    sources.push({
      name: 'Shopee',
      run: () => fetchShopee({ appId: env.SHOPEE_APP_ID, secret: env.SHOPEE_SECRET, keywords }),
    });
  }
  if (env.ALIEXPRESS_APP_KEY && env.ALIEXPRESS_SECRET && env.ALIEXPRESS_TRACKING_ID) {
    sources.push({
      name: 'AliExpress',
      run: () =>
        fetchAliexpress({
          appKey: env.ALIEXPRESS_APP_KEY,
          secret: env.ALIEXPRESS_SECRET,
          trackingId: env.ALIEXPRESS_TRACKING_ID,
          keywords,
        }),
    });
  }
  return sources;
}

function countByStoreAndCategory(offers) {
  const counts = {};
  for (const { store, category } of offers) {
    const key = `${store} / ${category}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

async function main() {
  const keywords = JSON.parse(fs.readFileSync(KEYWORDS_FILE, 'utf8'));
  const sources = buildSources(process.env, keywords);
  const results = [];
  const guaranteed = [];
  let failures = 0;

  // Uma loja com erro não derruba as outras.
  for (const source of sources) {
    try {
      const offers = await source.run();
      console.info(`[${source.name}] ${offers.length} ofertas`);
      if (source.guaranteed) guaranteed.push(...offers);
      else results.push(offers);
    } catch (error) {
      failures += 1;
      console.error(`[${source.name}] falhou: ${error.message}`);
    }
  }

  const offers = mergeOffers(results, { guaranteed });
  if (offers.length === 0 && failures > 0) {
    // Não sobrescreve o arquivo bom anterior com uma lista vazia.
    throw new Error('Nenhuma oferta obtida; offers.json mantido como estava.');
  }

  const output = { updatedAt: new Date().toISOString(), count: offers.length, offers };
  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(output, null, 2));
  console.info(`Gravadas ${offers.length} ofertas em public/offers.json`);
  console.info(`Por loja e categoria: ${JSON.stringify(countByStoreAndCategory(offers))}`);
  // Cópia para o app em modo de teste (npm run dev), se a pasta existir.
  if (fs.existsSync(path.dirname(APP_DEV_FILE))) fs.copyFileSync(OUTPUT_FILE, APP_DEV_FILE);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { buildSources };
