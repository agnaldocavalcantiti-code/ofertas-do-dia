// Ofertas cadastradas à mão (Amazon, Mercado Livre, Magalu...).
// Essas lojas não liberam busca automática para afiliados iniciantes,
// então você cola aqui o link de afiliado gerado no painel de cada uma.
const fs = require('node:fs');
const { createOffer } = require('./offer');

function loadManualOffers(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const list = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  if (!Array.isArray(list)) throw new Error(`${filePath} precisa ser uma lista []`);
  const now = Date.now();
  return list
    .filter((o) => !o.hidden) // escondida pela atualização de preços (subiu ou saiu do ar)
    .filter((o) => !o.expiresAt || new Date(o.expiresAt).getTime() > now)
    .map((o) => createOffer(o))
    .filter(Boolean);
}

module.exports = { loadManualOffers };
