# Celular e desempenho

Teste de 23/12/2026, branch `Beta`. Itens marcados com `[x]` foram corrigidos
e conferidos de novo no mesmo dia.

**Como foi feito:** app compilado e API local, com banco descartável e dados fictícios (72 pacientes, 420 agendamentos).
Chrome simulando celular de 375 px (e 320 px nas telas principais), logado como proprietário. Não foi usado aparelho real nem Safari.

## Desempenho

| Situação (celular simulado, processador 4x mais lento) | Antes | Depois |
| --- | --- | --- |
| Primeiro acesso ao Resumo, 4G lento (1,6 Mbps) | 9,3 s | **4,8 s** |
| Primeiro acesso ao login, 4G lento | 11,1 s | **4,9 s** (formulário em 3,3 s) |
| Primeiro acesso ao Resumo, 4G bom (9 Mbps) | 2,1 s | **1,8 s** |
| Primeiro acesso ao login, 4G bom | 2,2 s | **1,5 s** |
| Código baixado para abrir o Resumo | 1.426 KB | **448 KB** |
| Maior travada ao abrir o Calendário | 464 ms | **cerca de 150 ms** |
| Maior travada ao abrir o Financeiro | 404 ms | **cerca de 200 ms** |

As travadas são o valor típico de aberturas repetidas; na primeira abertura foram 279 e 362 ms. O 4G lento varia: na última medição o Resumo deu 5,1 s.

A API estava na mesma máquina e o Sentry e o Clarity estavam desligados: em produção tende a ser mais lento.

- [x] **D1. Tudo é baixado antes da primeira tela.** O arquivo principal tem 4 MB (1,4 MB comprimido), mais 183 KB de CSS.
  Corrigido: as telas carregam sob demanda. Regras e funcionamento em [Carregamento das telas](../carregamento-telas.md).
- [x] **D2. Telas mais pesadas para abrir:** Calendário (trava de 444 ms) e Financeiro (347 ms). As outras ficam abaixo de 180 ms.
  Corrigido: formatadores de valor e hora criados uma vez só, coluna de filtros do Calendário não montada no celular
  e gráficos do Financeiro depois da primeira pintura.
- [x] **D5. Bandeiras dos países pesam 268 KB comprimidos** (`src/assets/flags`, embutidas no código) e baixam em toda tela com
  telefone. Corrigido: arquivos separados, baixados só quando aparecem.
- [x] **D3. Chamadas repetidas ao abrir:** agendamentos 2x em Calendário e Atendimentos, bloqueios 2x em Calendário,
  situação da assinatura 3x em Assinatura.
  Corrigido: agendamentos e bloqueios 1x; pagamentos 1x; assinatura 2x (uma do aviso geral, outra ao abrir a tela, que precisa do dado atual).
- [x] **D4. `nginx.conf` comprime no nível mínimo** (padrão 1). Corrigido: nível 6. Vale a partir da próxima publicação;
  as medições acima ainda usam o nível 1.

## Privacidade (achado durante a análise)

- [x] **P1. O Sentry grava a tela de 100% das sessões sem esconder textos nem imagens.** Visto no código, sem conferir no painel do Sentry.
  - Onde estava: `src/main.ts` (`maskAllText: false`, `blockAllMedia: false`, `replaysSessionSampleRate: 1.0`).
  - Efeito: se `VITE_SENTRY_DSN` estiver definido em produção, nome, CPF, prontuário e fotos podem ir para um serviço externo (LGPD).
    Também gasta internet e bateria do celular.
  - Corrigido: textos, campos e imagens escondidos, sem corpo das requisições e gravação só quando há erro.
    Falta conferir, nos painéis, o mascaramento do Clarity e se há gravações antigas do Sentry a apagar.

## Visual: atrapalha o uso

- [x] **M1. Mensagens Automáticas: cartões cortados à direita.** O botão de ligar e desligar aparece pela metade (400 px em 341).
  - `MessagesTab.vue:512`: trocar `1fr` por `minmax(0, 1fr)`. Testado na página: resolve.
- [x] **M2. Galeria: filtros saem da tela.** `ClinicGalleryView.vue:954`: `minmax(0, 1fr) minmax(0, 1fr)`. Testado: resolve.
- [x] **M3. Histórico de Atividades: filtro "Tipo" cortado** (vai até 457 px). `AuditLog.vue:582`: empilhar os filtros no celular.
- [x] **M4. Kits, Modelos de Anamnese e Modelos de Termo: tabela de computador no celular.** Nomes cortados e colunas da direita
  escondidas (Kits: 665 px em 341), sem indicar que dá para arrastar. Corrigido: a tabela cabe na tela, com o nome em várias linhas; em Kits, a contagem de itens foi para baixo do nome.
