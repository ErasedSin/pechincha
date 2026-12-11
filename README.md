# Pechincha

Compara preço de mercado e de combustível perto de você e mostra a **economia de verdade**: a diferença de preço menos o que você gasta indo e voltando.

**Abrir o app:** https://erasedsin.github.io/pechincha/

**App para Android:** [baixar o APK](https://github.com/ErasedSin/pechincha/releases/latest/download/Pechincha.apk). No iPhone, use "Adicionar à Tela de Início" no Safari.

## O que ele faz

- **Combustível.** Preços reais de cerca de 7.500 postos em 390 cidades, do levantamento semanal da ANP. Ele mostra os postos perto de você, do mais em conta para o mais caro, já somando a ida e a volta. Por exemplo: se um posto 3 km mais longe é R$ 0,10 mais barato, para 40 litros você economiza R$ 4,00, mas gasta uns R$ 3,80 para ir e voltar. Ele avisa quando não compensa. Também tem gás de cozinha (botijão 13 kg).
- **Lista de compras.** Você monta a lista e ele diz em qual mercado ela sai mais barata, contando o deslocamento. Também diz se vale a pena dividir a compra entre dois mercados.
- **Mercados.** Os mercados, atacarejos, hortifrútis, açougues e padarias perto de você aparecem sozinhos (OpenStreetMap). Você anota os preços e a tabela mostra o mais barato de cada produto em verde.
- **Ler nota fiscal.** Aponte a câmera pro QR Code do cupom (NFC-e) e ele anota todos os preços da compra de uma vez. Nos estados em que o site da Receita deixa (RS, PE, AL, MS e outros), ele lê sozinho pelo servidor. Onde o site bloqueia robôs ou pede captcha (SP, MG, PR, BA), você abre a nota, copia o texto da página e cola no app, que lê do mesmo jeito.
- **Compartilhar.** Em Ajustes dá para salvar os preços num arquivo e mandar para alguém abrir no app dele.

## De onde vêm os dados

| Dado | Fonte | Atualização |
| --- | --- | --- |
| Preço dos combustíveis | [ANP, Levantamento de Preços de Combustíveis](https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas) | Toda semana, sozinho (GitHub Actions, sábado) |
| Local dos postos | Endereço da ANP convertido em coordenadas pelo [Nominatim](https://nominatim.org/) (OpenStreetMap) | Só os postos novos, toda semana |
| Preço do mercado | Quem usa o app anota | Na hora |
| Mercados perto | [OpenStreetMap](https://www.openstreetmap.org/copyright) pela [Overpass API](https://overpass-api.de/) | Na hora |
| Preços da nota fiscal | Página pública da NFC-e na Sefaz do estado, lida por `servidor/worker.js` | Na hora |
| Mapa | © colaboradores do [OpenStreetMap](https://www.openstreetmap.org/copyright) | |

A ANP pesquisa uma amostra de postos, não todos. Distância é em linha reta vezes 1,3, que fica perto do caminho real pelas ruas.

## Como funciona

É um site estático (HTML, CSS e JavaScript, sem framework) que funciona offline depois de aberto uma vez. Os dados do usuário ficam só no celular dele (`localStorage`).

```
index.html, style.css, app.js   o app
sw.js, manifest.webmanifest     funcionar offline e instalar no celular
data/combustivel/               preços da ANP por estado (UF.json) e coordenadas (geo.json)
tools/atualizar_anp.py          baixa a planilha da semana e gera os JSON
tools/geocodificar.py           acha as coordenadas dos postos novos
servidor/worker.js              lê a nota fiscal (Cloudflare Worker, não guarda nada)
servidor/wrangler.toml          publicar o servidor: cd servidor && npx wrangler deploy
```

Atualizar na mão:

```sh
python tools/atualizar_anp.py
python tools/geocodificar.py
```

Testar no PC:

```sh
python -m http.server 8790
```

e abra http://localhost:8790.

## Próximos passos

- Preços de mercado compartilhados entre todo mundo (precisa de um servidor).
- Distância pelas ruas de verdade, em vez da estimativa.

## Licença

MIT
