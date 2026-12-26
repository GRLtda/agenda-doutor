# Modelos de WhatsApp: ação de confirmar consulta

> Conexão por código de pareamento: desde a Etapa 4 do plano de melhorias
> (`geral/PLANO-MELHORIAS-WHATSAPP.md`), a aba **Marketing → Conexão WhatsApp**
> oferece, além do QR Code, a opção **Usar o número do telefone** — o
> código de 8 caracteres (`XXXX-XXXX`) é gerado na tela e digitado no celular em
> WhatsApp → Aparelhos conectados → Conectar aparelho → **Vincular com o número
> de telefone**. O número é informado com o seletor de país (DDI) e o campo
> formatado do `PhoneInputWithDDI`, o mesmo do cadastro de pacientes; vale 90
> segundos (com regeneração) e não substitui o QR Code, que segue como
> alternativa. API: `POST /v2/whatsapp/connection/pairing-code`.

A ação está liberada somente para a **Instituição Agenda**, com a conta de dono
verificada no servidor. As demais clínicas continuam com os botões comuns de
resposta, link e telefone; a nova opção fica oculta. O editor consulta
`GET /crm/appointment-confirmation/access` e assume bloqueio se a consulta falhar.
Trocar o nome/e-mail ou alterar dados pelo navegador não concede acesso, pois
cadastro, envio e clique também são protegidos pela API.

No editor de modelos do Marketing, ative **Botões na mensagem**, escolha
**Resposta** e, em **Ao clicar**, selecione **Confirmar consulta**. O texto do
botão continua editável, com limite de 20 caracteres; se estiver vazio, será
preenchido com “Confirmar consulta”. A prévia usa o mesmo rótulo.

Salve o modelo e selecione-o nas configurações já existentes do lembrete de
consulta, como 24 horas ou 2 horas antes. Ele também pode ser usado por um
workflow vinculado a um atendimento. Ajuste o conteúdo para orientar o paciente
a tocar no botão. A configuração não altera automaticamente modelos anteriores.

O clique confirma somente o atendimento associado à mensagem, atualiza o status
persistido para Confirmado e registra histórico/auditoria. Consultas passadas,
canceladas, realizadas ou remarcadas não são confirmadas por uma mensagem antiga.
Não é necessário informar um ID interno para a ação clínica: a API faz o vínculo
no envio. **Enviar resposta** preserva o comportamento anterior e seu ID livre;
links e telefones continuam com seus campos próprios.

Envios de teste são simulações e não alteram consultas. Envios reais sem um
atendimento associado são recusados com uma explicação; a API não escolhe a
próxima consulta pelo telefone. A agenda mostra o status atualizado quando faz
sua consulta normal; não foi acrescentado um canal de tempo real nesta mudança.

O editor reutiliza `AppButton`, `FormInput` e `StyledSelect`. A configuração é
individual por botão de resposta, permanece ao reabrir o modelo e é removida do
contrato quando o botão é convertido em link/telefone. Os controles base não
foram alterados. A documentação completa do servidor está em
[Confirmação pelo WhatsApp](../../api-agendadoutor/docs/CRM_CONFIRMACAO_WHATSAPP.md).

Verificação: `npm.cmd run test:whatsapp`, `npm.cmd run build` e
`npm.cmd run test:appointment-confirmation:browser` no checkout vizinho da API.
A fixture `tests/fixtures/whatsapp-template-actions-preview.html` exige o servidor
isolado do teste de navegador (`--serve`), que substitui as stores por dados
fictícios e mantém o salvamento em memória. Não abrir essa fixture no servidor
normal do produto para avaliar isolamento de serviços.

A publicação na main mantém esse piloto restrito. Os testes e a prévia usam
dados fictícios e não confirmam consultas de produção.

## A tela

`TemplatesTab.vue`: lista por situação (**Em uso**, **Envio desligado**, **Sem uso**), busca e, ao
lado, a mensagem com dados de exemplo e onde ela é usada. A situação vem de `usages`, que a API
devolve em cada modelo; não existe aprovação do WhatsApp nesta integração, então a tela não fala
em aprovado ou recusado. `?novo=1` abre o editor vazio e `?editar=<id>` abre o modelo.
Com `&mensagem=<tipo>`, sair do editor volta para aquela mensagem automática.
Testes: `tests/crm-templates-tab.spec.js`.

## API

Modelos, envios automáticos e histórico usam `/v2/crm` (`src/api/crm.js`, que devolve os
dados sem o envelope). Falhas mostram o motivo devolvido pela API.

## Excluir um modelo em uso

A API responde `409 TEMPLATE_IN_USE` dizendo quais envios automáticos e fluxos usam o
modelo. A pergunta já diz onde ele é usado (`deleteWarning`) e o botão vira "Excluir mesmo assim"
(`?unlink=true`): os envios automáticos passam para o modelo padrão, desligados, e o
passo de mensagem do fluxo para de sair até trocar o modelo.
