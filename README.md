# Ofertas do Dia — app de promoções com links de afiliado (Android e iOS)

## Como funciona

```
 Shopee / AliExpress (APIs de afiliado)  +  suas ofertas manuais (Amazon, Mercado Livre...)
                     │
                     ▼
  GitHub Actions roda o coletor a cada 3 h  ──►  offers.json no GitHub Pages (grátis)
                                                        │
                                                        ▼
                                     App (Android/iOS) mostra as ofertas
                                                        │
                       usuário toca "Ver oferta" ──► abre a loja pelo SEU link de afiliado
                                                        │
                                                        ▼
                                  a loja registra a compra e paga a SUA comissão
```

- `collector/` — busca as ofertas e gera o `offers.json` (Node, sem dependências).
- `app/` — o aplicativo (Expo / React Native, um código para Android e iOS).
- `.github/workflows/collect-offers.yml` — a automação gratuita que atualiza as ofertas.

## Passo 1 — Cadastre-se nos programas de afiliados (é isso que gera a comissão)

| Loja | Onde se cadastrar | Busca automática? |
|---|---|---|
| Shopee | affiliate.shopee.com.br → depois peça acesso à **Open API** | Sim |
| AliExpress | portals.aliexpress.com → crie um app no **Open Platform** e um *tracking ID* | Sim |
| Amazon | associados.amazon.com.br | Manual (a API só libera depois de 3 vendas) |
| Mercado Livre | afiliados.mercadolivre.com.br | Manual (gere o link no painel) |

As comissões são pagas **pelas lojas**, na conta que você cadastrar em cada programa.
O app só garante que toda compra feita por ele passe pelo seu link.

## Passo 2 — Coloque o projeto no GitHub e ative a automação

1. Crie um repositório no GitHub e envie esta pasta.
2. Em **Settings → Pages**, escolha *Source: GitHub Actions*.
3. Em **Settings → Secrets and variables → Actions**, cadastre as chaves que você tiver:
   `SHOPEE_APP_ID`, `SHOPEE_SECRET`, `ALIEXPRESS_APP_KEY`, `ALIEXPRESS_SECRET`, `ALIEXPRESS_TRACKING_ID`.
   Lojas sem chave são simplesmente ignoradas.
4. Em **Actions → Coletar ofertas → Run workflow**, rode a primeira vez.
   O endereço gerado será `https://SEU-USUARIO.github.io/SEU-REPOSITORIO/offers.json`.

Para mudar o que é buscado, edite `collector/keywords.json`.

### Cadastrar oferta do Mercado Livre só com o link

```powershell
cd collector
npm run add -- https://meli.la/SEU-LINK
npm run collect
```

O comando preenche sozinho: nome, preço (com centavos), foto, parcelas, vendedor, frete grátis,
avaliação, vendidos, categoria e validade (7 dias). Opções:
`--categoria "Casa"`, `--cupom CUPOM10`, `--dias 3`. Rodar de novo com o mesmo link atualiza o preço.
Cada cadastro abre o link uma vez (conta 1 clique no painel, como se você abrisse).

### Preços conferidos 2 vezes ao dia

A cada coleta, se a última conferência tiver 10 horas ou mais (na prática, 2 vezes ao dia), a automação abre o link de cada oferta do Mercado Livre e atualiza o preço:

- preço igual ou menor que o do cadastro: o app mostra o preço novo (se o anúncio não tiver preço antigo e o preço caiu, o do cadastro aparece riscado);
- preço maior que o do cadastro: a oferta some do app (fica com `"hidden": true`) e volta sozinha se o preço cair de novo;
- produto fora do ar: a oferta some do app;
- página não abriu: a oferta fica como estava.

Cada conferência abre o seu link de afiliado, então conta 1 clique no painel por oferta, 2 vezes ao dia.
Para conferir na hora: **Actions → Coletar ofertas → Run workflow** e marque *Conferir os preços*.
A automação grava os preços em `manual-offers.json`, então rode `git pull` antes de cadastrar ofertas novas.

Para editar à mão, use `collector/manual-offers.json` (modelo em `manual-offers.example.json`).

### Gerar o post do WhatsApp com as melhores ofertas

```bash
cd collector
npm run post                         # 5 ofertas com 30%+ de desconto
npm run post -- --qtd 3 --min 50     # 3 ofertas com 50%+
npm run post -- --categoria Casa     # só de uma categoria
npm run post -- --repetir            # inclui ofertas já postadas
```

O texto sai pronto com a formatação do WhatsApp (negrito, preço antigo riscado, aviso de afiliado), é **copiado para a área de transferência** e salvo em `collector/post-whatsapp.txt`. Ofertas já postadas ficam de fora por 3 dias, para o canal não repetir. Antes de postar, confira se o preço ainda vale.

## Passo 3 — Rode o app no seu celular

```powershell
cd app
copy .env.example .env   # e coloque o endereço do offers.json
npm install
npx expo start
```

Instale o app **Expo Go** no celular e leia o QR code que aparece no terminal.

## Passo 4 — Publique nas lojas

```powershell
npm install -g eas-cli
cd app
eas login
eas build --platform android   # gera o .aab para o Google Play
eas build --platform ios       # gera o app para a App Store
eas submit
```

O identificador do app é `com.agnaldocavalcanti.ofertasdodia` e não pode mudar depois da primeira publicação.
A chave de assinatura fica guardada na sua conta Expo: não coloque chave nem senha no repositório.

### Favoritos e alerta de queda de preço

Os favoritos ficam só no aparelho. Com o alerta ligado, o app confere a lista a cada 6 horas ou mais (o Android decide
a hora exata, conforme bateria e internet) e mostra uma notificação se um favorito baixar. Não há servidor nem custo.

## Custos (o que é grátis e o que não é)

- Grátis: GitHub, GitHub Actions, GitHub Pages, Expo, as APIs de afiliado e o plano gratuito de builds do EAS.
- **Google Play:** taxa única de US$ 25 para a conta de desenvolvedor.
- **App Store:** US$ 99 por ano (Apple Developer Program), e o build para iOS exige essa conta.
- Alternativa sem custo nenhum: no Android, distribuir o APK direto (fora da Play Store).

## Cuidados importantes

- **A Apple rejeita apps que são "só uma lista de links"** (diretrizes 4.2 e 4.3). Para aumentar a chance de aprovação,
  adicione recursos próprios: favoritos, alertas de queda de preço, notificações de ofertas.
- O aviso "este app contém links de afiliado" já aparece na tela: ele é exigido pelos programas e pelo Código de Defesa do Consumidor (transparência).
- Mantenha preços e cupons atualizados. Oferta errada gera reclamação e pode fazer a loja cancelar sua conta de afiliado.
- Nunca coloque as chaves das APIs dentro do app: elas ficam só nos Secrets do GitHub.

## Testes

```powershell
cd collector; npm test
cd app; npm test; npm run typecheck
```
