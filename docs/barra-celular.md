# Celular: barra de vidro, topo e gavetas

Vale até 768px. No computador e no tablet nada muda (barra lateral e barra do topo).

## Barra de vidro (`MobileTabBar`)

[MobileTabBar.vue](../src/components/layout/MobileTabBar.vue) fica no `DefaultLayout`, flutuando embaixo.

- **Abas:** as três primeiras telas do menu que a pessoa pode abrir (normalmente Resumo, Calendário e Atendimentos) e **Menu**, que abre a barra lateral de sempre. Regra em [mobileTabs.ts](../src/components/layout/mobileTabs.ts), a partir de `sidebarSections.ts`. Tela fora da barra acende o Menu.
- **Lente:** marca a aba aberta e tem a largura do nome dela. Cresce no toque, segue o dedo e abre a aba onde ele soltar.
- **"+":** Novo agendamento, Novo paciente e Bloquear horário, cada um só com a permissão. Sem nenhuma, o "+" não existe.
- **Bolinha vermelha:** em Resumo, aviso não lido; em Menu, WhatsApp com erro.
- **Some** na tela cheia (atendimento, editor de workflow), dentro de uma conversa do chat e enquanto o teclado está aberto.
- **Formulário com botões presos embaixo** (novo paciente, editar a ficha): a página põe a classe `takes-bottom` no formulário; a barra sai, a folga do fim da página some e os botões vão até o fim da tela. No computador, a mesma classe sobe os botões da Lia e do chat, para não cobrirem o Salvar.

### Novo agendamento

O "+" é o caminho único no celular. Resumo, Calendário e Atendimentos recebem `?create=1` e abrem a própria gaveta (`useCreateFromQuery`), para se atualizarem ao salvar; nas outras telas abre a do layout. Tela nova com gaveta própria: usar `useCreateFromQuery` e entrar em `ownSchedule`, no `DefaultLayout`.
O botão da tela que repete o "+" leva a classe `in-tab-bar` e some no celular.

### Espaço embaixo

A barra põe `has-floating-toolbar` e `has-tab-bar` no `body` e mede `--lia-toolbar-offset` (do rodapé até o topo dela). Lia, chat, atendimento minimizado e barra de seleção sobem com isso. A página rola por trás do vidro e ganha a folga no fim da rolagem; tela `noPadding` ganha `padding-bottom`, menos o Calendário, que põe a folga dentro da grade.
Camada: `z-index` 950, acima da página e abaixo de menus (1000+), Lia e chat (3000) e gavetas (7000).

## Topo

Não há barra em cima: a tela começa no título. A busca e o sino ficam ao lado da saudação do Resumo ([MobileHomeActions.vue](../src/components/layout/MobileHomeActions.vue)). A `TopBar` continua montada, escondida, porque a janela de busca é dela (`provide('openSearch')`).

**App instalado:** a faixa da hora e da bateria é branca com letra escura.

- **iPhone (iOS 26 ou mais novo):** ignora `theme-color` e pinta a faixa com a cor de um elemento preso no topo. É o `.status-strip`, no `App.vue`: precisa ser um elemento de verdade (não `::before`), `position: fixed`, largura toda, mais de 10px de altura e fundo opaco. Só existe no app instalado e fica atrás da página (`z-index: -1`), para nunca aparecer como uma barra.
- **iPhone com iOS 26.1:** o próprio sistema desenha a faixa, fora do alcance da página ([defeito 301994 do WebKit](https://bugs.webkit.org/show_bug.cgi?id=301994)). Conteúdo atrás dela (transparente) não é possível nessa versão. A cor sem a etiqueta ainda precisa ser confirmada em aparelho.
- **Sem `apple-mobile-web-app-status-bar-style`:** a Apple mandou tirar essa etiqueta; sem ela a faixa pega a cor da página ([WebKit 317153](https://bugs.webkit.org/show_bug.cgi?id=317153)). Não recolocar. O fundo branco de `html` e `body` vem no `index.html`, antes do CSS.
- **Android:** `theme_color` do manifesto (`vite.config.ts`).

A cor da clínica não pinta a faixa. O aparelho guarda ícone e configuração de quem já instalou: para ver a mudança, pode ser preciso remover e adicionar de novo.

**Ícone:** `public/apple-touch-icon.png` (iPhone) e `public/icon-512.png` (Android), logo azul em fundo branco **sem transparência**; com transparência, o aparelho põe fundo preto.

## Tela presa

Até 1024px, com o `DefaultLayout`, a página não rola nem estica: a altura desconta as áreas da câmera e da barra de início (`--safe-top` e `--safe-bottom`) e quem rola é o conteúdo. No Calendário, só a grade; cabeçalho e dias ficam parados. Tela nova usa essas variáveis, não soma `100dvh` com a área segura.

Toque duplo não dá zoom (`touch-action: manipulation`) e segurar um botão não seleciona o texto. No navegador a pinça continua, por acessibilidade.

**No app instalado não há zoom nenhum** ([appZoom.js](../src/services/appZoom.js)): `viewport` sem escala, `touch-action` só de rolagem e bloqueio da pinça e do toque duplo fora de botões. Fotos e montagens têm zoom próprio e continuam. Quem precisa ampliar usa o Zoom do aparelho (Ajustes → Acessibilidade).

## Troca de tela

A página entra pelo lado da aba escolhida; nas telas fora da barra, sobe de leve. 300ms, sem animação com `prefers-reduced-motion`.

## Gavetas

`SideDrawer` (e todo `StepDrawer`) sobe de baixo, com cantos de 24px em cima e uma fresta da tela de trás. Conteúdo, etapas e rodapé não mudam.

## Vidro (`LiquidGlass`)

[LiquidGlass.vue](../src/components/global/LiquidGlass.vue), só para o que flutua sobre a página no celular. `radius`, `bend` (quanto a borda puxa o que está atrás) e `frosted` (leitoso, para listas).

A técnica vem do [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass) (MIT), que é feito para React e WebGL; aqui é um filtro SVG no `backdrop-filter`, sem dependência nova. Navegadores Chromium (Android) dobram a imagem na borda. O Safari do iPhone não aceita esse filtro e mostra o vidro fosco, com o mesmo brilho e sombra. Com `prefers-reduced-transparency`, fica branco sólido.

## Testes

`npm run test:sidebar` (`tests/mobile-tab-bar.spec.js`). Prévia: `npm run dev:system-preview`, botão Celular.
