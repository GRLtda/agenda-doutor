# Tutoriais e Central de Ajuda

## Onde fica

A biblioteca está em **Aprender → Tutoriais**, na navegação lateral, e continua
acessível pelo menu do perfil em **Central de Ajuda**. Ambos abrem `/ajuda`.
A rota permanece dentro do `DefaultLayout` autenticado e mantém as guardas de
conta, clínica e assinatura existentes. Ver um tutorial não libera permissões
para usar a funcionalidade demonstrada.

A Central de Ajuda tem duas abas: **Vídeos** e **Perguntas frequentes**.
As perguntas anteriores foram mantidas em componente próprio, com busca; o
contato de suporte usa o WhatsApp já utilizado no sistema, em vez do antigo
endereço de e-mail fictício. Contatos só abrem após clique do usuário.

## Catálogo

Nove módulos e **33 aulas** estão em `src/features/tutorials/catalog.js`.
Os nomes e a ordem seguem a lista fornecida. A numeração vai de 01 a 34,
**sem a aula 24**, que não veio na lista; não foi criado conteúdo para preenchê-la.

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

Sem links cadastrados, as aulas exibem **Em breve**. É possível explorar os
assuntos, mas não reproduzir ou marcar uma aula indisponível como assistida.
Não há durações, miniaturas, vídeos ou contagens de conclusão fictícios.

## Como cadastrar os vídeos depois

1. Envie os vídeos ao YouTube e permita a incorporação. Para não aparecerem na
   busca/canal público, considere a visibilidade **não listado**, conforme a
   configuração que fizer sentido para o conteúdo.
2. Abra `src/features/tutorials/videos.js` e cole o link ao lado do número da aula:

   ```js
   export const TUTORIAL_VIDEOS = {
     '01': 'https://www.youtube.com/watch?v=SEU_VIDEO_ID',
     '02': '',
     // demais aulas...
   }
   ```

   Substitua o exemplo pelo link real. Também aceita links `youtu.be`, `shorts`,
   `live`, `embed` e o ID de 11 caracteres. Use HTTPS; não cole o HTML do iframe.
3. Rode `npm run test:tutorials` e `npm run build`. Publique a atualização do
   frontend e confira a reprodução com um usuário autorizado.

Não precisa de chave da API do YouTube. Essa versão não tem upload para Drive,
YouTube ou S3, editor administrativo de links ou player próprio. A publicação
dos links é feita pelo catálogo versionado; nenhum dado real foi alterado.

Vídeo **não listado não é controle de acesso**: qualquer pessoa com o link pode
compartilhá-lo. Use gravações de demonstração sem dados reais de pacientes ou
credenciais. Para conteúdo que exige restrição individual, é preciso outro
modelo de hospedagem/autorização, não esconder o endereço do iframe.

## Navegação e progresso

- Cards abrem o primeiro assunto do módulo; a lista lateral permite escolher
  qualquer aula. No celular, o player e a lista são empilhados.
- A URL `/ajuda?aula=14` abre diretamente a aula de orçamentos. O seletor muda de
  módulo; anterior/próxima seguem a ordem real do catálogo, pulando o 24 ausente.
- Busca ignora caixa e acentos, combina termos e pesquisa título, número e módulo.
- `/ajuda?aba=perguntas` abre as perguntas frequentes. URLs de aula desconhecida
  voltam ao catálogo com orientação; não viram URL de vídeo.
- **Marcar como assistida** é manual e reversível. Abrir ou carregar o iframe
  não conclui a aula. Não há rastreamento de percentual/tempo assistido.
- Última aula e marcações ficam em `localStorage`, por usuário autenticado,
  com chave `agenda:tutorials:v1:<userId>`. Só são gravados IDs do catálogo.
  Trocar a conta limpa o estado em memória antes de carregar o progresso dela.
- Se o armazenamento falhar, a navegação continua e a interface informa que o
  progresso fica apenas na sessão. Não há sincronização entre navegadores ou
  dispositivos, certificado, avaliação, pontuação ou escrita na API.

## Player, privacidade e erros

`TutorialVideoPlayer` recebe `video` (ID/link) e `title`. O parser em `videos.js`
valida protocolo, host e ID, recusando HTML, credenciais, portas não padrão e
domínios externos. O iframe é construído sempre em `youtube-nocookie.com`.

O iframe só é inserido depois de **Assistir aula**; navegar no catálogo não
solicita player nem miniaturas remotas. O clique habilita autoplay daquele vídeo;
trocar a aula desmonta o player anterior e exige novo clique. O vídeo tem controles
do YouTube, reprodução em linha no celular e tela cheia. Não interceptamos o
teclado do player nem tentamos recriar esses controles.

Durante a carga, `AppSkeleton` preserva a área do vídeo. Erros de rede têm nova
tentativa e link **Abrir no YouTube**. Depois de 15 segundos sem carregar, a tela
oferece as mesmas saídas, mantendo o iframe disponível para uma carga tardia.
O `load` do iframe confirma somente carga do documento, não disponibilidade ou
reprodução: vídeos privados, removidos, restritos ou com incorporação desativada
podem mostrar erro do próprio YouTube. O link externo continua acessível.

`referrerpolicy="strict-origin-when-cross-origin"` mantém a origem necessária à
identificação do player, sem enviar a URL completa da tela. Não são enviados
nomes, IDs de conta/clínica, cookies da aplicação ou tokens na URL do vídeo.
O modo de privacidade avançada não é uma promessa de ausência de tratamento de
dados pelo YouTube após o usuário ativar o player.

Se a hospedagem define Content Security Policy, a política de `frame-src` deve
permitir `https://www.youtube-nocookie.com`. Essa configuração de hospedagem
não foi alterada nesta entrega.

Referências oficiais: [incorporação e privacidade](https://support.google.com/youtube/answer/171780?hl=pt-BR)
e [parâmetros e dimensões mínimas](https://developers.google.com/youtube/player_parameters).
O container tem mínimo de 200px de altura e se ajusta à largura disponível.

## Componentes e visual

`TutorialLibrary` organiza busca, seleção e progresso. `TutorialModuleCard`
renderiza os módulos; `TutorialVideoPlayer` encapsula reprodução/disponibilidade;
`HelpFaq` mantém as perguntas. A tela `AjudaView` compõe esses componentes com
`AppTabs`, `AppButton`, `FormInput`, `StyledSelect`, `AppSkeleton` e `AppEmptyState`.

Superfícies, bordas, tipografia DM Sans, raios, foco e espaçamento usam os tokens
do Design System. São três colunas no desktop, duas no tablet e uma no celular,
sem rolagem horizontal. Hover/foco são discretos e movimento reduzido é respeitado.
O SVG local `tutorials-empty.svg` segue a família de estados vazios.

## Verificação e prévia

```powershell
npm run test:tutorials
npm run test:auth
npm run build
npm run dev:tutorials
```

Na prévia local, abra `/tests/tutorials-preview/index.html`; para uma aula,
adicione `?aula=01`. Ela usa usuário fictício e não consulta API ou envia dados.
O frontend de produção continua usando as guardas/conta reais. Não use a
configuração de prévia para gerar o build de produção.

Testes cobrem catálogo/numeração, busca, parser seguro, links diretos, histórico,
navegação anterior/próxima, disponibilidade, progresso por usuário, armazenamento
indisponível/corrompido, ativação explícita, skeleton, timeout, erro e perguntas.
Revisão visual deve incluir 320/390px, tablet, desktop e sidebar recolhida.
Reprodução com links reais precisa de validação depois do upload ao YouTube;
não foram enviados vídeos nem feitas chamadas reais ao player nos testes.
