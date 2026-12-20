// AliExpress Affiliate API — https://portals.aliexpress.com (Open Platform)
// `promotion_link` já vem com o seu tracking ID de afiliado.
const crypto = require('node:crypto');
const { createOffer } = require('./offer');

const ENDPOINT = 'https://api-sg.aliexpress.com/sync';
const METHOD = 'aliexpress.affiliate.hotproduct.query';

/** Assinatura HMAC-SHA256: parâmetros ordenados, concatenados chave+valor. */
function aliexpressSign(params, secret) {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}${params[k]}`)
    .join('');
  return crypto.createHmac('sha256', secret).update(base).digest('hex').toUpperCase();
}

function mapAliexpressProduct(p, category) {
  return createOffer({
    id: p.product_id,
    title: p.product_title,
    store: 'AliExpress',
    price: p.target_sale_price ?? p.sale_price,
    originalPrice: p.target_original_price ?? p.original_price,
    image: p.product_main_image_url,
    link: p.promotion_link,
    category,
  });
}

async function fetchAliexpress({ appKey, secret, trackingId, keywords }) {
  const results = [];
  for (const { keyword, category } of keywords) {
    const params = {
      app_key: appKey,
      method: METHOD,
      sign_method: 'sha256',
      timestamp: String(Date.now()),
      keywords: keyword,
      tracking_id: trackingId,
      target_currency: 'BRL',
      target_language: 'PT',
      ship_to_country: 'BR',
      page_size: '30',
      sort: 'LAST_VOLUME_DESC',
    };
    const body = new URLSearchParams({ ...params, sign: aliexpressSign(params, secret) });
    const res = await fetch(ENDPOINT, { method: 'POST', body });
    if (!res.ok) throw new Error(`AliExpress HTTP ${res.status} para "${keyword}"`);
    const json = await res.json();
    if (json.error_response) throw new Error(`AliExpress: ${json.error_response.msg}`);
    const products =
      json.aliexpress_affiliate_hotproduct_query_response?.resp_result?.result?.products?.product ?? [];
    results.push(...products.map((p) => mapAliexpressProduct(p, category)));
  }
  return results.filter(Boolean);
}

module.exports = { fetchAliexpress, aliexpressSign, mapAliexpressProduct };
