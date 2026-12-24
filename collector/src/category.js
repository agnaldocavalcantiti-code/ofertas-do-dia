// Categoria do app a partir do título do produto.

// Palavra no título -> categoria do app (primeira que bater).
// As 5 primeiras linhas vêm antes de todas: "processador de alimentos" é Casa, não Informática;
// Informática vem antes de Games: "pasta térmica para PS4" é Informática.
const CATEGORY_KEYWORDS = [
  ['Infantil', ['blocos de montar', 'bloco de construção', 'montessori', 'tatame', 'busy book', 'quebra cabeça', 'quebra-cabeça', 'infantil', 'mordedor', 'massinha', 'carrinho']],
  ['Casa', ['processador de alimentos', 'multiprocessador', 'triturador', 'picador', 'moedor', 'ralador', 'fatiador', 'cortador de legumes', 'mixer', 'decorativ', 'decoração', 'cesto', 'sapateira', 'prateleira', 'armazenamento', 'gancho']],
  ['Beleza', ['body splash', 'colônia', 'nariz', 'cutícula', 'unha', 'retinal', 'clareador', 'hidratante', 'sabonete', 'acne', 'colágeno', 'gel de limpeza']],
  ['Moda', ['mochila']],
  ['Eletrônicos', ['caixa de som', 'caixinha de som', 'rádio', 'processador de audio', 'processador de áudio', 'xiaomi', 'redmi', 'smartwatch', 'smart watch']],
  ['Informática', ['placa de vídeo', 'placa gráfica', 'placa grafica', 'placa mãe', 'placa-mãe', 'placa mae', 'notebook', 'ssd', 'processador', 'monitor', 'teclado', 'mouse', 'memória ram', 'gabinete', 'cartão de memória', 'micro sd', 'pendrive', 'pen drive', 'flash drive', 'placa de som', 'ddr3', 'ddr4', 'ddr5', 'nvme', 'geforce', 'radeon']],
  ['Games', ['playstation', 'ps5', 'ps4', 'xbox', 'nintendo', 'joystick', 'dualsense', 'dualshock', 'console', 'gift card', 'razer gold', 'headset gamer', 'fone de ouvido gamer']],
  ['Eletrônicos', ['fone', 'celular', 'smartphone', 'smartwatch', 'carregador', 'tv ', 'smart tv', 'caixa de som', 'tablet', 'iphone']],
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

module.exports = { guessCategory, normalizeText };
