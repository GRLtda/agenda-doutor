# Regras de layout

Contratos e checklist: [Componentes compartilhados](componentes-compartilhados.md).

Fundações visuais: [Design System](<Design System/README.md>) — bordas,
paleta, fontes e carregamento com skeleton.

Marketing → [Conexão WhatsApp](conexao-whatsapp.md) usa estados reais da integração,
instruções de pareamento e skeleton; não apresenta histórico ou metadados simulados.

- Reutilizar componentes globais e o padrão da tela equivalente antes de criar CSS próprio.
- Sidebars por etapas usam o componente `StepDrawer` ([Sidebar com etapas](sidebar-etapas.md), com [modelo visual](Design%20System/modelo-sidebar-etapas.html)): título sem ícone, barras de etapa, X de fechar só no celular, Voltar e Continuar nas pontas e até 2 botões no meio. Nunca monte esse cabeçalho, as barras ou o rodapé à mão.
- Seleção de período usa `AppDateRangePicker`, com o padrão de Financeiro → A receber:
  botão com calendário e datas "início até fim", seleção de intervalo e aplicação
  após escolher as duas datas. Não recriar controles locais nem usar dois campos
  separados para datas de um período. Datas únicas e navegação da agenda por dia,
  semana ou mês mantêm seus controles específicos.
- Em Configurações, a ação principal fica à direita do header, via Teleport para #tab-actions, com AppButton variant="primary" e o azul principal do tema. Não repetir o título do header no conteúdo.
- Carregamento de listas deve usar AppSkeleton com distribuição semelhante às linhas finais, sem substituir a lista apenas por texto de carregamento.
- Listagens tabulares usam AppTableList como estrutura, cabeçalho discreto, linhas alinhadas e ações à direita. Não aplicar display:flex diretamente a td; usar um contêiner interno. Em telas estreitas, preservar acesso às colunas por rolagem horizontal.
- Na listagem de pacientes, manter a tabela na altura útil restante da janela,
  independentemente da quantidade de registros. Evitar rolagem vertical da página;
  dados excedentes rolam dentro da tabela, preservando acesso à paginação.
  No celular, pacientes usam cards com rolagem interna e paginação fora da área
  rolável, mantendo altura limitada ao espaço útil da janela.
- [Listagem de workflows](listagem-workflows.md) segue o mesmo painel de altura
  fixa, filtros e seleção de pacientes, com cards no celular e paginação fora
  da rolagem interna, inclusive quando há apenas um registro.
- Editar e definir padrão usam AppButton com ícone e variante visível (outline); ações não podem aparecer como texto solto sem estilo.
- Opções booleanas, como Usar como unidade padrão, usam Switch, com rótulo, estado selecionado e estado desabilitado perceptíveis. Não usar checkbox nativo sem estilo.
- Formulários de endereço consultam CEP usando a integração existente em api/external.js. Exibir consulta em andamento, permitir nova tentativa e preenchimento manual em caso de falha. Não sobrescrever edições feitas enquanto a consulta estava em andamento nem aplicar respostas de um CEP anterior.
- Erros de validação ficam junto aos campos, são limpos ao editar e recebem foco no primeiro campo inválido. Falhas gerais aparecem no formulário.
- Verificar desktop e celular, incluindo carregamento, vazio, erro e salvamento. Build não substitui revisão visual.

Durante a consulta de CEP, rua, bairro, cidade e UF exibem AppSkeleton no lugar
dos inputs, mantendo os rótulos. Não exibir texto de carregamento separado. CEP,
número e complemento permanecem editáveis. Ao concluir, os inputs retornam; em
caso de falha, a mensagem e a ação de nova tentativa ficam visíveis.

- Seleções de opções usam os componentes compartilhados StyledSelect ou SearchableSelect,
  conforme o campo existente. Não introduzir select nativo em formulários padronizados.

- Estados vazios de páginas, abas e cards seguem [Estados vazios das telas](estados-vazios.md): SVG em arquivo, azuis suaves da marca e conjunto centralizado na área útil. Consulte a fila de adoção antes de migrar uma tela.

## Folga no fim da página para o botão da Lia

O `.main-content` do `DefaultLayout` tem a mesma margem em cima e embaixo (`1.5rem`). Quando o botão flutuante da Lia está na tela (clínica com a Lia ligada e pessoa com `lia.use`), o layout recebe a classe `has-lia` e ganha `4rem` a mais **no fim da rolagem**, por um `::after`. Ao descer até o fim, o último botão da página (como o "Avançar" do cadastro de paciente ou a paginação de uma tabela) fica acima do botão da Lia.

Não troque essa folga por `padding-bottom`: o padding encolhe as telas de altura cheia (Pacientes, Kits, Movimentações) e deixa uma faixa vazia fixa embaixo da tabela. Sem a Lia não há folga. Páginas com `layout.noPadding` controlam o próprio espaçamento.

## Barra flutuante e botão da Lia (mobile)

No celular, a [barra de vidro](barra-celular.md) já faz isto em todas as telas. Outra barra flutuante fixa na parte inferior adiciona a classe `has-floating-toolbar` ao `body` ao montar e define `--lia-toolbar-offset` (distância em px do topo da barra até o rodapé da janela, recalculada no `resize`); ambos são removidos ao desmontar. Em telas até 768px, o `LiaLauncher` fica em `bottom: calc(var(--lia-toolbar-offset) + .5rem)`, logo acima da barra e sobre o conteúdo, sem cobrir os controles nem abrir espaço extra.

Em CSS `scoped`, coloque o seletor inteiro dentro de `:global(...)` (por exemplo, `:global(body.has-floating-toolbar .lia-launcher-area)`). Na forma `:global(body.x) .filho`, o Vue descarta `.filho` e aplica a regra ao próprio `body`. Como o `body` tem `position: relative`, isso move a página para cima e deixa uma faixa em branco no rodapé.
