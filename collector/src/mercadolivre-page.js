// Extrai nome, preço e imagem da página que o link de afiliado do Mercado Livre abre.
// A página traz os produtos em JSON ("polycards"); o produto do link é o card "card-featured".
// Se esse JSON mudar, cai no plano B: as meta tags og:title / og:image.

const IMAGE_BASE = 'https://http2.mlstatic.com/D_NQ_NP_2X_';

/** Lê o array JSON que começa em `start` (respeitando strings e escapes). */
function sliceJsonArray(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') i += 1;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === '[' || ch === '{') depth += 1;
    else if (ch === ']' || ch === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function findPolycards(html) {
  const marker = '"polycards":';
  let from = html.indexOf(marker);
  const cards = [];
  while (from !== -1) {
    const json = sliceJsonArray(html, from + marker.length);
    if (json) {
      try {
        cards.push(...JSON.parse(json));
      } catch {
        // bloco ilegível: ignora e tenta o próximo
      }
    }
    from = html.indexOf(marker, from + marker.length);
  }
  return cards;
}

function component(card, type) {
  return (card.components ?? []).find((c) => c.type === type)?.[type];
}

/** Preço com centavos: o card arredonda, mas "10x de 254,89 sem juros" revela 2.548,90. */
function exactPrice(price) {
  const value = price?.current_price?.value;
  if (typeof value !== 'number') return null;
  const inst = price.installments;
  const count = Number(/^(\d+)x/.exec(inst?.text ?? '')?.[1]);
  const each = inst?.values?.[0]?.price?.value;
  if (inst?.no_interest && count > 0 && typeof each === 'number') {
    const total = Math.round(count * each * 100) / 100;
    if (total >= value && total - value < 1) return total;
  }
  return value;
}

function formatBRL(value) {
  return `R$ ${value.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

/** "10x {price} sem juros" + 254.89  ->  "10x R$ 254,89 sem juros" */
function installmentsText(inst) {
  const each = inst?.values?.[0]?.price?.value;
  if (!inst?.text || typeof each !== 'number' || !/^\d+x\b/.test(inst.text)) return null;
  const text = inst.text.replace('{price}', formatBRL(each));
  return text.includes('{') ? null : text; // sobrou marcador que não sabemos preencher
}

/** "Por TNT Info {icon_cockade}"  ->  "TNT Info" */
function sellerName(text) {
  if (typeof text !== 'string') return null;
  const name = text.replace(/\{[^}]*\}/g, '').replace(/^Por\s+/i, '').trim();
  return name || null;
}

function fromPolycard(card) {
  const price = component(card, 'price');
  const signal = card.metadata?.signal ?? {};
  const pictureId = card.pictures?.pictures?.[0]?.id;
  return {
    id: card.metadata?.product_id ?? card.metadata?.id ?? null,
    title: component(card, 'title')?.text ?? null,
    price: exactPrice(price),
    originalPrice: price?.previous_price?.value ?? null,
    image: pictureId ? `${IMAGE_BASE}${pictureId}-F.webp` : null,
    categoryId: card.metadata?.category_id ?? null,
    seller: sellerName(component(card, 'seller')?.text),
    officialStore: signal.official_store === true,
    installments: installmentsText(price?.installments),
    freeShipping: signal.ship_fs === true,
    rating: typeof signal.reviews_rating === 'number' ? signal.reviews_rating : null,
    soldCount: typeof signal.sales === 'number' ? signal.sales : null,
  };
}

function metaContent(html, property) {
  const re = new RegExp(`<meta[^>]+(?:property|name)="${property}"[^>]+content="([^"]*)"`, 'i');
  return re.exec(html)?.[1] ?? null;
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function fromMetaTags(html) {
  const ogTitle = metaContent(html, 'og:title');
  if (!ogTitle) return null;
  const match = /^(.*) - R\$ ([\d.]+(?:,\d{2})?)$/.exec(decodeEntities(ogTitle));
  const price = match ? Number(match[2].replace(/\./g, '').replace(',', '.')) : null;
  return {
    id: null,
    title: match ? match[1] : decodeEntities(ogTitle),
    price,
    originalPrice: null,
    image: metaContent(html, 'og:image'),
    categoryId: null,
    seller: null,
    officialStore: false,
    installments: null,
    freeShipping: false,
    rating: null,
    soldCount: null,
  };
}

/** Retorna { id, title, price, originalPrice, image, categoryId } ou lança erro. */
function parseMercadoLivrePage(html) {
  const cards = findPolycards(html);
  const featured =
    cards.find((c) => String(c.metadata?.url_fragments ?? '').includes('card-featured')) ?? null;
  const data = featured ? fromPolycard(featured) : fromMetaTags(html);
  if (!data || !data.title || !data.price) {
    throw new Error('Não encontrei nome e preço na página. O link é de um produto do Mercado Livre?');
  }
  return data;
}

module.exports = { parseMercadoLivrePage, exactPrice, sliceJsonArray };
