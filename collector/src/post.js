// Monta o post do WhatsApp com as melhores ofertas do dia:
//   npm run post -- [--min 30] [--qtd 5] [--categoria Casa] [--repetir]
// Lê public/offers.json, pula ofertas postadas nos últimos dias (collector/.posted.json),
// grava o texto em collector/post-whatsapp.txt e copia para a área de transferência (Windows).
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const FEED_FILE = path.join(ROOT, 'public', 'offers.json');
const POSTED_FILE = path.join(ROOT, 'collector', '.posted.json');
const OUTPUT_FILE = path.join(ROOT, 'collector', 'post-whatsapp.txt');
const NO_REPEAT_DAYS = 3;
const TITLE_MAX = 60;
const DEFAULTS = Object.freeze({ min: 30, qtd: 5, categoria: null, repetir: false });
const DAY_MS = 24 * 60 * 60 * 1000;

function normalize(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function formatBRL(value) {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Título curto: corta na primeira vírgula/parêntese e no limite, sem quebrar palavra. */
function shortTitle(title, max = TITLE_MAX) {
  const head = title.split(/[,(]/)[0].trim();
  if (head.length <= max) return head;
  const cut = head.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 0 ? cut.slice(0, lastSpace) : head.slice(0, max)).trim();
}

/** Maiores descontos acima de `min`, fora os já postados, opcionalmente de uma categoria. */
function selectOffers(offers, { min, qtd, categoria = null, postedIds }) {
  const wanted = categoria ? normalize(categoria) : null;
  return offers
    .filter((o) => (o.discount ?? 0) >= min)
    .filter((o) => !postedIds.has(o.id))
    .filter((o) => !wanted || normalize(o.category ?? '') === wanted)
    .sort((a, b) => (b.discount ?? 0) - (a.discount ?? 0))
    .slice(0, qtd);
}

function formatOffer(o) {
  const hasOld = typeof o.originalPrice === 'number' && o.originalPrice > o.price && o.discount > 0;
  const price = hasOld
    ? `💰 ~${formatBRL(o.originalPrice)}~ por *${formatBRL(o.price)}* (-${o.discount}%)`
    : `💰 *${formatBRL(o.price)}*`;
  const lines = [`✅ *${shortTitle(o.title)}*`, price];
  if (o.freeShipping) lines.push('🚚 Frete grátis');
  if (o.coupon) lines.push(`🎟️ Cupom: *${o.coupon}*`);
  lines.push(`👉 ${o.link}`);
  return lines.join('\n');
}

function buildPost(offers) {
  return [
    '🔥 *OFERTAS DO DIA* 🔥',
    ...offers.map(formatOffer),
    '_Links de afiliado: posso receber comissão, sem custo extra para você._',
  ].join('\n\n');
}

/** Novo registro com as ofertas marcadas como postadas na data `today` (AAAA-MM-DD). */
function markPosted(log, offers, today) {
  return { ...log, ...Object.fromEntries(offers.map((o) => [o.id, today])) };
}

/** Mantém só o que foi postado há menos de `days` dias. */
function prunePosted(log, today, days = NO_REPEAT_DAYS) {
  const limit = Date.parse(today) - days * DAY_MS;
  return Object.fromEntries(Object.entries(log).filter(([, date]) => Date.parse(date) > limit));
}

function readPositiveInt(value, flag) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) throw new Error(`${flag} precisa ser um número inteiro (recebi "${value}")`);
  return n;
}

function parsePostArgs(argv) {
  const opts = { ...DEFAULTS };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--repetir') opts.repetir = true;
    else if (flag === '--min') opts.min = readPositiveInt(argv[++i], '--min');
    else if (flag === '--qtd') opts.qtd = readPositiveInt(argv[++i], '--qtd');
    else if (flag === '--categoria') opts.categoria = argv[++i] ?? null;
    else throw new Error(`Opção desconhecida: ${flag}`);
  }
  return opts;
}

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function copyToClipboard(file) {
  if (process.platform !== 'win32') return false;
  try {
    execFileSync(
      'powershell',
      ['-NoProfile', '-Command', 'Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 -LiteralPath $env:POST_FILE)'],
      { env: { ...process.env, POST_FILE: file }, stdio: 'ignore' },
    );
    return true;
  } catch {
    return false;
  }
}

function main() {
  const opts = parsePostArgs(process.argv.slice(2));
  const feed = readJson(FEED_FILE, null);
  if (!feed) throw new Error('public/offers.json não existe. Rode "npm run collect" antes.');

  const today = new Date().toISOString().slice(0, 10);
  const log = prunePosted(readJson(POSTED_FILE, {}), today);
  const postedIds = opts.repetir ? new Set() : new Set(Object.keys(log));
  const picked = selectOffers(feed.offers, { ...opts, postedIds });

  if (picked.length === 0) {
    console.log(`Nenhuma oferta nova com ${opts.min}%+ de desconto. Tente --min menor ou --repetir.`);
    return;
  }

  const text = buildPost(picked);
  fs.writeFileSync(OUTPUT_FILE, `${text}\n`);
  fs.writeFileSync(POSTED_FILE, `${JSON.stringify(markPosted(log, picked, today), null, 2)}\n`);

  console.log(`${text}\n`);
  const copied = copyToClipboard(OUTPUT_FILE);
  console.log(copied ? '✔ Copiado! É só colar no WhatsApp.' : `✔ Texto salvo em ${OUTPUT_FILE}`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`✖ ${error.message}`);
    process.exit(1);
  }
}

module.exports = { shortTitle, selectOffers, buildPost, markPosted, prunePosted, parsePostArgs };
