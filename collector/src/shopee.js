// Shopee Affiliate Open API (Brasil) — https://affiliate.shopee.com.br/open_api
// Os links retornados em `offerLink` já são seus links de afiliado.
const crypto = require('node:crypto');
const { createOffer } = require('./offer');
const { guessCategory, normalizeText } = require('./category');

const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const PAGE_LIMIT = 30;
const TIMEOUT_MS = 15_000;
// A busca por palavra da Shopee tem falhado ao acaso com o erro 10000; por isso, até 8 tentativas.
const RETRY_DELAYS_MS = [1_500, 2_000, 3_000, 3_000, 5_000, 5_000, 5_000];
const RETRYABLE_CODES = new Set([10000, 10030]); // erro interno da Shopee e excesso de consultas
const MAX_INITIAL_FAILURES = 3; // se as primeiras palavras falharem todas, a Shopee está fora do ar

function shopeeAuthHeader(appId, secret, payload, timestamp) {
  const signature = crypto
    .createHash('sha256')
    .update(`${appId}${timestamp}${payload}${secret}`)
    .digest('hex');
  return `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`;
}

function buildQuery(keyword) {
  // sortType 2 = mais vendidos
  return `{ productOfferV2(keyword: ${JSON.stringify(keyword)}, sortType: 2, page: 1, limit: ${PAGE_LIMIT}) {
    nodes { itemId productName priceMin priceMax priceDiscountRate imageUrl offerLink shopName }
  } }`;
}

// A busca da Shopee devolve muita coisa sem relação com a palavra ("notebook" traz notas adesivas,
// "processador" traz triturador de alimentos). Produtos com estas palavras no título ficam de fora.
const SKIP_WORDS = ['chaveiro', 'fidget', 'calculadora', 'etiqueta', 'notas adesivas', 'adesivos personalizados', 'adesivo natalino', 'papel fotografico', 'papel sulfite', 'insulfilm', ' tag ', ' tags ', 'fotos reveladas', 'cr2032'];

/**
 * Categoria pelo título; se o título não indica nenhuma, usa a da palavra buscada, mas só se o título
 * tiver a palavra. Retorna null para produtos sem relação com a busca.
 */
function shopeeCategory(title, keyword, keywordCategory) {
  const plain = ` ${normalizeText(String(title))} `;
  if (SKIP_WORDS.some((w) => plain.includes(w))) return null;
  const guessed = guessCategory(title);
  if (guessed !== 'Geral') return guessed;
  const words = normalizeText(keyword).split(/\s+/).filter(Boolean);
  return words.every((w) => plain.includes(w)) ? keywordCategory : null;
}

function mapShopeeNode(node, category) {
  const price = Number(node.priceMin);
  const rate = Number(node.priceDiscountRate) || 0; // ex.: 35 = 35% off
  const originalPrice = rate > 0 && rate < 100 ? price / (1 - rate / 100) : null;
  return createOffer({
    id: node.itemId,
    title: node.productName,
    store: 'Shopee',
    price,
    originalPrice,
    image: node.imageUrl,
    link: node.offerLink,
    category,
  });
}

/** Erro da Shopee; `retryable` indica falha passageira, em que vale tentar de novo. */
class ShopeeError extends Error {
  constructor(message, retryable) {
    super(message);
    this.retryable = retryable;
  }
}

function graphqlError({ message, extensions }) {
  const code = Number(extensions?.code ?? /\[(\d+)\]/.exec(message)?.[1]);
  const detail = extensions?.message && !message.includes(extensions.message) ? ` (${extensions.message})` : '';
  return new ShopeeError(`${message}${detail}`, RETRYABLE_CODES.has(code));
}

async function searchKeyword({ appId, secret, keyword }) {
  const payload = JSON.stringify({ query: buildQuery(keyword) });
  const timestamp = Math.floor(Date.now() / 1000);
  let res;
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: shopeeAuthHeader(appId, secret, payload, timestamp),
      },
      body: payload,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ShopeeError(`sem resposta (${error.message})`, true);
  }
  if (!res.ok) throw new ShopeeError(`HTTP ${res.status}`, res.status === 429 || res.status >= 500);
  const json = await res.json();
  if (json.errors?.length) throw graphqlError(json.errors[0]);
  return json.data?.productOfferV2?.nodes ?? [];
}

async function searchWithRetry(params, retryDelaysMs) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await searchKeyword(params);
    } catch (error) {
      if (!error.retryable || attempt >= retryDelaysMs.length) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryDelaysMs[attempt]));
    }
  }
}

/** Uma palavra com falha passageira não derruba as outras; chave recusada interrompe na hora. */
async function fetchShopee({ appId, secret, keywords, retryDelaysMs = RETRY_DELAYS_MS }) {
  const results = [];
  let succeeded = 0;
  let failed = 0;
  for (const { keyword, category } of keywords) {
    try {
      const nodes = await searchWithRetry({ appId, secret, keyword }, retryDelaysMs);
      for (const node of nodes) {
        const nodeCategory = shopeeCategory(node.productName ?? '', keyword, category);
        if (nodeCategory) results.push(mapShopeeNode(node, nodeCategory));
      }
      succeeded += 1;
    } catch (error) {
      failed += 1;
      const giveUp = succeeded === 0 && failed >= Math.min(MAX_INITIAL_FAILURES, keywords.length);
      if (!error.retryable || giveUp) throw new Error(`Shopee: ${error.message} em "${keyword}"`);
      console.warn(`[Shopee] "${keyword}" ignorada: ${error.message}`);
    }
  }
  return results.filter(Boolean);
}

module.exports = { fetchShopee, shopeeAuthHeader, mapShopeeNode, shopeeCategory };
