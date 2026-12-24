// Formato único de oferta usado pelo app, independente da loja de origem.

const MAX_OFFERS = 1300;

function toNumber(value) {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

const MAX_RATING = 5;

/** Nota de 0 a 5; zero significa "ainda sem avaliações" e vira null. */
function toRating(value) {
  const n = toNumber(value);
  return n !== null && n > 0 && n <= MAX_RATING ? n : null;
}

function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Valida e normaliza uma oferta. Retorna null se faltar algo essencial. */
function createOffer(raw) {
  const price = toNumber(raw.price);
  const originalPrice = toNumber(raw.originalPrice);
  if (!raw.id || !raw.title || !raw.store) return null;
  if (price === null || price <= 0) return null;
  if (!isHttpUrl(raw.link)) return null;

  const hasDiscount = originalPrice !== null && originalPrice > price;
  const discount = hasDiscount ? Math.round((1 - price / originalPrice) * 100) : 0;

  return Object.freeze({
    id: `${raw.store}:${raw.id}`,
    title: String(raw.title).trim().slice(0, 200),
    store: raw.store,
    price: Math.round(price * 100) / 100,
    originalPrice: hasDiscount ? Math.round(originalPrice * 100) / 100 : null,
    discount,
    image: isHttpUrl(raw.image) ? raw.image : null,
    link: raw.link,
    category: raw.category ? String(raw.category).trim() : 'Geral',
    coupon: raw.coupon ? String(raw.coupon).trim() : null,
    expiresAt: isIsoDate(raw.expiresAt) ? raw.expiresAt : null,
    seller: raw.seller ? String(raw.seller).trim().slice(0, 80) : null,
    officialStore: raw.officialStore === true,
    installments: raw.installments ? String(raw.installments).trim().slice(0, 80) : null,
    freeShipping: raw.freeShipping === true,
    rating: toRating(raw.rating),
    soldCount: toNumber(raw.soldCount),
  });
}

function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}

function byBestDiscount(a, b) {
  return b.discount - a.discount || a.price - b.price;
}

/**
 * Remove duplicadas, ordena pelo maior desconto e limita o total.
 * As ofertas de `guaranteed` (as manuais) ocupam as vagas primeiro; `lists` completa o resto.
 */
function mergeOffers(lists, { guaranteed = [], limit = MAX_OFFERS } = {}) {
  const seen = new Set();
  const pickBest = (offers, slots) => {
    const unique = offers.filter((offer) => {
      if (!offer || seen.has(offer.id)) return false;
      seen.add(offer.id);
      return true;
    });
    return unique.sort(byBestDiscount).slice(0, slots);
  };

  const kept = pickBest(guaranteed, limit);
  const rest = pickBest(lists.flat(), limit - kept.length);
  return [...kept, ...rest].sort(byBestDiscount);
}

module.exports = { createOffer, mergeOffers, toNumber, isHttpUrl, MAX_OFFERS };
