import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFeed, describeDrops, listFavoriteItems, parseFavorites, toggleFavorite } from '../src/favorites.ts';
import { parseOffer, type Offer } from '../src/offers.ts';

function offer(id: string, price: number): Offer {
  return parseOffer({ id, title: `Produto ${id}`, store: 'Shopee', price, link: 'https://s.shopee.com.br/a' })!;
}

test('toggleFavorite salva com o preço atual e remove no segundo toque', () => {
  const saved = toggleFavorite([], offer('a', 50));
  assert.equal(saved[0].savedPrice, 50);
  assert.deepEqual(toggleFavorite(saved, offer('a', 40)), []);
});

test('applyFeed avisa a queda uma vez e só repete se baixar mais', () => {
  const saved = toggleFavorite([], offer('a', 100));
  const first = applyFeed(saved, [offer('a', 80)]);
  assert.deepEqual(first.drops.map((d) => [d.previousPrice, d.offer.price]), [[100, 80]]);
  assert.equal(applyFeed(first.favorites, [offer('a', 80)]).drops.length, 0);
  const backUp = applyFeed(first.favorites, [offer('a', 100)]);
  assert.equal(applyFeed(backUp.favorites, [offer('a', 80)]).drops.length, 0);
  assert.equal(applyFeed(backUp.favorites, [offer('a', 70)]).drops[0].previousPrice, 80);
});

test('applyFeed mantém o favorito que saiu da lista e ignora aumento de preço', () => {
  const saved = toggleFavorite([], offer('a', 100));
  assert.deepEqual(applyFeed(saved, []), { favorites: saved, drops: [] });
  const raised = applyFeed(saved, [offer('a', 120)]);
  assert.equal(raised.drops.length, 0);
  assert.equal(raised.favorites[0].offer.price, 120);
  assert.equal(raised.favorites[0].savedPrice, 100);
});

test('listFavoriteItems mostra a queda desde que salvou e quem saiu da lista', () => {
  const saved = toggleFavorite(toggleFavorite([], offer('a', 100)), offer('b', 30));
  const { favorites } = applyFeed(saved, [offer('a', 80)]);
  const items = listFavoriteItems(favorites, [offer('a', 80)]);
  assert.deepEqual(
    items.map((i) => [i.favorite.offer.id, i.isListed, i.drop]),
    [['b', false, null], ['a', true, 20]],
  );
});

test('parseFavorites lê o que foi gravado e descarta dados corrompidos', () => {
  const saved = toggleFavorite([], offer('a', 100));
  assert.deepEqual(parseFavorites(JSON.stringify(saved)), saved);
  assert.deepEqual(parseFavorites(null), []);
  assert.deepEqual(parseFavorites('{quebrado'), []);
  assert.deepEqual(parseFavorites('{}'), []);
  assert.deepEqual(parseFavorites('[null, 1, {"offer": {}}]'), []);
  const partial = parseFavorites(JSON.stringify([{ offer: offer('a', 9), savedPrice: 'x' }]));
  assert.deepEqual([partial[0].savedPrice, partial[0].alertPrice], [9, 9]);
});

test('describeDrops resume uma ou várias quedas', () => {
  assert.equal(describeDrops([]), null);
  const one = describeDrops([{ offer: offer('a', 80), previousPrice: 100 }]);
  assert.match(one!.body, /Produto a: de R\$\s?100,00 por R\$\s?80,00/);
  const many = describeDrops([
    { offer: offer('a', 80), previousPrice: 100 },
    { offer: offer('b', 10), previousPrice: 20 },
  ]);
  assert.equal(many!.title, '2 favoritos baixaram de preço');
});