- [x] **M5. Anamneses e Termos: selo de situação fora do alinhamento.** Encosta no telefone, passa da margem e em 320 px sai da tela.
  Falta também espaço entre "Modelo:" e o nome. `AnamnesesListView.vue:353,442` e `ConsentTermsListView.vue:415,505`: usar `gap`,
  deixar o nome encolher e o selo não.
- [x] **M6. Campos com letra menor que 16 px fazem o iPhone dar zoom ao tocar** (regra do Safari; não testado em aparelho):
  novo agendamento, nova conta, novo procedimento, novo produto, novo kit, modelo de mensagem, busca geral, busca em Contas a
  receber e código do país no telefone. Corrigido com uma regra única de 16 px em tela de toque.
- [x] **M7. Abas do paciente: a aba aberta fica escondida.** Em Orçamentos, Galeria, Termos etc. a barra continua no início.
  Corrigido: a barra traz a aba aberta para o centro.
- **M8 (retirado).** A faixa de 88 px no fim das telas é proposital: impede o botão da Lia de cobrir a página
  ([Regras de layout](../regras-layout.md#folga-no-fim-da-página-para-o-botão-da-lia)).

## Visual: botões tortos ou pequenos

O ideal para toque é 44 px; abaixo de 32 px é fácil errar. Os três primeiros já estavam em parte no item V12.

- [x] **B1. Botão de voltar espremido** (26 x 42, oval) em Experiências Conectadas e E-mails, quando o subtítulo tem duas linhas.
  `OptionsModalShell.vue:621`: `flex-shrink: 0`. Testado: volta a 42 x 42.
- [x] **B2. Movimentações:** o link do paciente tem **11 px** de altura; a data muda de posição entre cartões e encosta na borda.
- [x] **B3. Outros alvos pequenos:** caixas de seleção e nome em Pacientes (18 e 15 px), "Sem Kit" em Procedimentos (20 px),
  excluir lote (27 px), Continuar, Reabrir e excluir no Histórico do paciente (28 px), Baixa e Nova Entrada no detalhe do produto (28 px),
  editar e excluir modelo de mensagem (30 px), atualizar Armazenamento (22 px), fechar menu (27 px).
  Corrigido: 44 px, menos o kit em Procedimentos (40 px) e as caixas de seleção, que mantêm o desenho com área de toque de cerca de 36 x 42.
- [x] **B4. Contas a pagar:** o botão "..." fica solto abaixo do selo de situação, em posição diferente em cada cartão.
- [x] **B5. Atendimentos em 320 px:** o seletor de cartões e lista sai da tela.
- [x] **B6. Calendário em 320 px:** a data da barra inferior vira "2...".
- [x] **B7. Página 404:** o título fica por cima do número 404.

## Visual: polimento

- [x] **L1.** Contas a pagar e a receber: cinco filtros empilhados empurram a lista para fora da primeira tela, e o ícone de Status aparece duas vezes.
  Usar o botão "Filtros", como em Pacientes.
- [x] **L2.** Resumo: "Atendiment..." e "Aniversaria..." cortados. Execuções de workflows: "Tod..." nos filtros.
- [x] **L3.** Textos de 10 a 11 px: telefone em Atendimentos, horas do Calendário, etiquetas em Modelos e Movimentações.
- [x] **L4.** Busca geral mostra atalhos de teclado (setas, Enter, Esc) no celular.
- [x] **L5.** Aviso de novidade cobre cerca de 25% da tela até ser dispensado.
- [x] **L6.** Prontuário em atendimento abre em branco, sem texto de orientação, e a barra de formatação corta sem indicar que rola.

## O que está bom

- Computador (1280 px): 12 telas conferidas depois das correções, sem rolagem lateral nem erro.
- Nenhuma tela com a página inteira rolando para o lado e nenhum erro de JavaScript.
- Sem saltos de conteúdo ao carregar (CLS até 0,011).
- Login, cadastro, recuperar senha, anamnese pública, gavetas com etapas, horários e perfil bem ajustados.

## Não testado

Aparelho real, Safari, teclado aberto, fotos na Galeria (sem imagens no banco de teste), editor de workflows,
etapas 2 e 3 das gavetas, checkout, assinatura do termo, onboarding, Lia (desligada), cargo restrito e modo paisagem.
A Ajuda mostrou erro só porque o serviço de vídeos não existe no ambiente de teste.

## O que falta

Conferir em iPhone real (zoom dos campos e teclado aberto) e os itens de "Não testado".
