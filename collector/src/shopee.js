// Shopee Affiliate Open API (Brasil) — https://affiliate.shopee.com.br/open_api
// Os links retornados em `offerLink` já são seus links de afiliado.
const crypto = require('node:crypto');
const { createOffer } = require('./offer');

const ENDPOINT = 'https://open-api.affiliate.shopee.com.br/graphql';
const PAGE_LIMIT = 30;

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

async function fetchShopee({ appId, secret, keywords }) {
  const results = [];
  for (const { keyword, category } of keywords) {
    const payload = JSON.stringify({ query: buildQuery(keyword) });
    const timestamp = Math.floor(Date.now() / 1000);
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: shopeeAuthHeader(appId, secret, payload, timestamp),
      },
      body: payload,
    });
    if (!res.ok) throw new Error(`Shopee HTTP ${res.status} para "${keyword}"`);
    const json = await res.json();
    if (json.errors?.length) throw new Error(`Shopee: ${json.errors[0].message}`);
    const nodes = json.data?.productOfferV2?.nodes ?? [];
    results.push(...nodes.map((n) => mapShopeeNode(n, category)));
  }
  return results.filter(Boolean);
}

module.exports = { fetchShopee, shopeeAuthHeader, mapShopeeNode };
