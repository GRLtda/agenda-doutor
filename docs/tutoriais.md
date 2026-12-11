# Tutoriais e Central de Ajuda

## Acesso e catálogo

**Aprender → Tutoriais** na sidebar e **Central de Ajuda** no menu do perfil abrem
`/ajuda`. Mantém o DefaultLayout e as guardas de conta, clínica e assinatura;
assistir não libera funcionalidades de outros planos. A central apresenta os vídeos e o contato de suporte pelo WhatsApp, aberto apenas por clique.

`src/features/tutorials/catalog.js` mantém nove módulos e **33 aulas** na ordem
fornecida, de 01 a 34, **sem o 24**. Não inventar aulas, durações, miniaturas
ou progresso. Publicadas podem ser assistidas; restantes exibem **Em breve**.

| Módulo | Assunto | Aulas |
| --- | --- | --- |
| 1 | Começando | 01–02 |
| 2 | Agenda | 03–05 |
| 3 | Atendimentos | 06–08 |
| 4 | Pacientes e prontuário | 09–15 |
| 5 | Procedimentos e financeiro | 16–18 |
| 6 | Automação e marketing | 19–23 |
| 7 | Estoque | 25–27 |
| 8 | Configurações e equipe | 28–32 |
| 9 | Lia | 33–34 |

## Publicar arquivos próprios

O modo principal usa **S3 + CloudFront e player nativo do navegador**, sem
YouTube obrigatório. Coloque `01.mp4`, `02.mp4` etc. em
`api-agendadoutor/tutorial-videos/`. Aceita também `01 - Nome.mp4` e subpastas.
Arquivos não entram no Git nem no pacote do frontend.

Na pasta da API:

```powershell
npm run tutorials:upload
# Depois de conferir a simulação e o destino:
npm run tutorials:upload -- --apply --bucket NOME_DO_BUCKET
```

Guia canônico de infraestrutura, segurança, formatos, comandos, IAM, publicação
parcial e custos: [API — tutoriais](../../api-agendadoutor/docs/TUTORIALS.md).
Requer MP4 compatível, recomendado H.264/AAC com faststart. Não há conversor
automático, player comercial, streaming adaptativo/HLS ou upload pelo app.

Envio atualiza um manifesto; a API mostra novas aulas em até 60 segundos.
**Não precisa rebuild do frontend para adicionar os arquivos das aulas já
catalogadas**. Não colocar URLs assinadas/chaves AWS em VITE_* ou no código.
Não há upload ou alteração de infraestrutura automática ao abrir a biblioteca.

## Player e integração

`src/api/tutorials.js` usa o cliente autenticado existente:

- `GET /v1/tutorials`: aulas publicadas `{ id, provider: 'native' }`.
- `GET /v1/tutorials/:id/playback`: URL HTTPS assinada e expiresAt, válida por
  quatro horas. Somente requisitada após clicar **Assistir aula**.

TutorialLibrary carrega disponibilidade com skeleton. Falha fica visível com
**Tentar novamente**, sem transformar silenciosamente um erro em lista vazia.
Trocar usuário/catálogo ou desmontar cancela a requisição; resposta antiga
não substitui a sessão nova. catalogVideos aceita só IDs conhecidos.

TutorialVideoPlayer recebe title e video: descritor
`{ provider: 'native', lessonId: '01' }`, ou ID/link YouTube legado.
Não aceita objeto com URL/chave arbitrária para reprodução nativa.
Native `<video playsinline preload="none">` só é criado após clique
e resolução da URL. Arquivo sai direto do CDN, sem cookies/Bearer do Agenda,
sem baixar tudo para um blob JS. Validação da URL exige HTTPS, sem credenciais
ou porta alternativa. O player fornece controles próprios em uma linha, com fundo translúcido, para reprodução, posição, volume, velocidade e tela cheia; o seletor de velocidade usa acionador transparente e lista clara; durante a reprodução a barra desliza para baixo e some após 1,8 segundo sem interação, reaparecendo ao interagir e permanecendo visível ao pausar, usar o teclado ou abrir o menu; o fallback YouTube mantém seus próprios controles. Autoplay após clique pode ser bloqueado
no celular: controles continuam acessíveis para tocar novamente em reproduzir.

AppSkeleton cobre carga inicial e some ao carregar metadados. Erro da API,
rede, arquivo/codec ou expiração oferece retry que obtém nova URL; depois
de 15s de espera, há uma saída visível sem carga infinita. stalled também
oferece retry. Trocar aula remove o elemento e aborta a resolução anterior.
Abrir ou pausar não conclui a aula. URLs assinadas não são DRM; podem ser
compartilhadas até expirar. Usar gravações sem dados reais ou credenciais.

### Compatibilidade opcional com YouTube

