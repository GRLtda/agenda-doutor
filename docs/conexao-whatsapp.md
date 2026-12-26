# Conexão WhatsApp

Para a configuração de uma ação clínica em **Botões na mensagem**, consulte
[Modelos: confirmar consulta](modelos-whatsapp.md).

A tela responde uma pergunta só: o WhatsApp da clínica está funcionando? Implementação: [ConnectionTab.vue](../src/views/pages/marketing/pages/ConnectionTab.vue), `ConnectionAccount.vue` e `ConnectionPairing.vue` em `src/features/marketing/components`, e a [store CRM](../src/stores/crm.js).

## Interface e estados

- A consulta inicial e o botão de atualizar usam `getInitialStatus({ showToast: false })`, com skeleton e ação bloqueada durante a operação. Abrir ou atualizar a tela não dispara toast de conta já conectada.
- A resposta fica no alto, com uma cor: Está funcionando, Voltando sozinho, Falta conectar, Não está conectado ou Não deu para verificar.
- Sem conexão, a tela oferece o QR Code ou o número do telefone, com o passo a passo ao lado. Os passos mudam conforme o caminho escolhido e distinguem Android e iPhone.
- Pareamento por telefone: o número usa o componente `PhoneInputWithDDI` (o mesmo do cadastro de pacientes), com seletor de país por DDI (padrão +55, com bandeira e busca) e o número formatado conforme o país selecionado. A pessoa digita apenas o número, sem o código do país; o erro de validação aparece no campo (`error-text`) pedindo o número como aparece no aplicativo, sem o código do país. O valor enviado a `POST /v2/whatsapp/connection/pairing-code` continua sendo o número internacional sem "+": DDI do seletor + dígitos do campo. Regeneração de código revalida o formulário e, com ele vazio, apenas reabre o campo sem erro.
  No pareamento por telefone, o número sem DDI precisa ter pelo menos 8 dígitos
  e o total com DDI precisa ter entre 10 e 15, como exige a API. Voltar a editar
  o número ou o DDI limpa o erro anterior.
- Durante preparação e pareamento, mostra skeleton até receber a imagem real. O QR desaparece quando a conta conecta; não é retido para animações. A store mantém polling e expiração de 60 segundos; ao expirar, permite gerar novamente. Sair da aba interrompe o polling.
- Reconectando: a conta já foi pareada e a conexão caiu, mas volta sozinha (`reconnecting: true` na API). Mostra “Voltando sozinho”, sem pedir QR Code.
- Com a aba aberta e visível, a store consulta o status a cada 30 segundos (`watchStatus`), para a tela não continuar mostrando “conectado” depois de uma queda. Sair da aba interrompe.
- Conectado: apresenta foto, nome, número formatado, tipo de conta e biografia. Nome prioriza `profile.verifiedName`, `pushName`, `name` e o nome da conexão. Foto usa `profile.profilePictureUrl`, com iniciais dos dois primeiros nomes quando ausente ou após falha de carregamento; uma nova URL permite nova tentativa. A imagem não envia o referer da página. A biografia vem de `profile.status.message`, preserva quebras de linha e é renderizada como texto, sem HTML; se ausente, a linha não aparece. A descrição comercial não substitui a biografia.
- O número prioriza `profile.phoneNumber`, `phoneNumber` da conexão, `profile.jid` e `number` legado. A normalização remove o sufixo do dispositivo (`:56`) e o domínio de JIDs telefônicos (`s.whatsapp.net`/`c.us`), evitando o falso “Número não informado” para contas multidispositivo. JIDs `@lid` não são tratados como telefone. Números ausentes ou inválidos mantêm “Número não informado”.
- Tipo de conta: `profile.business` preenchido identifica “Conta comercial”. Flags booleanas explícitas `isBusiness` também são preservadas; somente `false` explícito identifica “Conta pessoal”. Perfil comercial nulo ou ausente mostra “Não informado pelo WhatsApp”, pois não confirma o tipo da conta.
- Última mensagem: o envio mais recente do histórico, para quem tem `marketing.view`. Se não carregar, a linha some e o resto continua.
- Desconectar pergunta antes e informa que será necessário conectar novamente. Se a API recusar, a tela avisa e consulta de novo; nunca supõe que desconectou. Os envios e automações continuam sujeitos às configurações da clínica.
- Falhas de consulta, incluindo rede e HTTP 5xx, usam `api_error` com nova tentativa de consulta, sem afirmar que houve desconexão e sem iniciar uma nova sessão. HTTP 404 mantém o contrato existente de conta não vinculada. Falha não comprova que o WhatsApp esteja desconectado; a integração deve ser consultada novamente. Não altera a autenticação da pessoa no CRM.

