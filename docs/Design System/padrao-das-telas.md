# Padrão das telas novas

Resumo do que o dono do produto aprovou em Atendimentos, Resumo, Calendário e Pacientes, para as próximas telas saírem iguais. Leia inteiro antes de refazer uma tela.

## Onde copiar

| Preciso de | Olhe |
| --- | --- |
| Topo da página, números com barra colorida, lista agrupada, cartão ao lado | `src/views/pages/pacientes/PatientsListView.vue`, `PatientsOverview.vue`, `PatientContacts.vue`, `PatientPeek.vue` |
| Bloco com título e cartão branco | `PatientPanel.vue` (`title`, `hint`, `flush`, slot `actions`) |
| Lista de um lado e item aberto do outro | `PatientSplit.vue` + `PatientSplitRow.vue`; exemplo completo: `PatientBudgetsTab.vue` |
| Busca | `PatientSearch.vue`: lupa que abre no lugar |
| Filtros | `GalleryFilter.vue` e `PatientFilter.vue`: um botão Filtrar; caixinha no computador, `BottomSheet` no celular; datas com `AppPeriodMonth` |
| Colunas (quadro) | `src/views/pages/atendimentos/` (quadro de Atendimentos) |
| Dia, "para resolver", barras | Resumo: `TodayList`, `BarRow` |
| Ícones | `AnimatedIcon` + `animatedIcons.js` (Hugeicons, traço 1.5) |
| Carregando, vazio e erro | `AppSkeleton` na forma da tela; `.note` de `PatientBudgetsTab.vue` |

## Regras

1. **Refazer de verdade.** Repensar o que a tela mostra e em que ordem. Retoque tímido foi rejeitado.
2. **Fundo branco**, blocos em `--ds-surface-subtle` com raio 16px e cartão branco dentro. Título 24px, uma frase curta embaixo.
3. **Nada antigo sobra na tela:** nem caixa de busca, nem fileira de seletores, nem calendário velho, nem tabela cinza com cabeçalho em maiúsculas.
4. **Botões da mesma linha são iguais** em altura, raio e borda (`AppButton size="sm"`; 32px, 40px no celular). Só a cor muda. Um botão principal por tela, com o degradê do `AppButton`; o resto vai para os três pontos.
5. **Cor com função:** ponto, barra ou etiqueta de situação. Cores vivas, nunca apagadas. Sem degradê em cartão, sem cartão cheio de cor, sem linha riscada.
6. **Tudo alinhado:** colunas começam e terminam juntas; nada de bloco branco vazio; a lista rola por dentro, sem empurrar a página.
7. **Pouco texto.** Sem ícone repetido em cada linha, sem frase de efeito, sem painéis iguais lado a lado, sem etiqueta para o que já está óbvio.
8. **Ícone parado** até passar o mouse ou tocar no botão.
9. **Excluir e enviar perguntam antes**, com frase curta.
10. **Não parecer feito por IA:** nada de brilho, roxo com azul de enfeite, emoji, ícone dentro de quadradinho colorido em todo título, três cartões iguais em fila, sombra forte, texto genérico.

## Celular (390px)

- Parece aplicativo: título, ação principal e conteúdo na primeira tela. Nada vaza para o lado.
- Item aberto toma a tela, com um voltar só. Janelas sobem de baixo.
- Alvo do dedo de 40px. A barra de vidro cobre os últimos 90px: o conteúdo precisa de folga.
- Mostrar só o que está preenchido.

## Antes de dizer que está pronto

- Ver em 1280×800, 1920×1000, 1024×768 e 390×844 na prévia: com dados, vazio, carregando, erro, busca sem resultado e item aberto.
- Todas as funções que a tela tinha continuam (compare com o arquivo antigo, botão por botão), com as mesmas permissões.
- Testes da área, `npm run test:design-system` e a montagem passam. Teste antigo que cobrava o visual anterior é atualizado, nunca enfraquecido.
- Documento da tela atualizado na mesma entrega.

## Gráficos

- Cores e letra do sistema, nunca o visual padrão da biblioteca. Uma cor por significado: entrou verde, saiu vermelho, saldo azul, previsto na mesma cor mais clara.
- Entrada e saída lado a lado com uma linha do saldo por cima: dá para ver se o dinheiro sobe ou desce sem fazer conta.
- Rótulo direto no gráfico no lugar de legenda longa. Passar o mouse ou tocar mostra o valor do dia.
- Começar do zero, linhas de grade quase invisíveis e no máximo cinco categorias; o resto vira "Outras".
- Todo gráfico responde uma pergunta escrita no título ("Para onde foi o dinheiro"). Se uma frase ou lista responde melhor, sem gráfico.