TUTORIAL_VIDEOS em videos.js continua aceitando IDs/links HTTPS conhecidos
(youtube.com, youtu.be, shorts, live, embed). Vídeo próprio publicado tem
prioridade; mapa serve de fallback. HTML, outros hosts, credenciais e portas
alternativas são rejeitados. Iframe sempre em youtube-nocookie.com, apenas
após clique, com link **Abrir no YouTube**. load confirma documento, não
disponibilidade do vídeo: restrições do provedor ficam a cargo dele.
Vídeo não listado não constitui controle de acesso.

## Navegação e progresso

- Cards abrem primeiro assunto; seletor mostra apenas os nomes dos módulos e muda de módulo; lista lateral abre aulas.
- `/ajuda?aula=14` abre orçamentos. Anterior/próxima pula o 24 ausente.
  ID desconhecido volta ao catálogo com orientação; não vira endereço de mídia.
- Busca ignora caixa/acentos e combina termos em título, número e módulo. Os resultados aparecem junto ao campo sem desmontar a tela atual; setas e Enter selecionam, Escape fecha, e a lista rola quando necessário.
- Links antigos com `aba=perguntas` continuam abrindo a biblioteca de vídeos. Suporte usa o contato existente do produto.
- **Marcar como assistida** é reversível e só vale em aulas disponíveis: botão
  grande na aula e círculo em cada item da lista do módulo. Quando um vídeo
  nativo termina (`ended`), a aula é **sempre** marcada como assistida, sem
  opção para desativar, com aviso e **Desfazer**. Abrir ou pausar não conclui.
  O fallback YouTube (iframe) não informa o fim do vídeo e continua manual.
- A tela inicial mostra progresso geral (anel e contagem), o cartão em degradê
  "Continue de onde parou" e barra de progresso por módulo.
- Progresso e última aula em localStorage, por usuário:
  `agenda:tutorials:v1:<userId>`. Só IDs conhecidos, com proteção contra JSON
  inválido/armazenamento bloqueado; neste último caso, aviso de progresso só
  na sessão. Trocar usuário reinicia estado antes de carregar o dele.
- Não há sincronização entre dispositivos, certificado ou avaliação.

## Componentes e visual

TutorialLibrary, TutorialModuleCard e TutorialVideoPlayer ficam em
features/tutorials/components. AjudaView compõe com AppButton,
AppSearchInput, StyledSelect, AppSkeleton e AppEmptyState existentes.
Tokens do Design System: tipografia DM Sans, superfícies, bordas, raios,
espaçamento e foco. O cabeçalho segue o padrão de título e subtítulo das páginas. A biblioteca usa a largura disponível com colunas responsivas; ao abrir uma aula, reúne voltar, seletor de módulo e busca na mesma barra, sem repetir o título introdutório. O player tem cantos arredondados e informações compactas abaixo; a lista lateral destaca a aula atual e mostra o progresso do módulo. Player e
lista empilhados no celular, sem overflow horizontal. SVG local
tutorials-empty.svg, hover discreto e respeito a movimento reduzido.

## Testar

```powershell
npm run test:tutorials
npm run test:auth
npm run build
npm run dev:tutorials
```

Prévia: `/tests/tutorials-preview/index.html`, opcional `?aula=01`, com usuário
fictício e API simulada. Não usar essa configuração para build de produção.
O stub da prévia permite ao teste de navegador injetar um MP4 sintético,
sem consultar API real ou storage. Não há arquivos reais embutidos.

Testes cobrem catálogo/busca, parser YouTube, fontes nativas, URLs inseguras,
disponibilidade, progresso, rotas/histórico, skeleton, retry e cancelamento.
Revisão visual: 320/390px, tablet, desktop e sidebar recolhida.
Teste sintético local cobre erro e retry. O catálogo inicial de 33 vídeos
reais (aproximadamente 299 MB) também foi publicado no storage: o teste de
release usa o player desta biblioteca com URLs reais geradas pelo serviço da
API, em uma prévia local com identidade fictícia, sem criar contas ou dispensar
autenticação no produto. Conferir reprodução, áudio, avanço e larguras mobile;
o ambiente de release verifica Range 206 e rejeição de URLs sem assinatura,
vencidas e acesso direto ao S3. Safari/iPhone físico ainda exige conferência
manual. Não foram alteradas configurações de infraestrutura.

## Plano para sincronizar o progresso

Hoje as aulas assistidas e a última aula ficam no `localStorage` do navegador,
por usuário; não há sincronização entre dispositivos. A API atual de tutoriais
lista aulas e fornece reprodução, mas não armazena progresso.

Para sincronizar, criar persistência autenticada na API, isolada pelo usuário
e contexto de clínica aplicável, validando IDs do catálogo. Oferecer leitura
e gravação idempotente de marcação e última aula, incluindo desmarcação
e resolução explícita de edições concorrentes. Migrar uma vez o progresso
local do usuário autenticado sem apagar marcações remotas, e guardar um
marcador de migração somente após confirmação do servidor. Tratar falha
e reconexão visivelmente, sem perder alterações locais; testar isolamento,
concorrência, migração, troca de usuário e sincronização entre dispositivos.
Este plano ainda não foi implementado.