Foram removidos os logs fixos com horários simulados, versões de API de fallback, IDs técnicos, classificação pessoal inferida e promessas genéricas de automação e segurança. A aba não possui endpoint de histórico de conexões. O histórico de envios de mensagens continua em sua tela própria.

Nenhum identificador interno é exibido. Em telas estreitas os blocos ficam em uma coluna.

## Idade do vínculo e privacidade

`createdAt` de `GET /v2/whatsapp/connection` é normalizado como `linkedAt` e
exibido em **Conectado**, com data/hora em `America/Sao_Paulo` e
tempo decorrido em minutos, horas ou dias completos. A idade acompanha o
relógio a cada minuto. Datas inválidas, futuras ou ausentes mostram “Data não
informada”. É o cadastro desse vínculo na API da clínica, não a data de criação
da conta no WhatsApp nem a data de pareamento. A data de criação da conta no
WhatsApp não é exibida. O timestamp local da instância também não é usado como
idade da conta.

Com a conta conectada, o bloco **Bom saber** explica (sem conexão, só o primeiro texto, no rodapé):

- **Sobre suas mensagens**: esta tela não exibe conversas; a integração recebe
  e armazena mensagens e processa seu conteúdo para os envios e as automações
  da clínica.
- **Sem espelhamento do celular**: a conexão não mostra a tela do aparelho nem
  outros aplicativos.
- **Dá para sair pelo celular também**: em Aparelhos conectados; as mensagens param de sair.

Esses textos descrevem capacidades verificadas no código, sem prometer que o
serviço não consegue ler mensagens. Em `whatszu/`, o handler de
`messages.upsert` chama `persistInboundMessage` e salva corpo e payload via
`upsertInboundMessage`; a API da clínica processa `message.received` para
workflows. A ausência de conversas nesta página não significa ausência de
acesso técnico ou de armazenamento no serviço.

O card de risco de suspensão, alertas, pausas e limites de envio foi removido
desta interface. As proteções e os dados de `sending` continuam no backend,
sem alteração de permissões ou processamento. Contrato:
[Whatszu local](../../api-clinic/docs/WHATSZU_LOCAL.md#datas-e-sinais-de-proteção-na-conexão-da-clínica).

O vazio de conexão usa `whatsapp-connect-empty.svg`: cartão com três marcadores
quadrados e módulos de QR Code, ao lado de um celular com alto-falante, tela e
linha de leitura. A ilustração é decorativa, não é um código de pareamento;
o QR funcional continua vindo da integração após Gerar QR Code. O SVG usa
somente vetores e variáveis `--empty-*`, sem imagens externas, scripts ou
animação, seguindo [Estados vazios](estados-vazios.md).

## Verificação

Execute `npm run test:whatsapp` e `npm run build`. A fixture [whatsapp-connection-preview.html](../tests/fixtures/whatsapp-connection-preview.html) permite revisar desconectado, reconectando, preparação, QR, conectado, erro e carregamento, incluindo celular. Usa dados explicitamente fictícios e ações locais, sem consultar a API, enviar mensagens ou vincular contas reais. Para o teste integrado, consulte o [Whatszu local](../../api-clinic/docs/WHATSZU_LOCAL.md).

A suíte cobre o contrato v2 com JID multidispositivo, precedência do telefone,
foto, biografia, conta comercial confirmada, flag pessoal explícita e tipo
desconhecido, além de erro de foto e escape de HTML. Os testes preservam a idade do vínculo e a data inválida, verificam
a remoção dos blocos de criação da conta e risco, e exigem a explicação do
processamento de mensagens, sem alegação de impossibilidade de leitura.
