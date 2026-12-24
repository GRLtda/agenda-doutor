# Lacunas de contrato entre tela e API

Análise de 23/12/2026: o que a tela oferece e a API não aceita, o que a API aceita e nenhuma tela usa, e situações sem tratamento.
O marketing ficou de fora. Os defeitos já conhecidos estão em [Correções pendentes](correcoes-pendentes.md) e não se repetem aqui.

**Situação em 23/12/2026: tudo resolvido**, exceto P4 e P6, que eram alarme falso, e L8, mantido por decisão de produto.
O texto de cada item descreve como era antes. **Provado** = reproduzido (banco DEV ou, no Google, banco em memória com provedor simulado).
**Código** = visto na leitura, sem reproduzir.

## 1. Orçamento

- [x] **O1. Não dá para dizer quanto será pago em cada forma.** Provado.
  - Hoje: a etapa Pagamento só tem a forma e, no cartão de crédito, o número de parcelas. Enviei R$ 300 no Pix e R$ 700 no cartão direto à API: ela respondeu sucesso e **descartou os valores sem avisar**.
  - Falta em todas as camadas: tela, validação, banco e PDF. Também não há entrada, vencimento nem valor da parcela.
  - Proposta: `amountCents` por forma, com `isDownPayment` e `dueDate` opcionais. A tela mostra "Falta distribuir R$ X" e o valor de cada parcela; o PDF e o WhatsApp mostram o mesmo.
  - Regra: a soma precisa bater com o total. Se o total mudar depois, pedir para redistribuir. Orçamentos antigos, sem valor, continuam abrindo.
  - Onde: `BudgetModal.vue:202,249,568-585`; na API, `src/v2/financas/budgets/budgets.schema.ts`, `src/api/budgets/budgets.model.js` e `budget-pdf.service.js`.

- [x] **O2. Não há como aprovar nem rejeitar.** Provado que a API aceita os dois status; nenhuma tela os envia.
  - Consequência: o aviso "Orçamento aprovado → Importar" do atendimento nunca aparece no uso normal (`attendanceTabs.js:84`).
  - Proposta: ações Aprovar e Rejeitar (com motivo) na lista. Depois, link para o próprio paciente aprovar.

- [x] **O3. O combinado se perde no atendimento.** Código.
  - Importar leva procedimentos e desconto, mas não as formas de pagamento. O checkout começa vazio.
  - Proposta: preencher o checkout com as formas e os valores do orçamento (depende de O1).

- [x] **O4. Orçamento rejeitado e vencido é importado sem aviso.** Provado com um rejeitado, vencido em 01/01/2026.
  - Proposta: selo "Vencido", confirmação ao importar vencido e recusa na API ao importar rejeitado.

- [x] **O5. Parcelas diferentes entre tela e API.** Provado: a API aceita 120; a tela vai até 12. A API também aceita parcelas em Pix e dinheiro.
- [x] **O6. Transferência e Outro não existem no orçamento.** Provado: a API recusa. O Financeiro usa os dois; o checkout também não os oferece.
- [x] **O7. A descrição da forma de pagamento não tem campo.** Código. A API aceita e o PDF imprime.
- [x] **O8. Não dá para abrir um orçamento importado, nem com permissão só de visualizar.** Código. Também falta o link para o atendimento em que foi usado.
- [x] **O9. Item fora do catálogo.** Código. A API aceita item com nome e valor livres; a tela só aceita procedimento cadastrado e não edita item já adicionado.
- [x] **O10. O envio por WhatsApp diz sempre "enviado".** Código. Quando o PDF falha e vai só texto, a API avisa e a tela ignora.
- [x] **O11. Erros de validade, item e forma de pagamento não aparecem no campo certo.** Código. Só o nome é tratado.

## 2. Login, Google e verificação em duas etapas

- [x] **L1. Entrar com Google pula a verificação em duas etapas.** Provado. Crítico.
  - Mesma conta, dois aparelhos e redes nunca vistos: com senha, o código foi pedido; com Google, **a sessão abriu sem código**. Depois disso, a senha no mesmo aparelho também deixou de pedir.
  - Causa: o login do Google é registrado como sucesso **antes** da checagem. A checagem procura um sucesso recente, encontra o que acabou de ser gravado e conclui que o aparelho é conhecido.
  - Não é intencional: `api-clinic/docs/auth/TWO_FACTOR.md` diz que o Google deve pedir o código.
  - Onde: `api-clinic/src/v2/acesso/auth/oauth/oauth.service.ts:456,478`.
  - Como corrigir: registrar o sucesso só depois da checagem, como já faz o login por senha (`auth.controller.ts:304`).
  - Teste a criar: conta com 2FA + Google em aparelho novo deve pedir código. Hoje `oauth.flow.test.ts` não tem nenhum caso com 2FA.

- [x] **L2. O código de recuperação não funciona no login.** Código.
  - A API aceita, mas as telas só aceitam 6 dígitos. Quem perdeu o celular não usa os códigos que guardou.
  - Onde: `LoginView.vue:237`, `OAuthCallbackView.vue:72` e `VerificationCodeInput`.
  - Proposta: link "Usar código de recuperação" que troca o campo.

- [x] **L3. Quem entra com Google não tem saída se perdeu o celular.** Código. Falta "Não consigo gerar um código" e voltar.
- [x] **L4. Conta com 2FA é ligada ao Google sem pedir o código,** só porque o e-mail é igual. Código. Resolver junto com L1. O mesmo vale quando o cadastro pelo Google encontra uma conta já existente (`completeRegistration`), que abre sessão sem a checagem.
- [x] **L5. A recuperação por e-mail gasta a tentativa antes de enviar.** Código. Se o envio falhar ou a pessoa voltar, precisa entrar de novo. Falta "Reenviar código".
- [x] **L6. "Confiar neste dispositivo" depende da sessão em cookie.** Código. Com `VITE_AUTH_COOKIES` desligada, como no DEV, a confiança não é lembrada. **Conferir o valor em produção.**
- [x] **L7. Conta criada pelo Google que tenta entrar com senha** recebe a explicação, mas não um botão para entrar com Google ou criar senha. Código.
- [x] **L8. Decisão de produto:** ao iniciar a recuperação, a verificação fica suspensa na hora, durante as 72 horas. O texto da tela dá a entender que só muda no fim. Código. **Mantido:** a suspensão continua imediata.

## 3. Convites

O caso "a pessoa já tem conta" já ganhou uma tela no commit `5cde89f`: ela entra, vê a clínica e aceita ou recusa.
O servidor local da porta 3001 estava com código anterior na hora do teste; reinicie-o para ver. Faltam estas situações:

- [x] **I1. Dono de clínica recebe um convite que nunca pode aceitar.** Provado. A API gera o link normalmente, e ele só pode recusar.
  - Quem convida não fica sabendo: a resposta não diz que a pessoa já tem conta nem que é dona.
  - Proposta: recusar o convite na hora, no campo e-mail, com texto neutro ("Este e-mail não pode ser convidado. Use outro."). Assim não se revela onde a pessoa trabalha.
  - Se a mesma pessoa deve participar de duas clínicas, é uma mudança maior: hoje cada conta tem uma só.

- [x] **I2. A clínica antiga não é avisada e os atendimentos ficam sem médico na equipe.** Provado.
  - O médico aceitou o convite da clínica B. O atendimento futuro na A continuou marcado com ele, a equipe da A ficou vazia e ninguém recebeu aviso.
  - Proposta: avisar o médico antes de aceitar ("Você tem 3 atendimentos marcados") e notificar o dono da A com a lista para remarcar.

- [x] **I3. Quem convidou não sabe a resposta.** Provado. Aceite por conta existente e recusa não geram aviso; o convite recusado some da lista.
  - Proposta: aviso no sino e situação "Recusado" na lista de convites.

- [x] **I4. Aceitar convite pelo cadastro com Google perde o cargo escolhido.** Provado. O cargo do convite não é gravado; no cadastro por senha é.
  - Onde: `oauth.service.ts:884` (falta `clinicRole`). Também faltam o registro na auditoria e o aviso ao dono.

- [x] **I5. O convidado não recebe nada.** Código. O e-mail vai para quem convidou; o link precisa ser repassado à mão.
- [x] **I6. Convite vencido não pode ser renovado.** Código. É preciso criar outro.
- [x] **I7. Conta desativada** é mandada para o login, mas não consegue entrar para responder. Código.
- [x] **I8. Vaga de médico** não é conferida quando o convite é aceito por cadastro novo. Código.
- [x] **I9.** `api-clinic/docs/EQUIPE_V2.md:30` ainda diz que quem tem conta não pode ser convidado. Corrigir.

## 4. Estoque

- [x] **E1. "Ajuste de estoque" e "Perda / Extravio" nunca salvam.** Provado na tela e na API.
  - A tela envia `AJUSTE` e `PERDA`; a API só aceita `VENCIMENTO`, `AVARIA` e `AJUSTE_INVENTARIO`. A pessoa vê só "Dados inválidos".
  - Como corrigir: a tela enviar `AJUSTE_INVENTARIO`, a API e o modelo ganharem `PERDA`, e a mensagem aparecer no campo Motivo.
  - Onde: `EstoqueFormMovAdm.vue:65-66`; na API, `movimentacao.schema.ts` e `movimentacao.model.ts`.
- [x] **E2. Descrição de produto e de kit** é aceita pela API e não tem campo. Código.

## 5. Financeiro

- [x] **F1. Conta recorrente volta depois de excluída.** Provado.
  - Criei um aluguel mensal e excluí todas as contas. Simulando fevereiro, a rotina que roda ao abrir o Financeiro **criou duas contas novas** (abril e maio).
  - A regra fica ativa para sempre: não há tela nem rota para ver, alterar ou encerrar.
  - Proposta: ao excluir, perguntar "só esta" ou "esta e as próximas"; ao editar, a mesma escolha; encerrar a regra na API.
  - Onde: `api-clinic/src/v2/financas/financeiro/services/recurring-payables.service.ts:117` e `financeiro.service.ts`.
- [x] **F2. O filtro "Cancelada" não tem utilidade.** Código. Cancelar só acontece junto com a exclusão, e a conta excluída some da lista. Criar a ação Cancelar ou tirar o filtro.
- [x] **F3. Categoria não pode ser renomeada na tela.** Código. A API já permite.
- [x] **F4. Comprovante da baixa** é aceito pela API e não tem campo. Código.

## 6. Agenda e prontuário

- [x] **P1. O tipo do atendimento nunca é preenchido.** Código. A API aceita Primeira Consulta, Retorno etc.; nenhuma tela envia, e o histórico mostra sempre "Consulta".
- [x] **P2. "Retornar em X dias"** é aceito pela API e não tem campo. Código.
- [x] **P3. Anotação do paciente não pode ser editada.** Código. API e store prontas (`patientNotes.js:103`); falta o botão.
- [x] **P4. Duplicar modelo de termo** está pronto na store e não tem botão. Código. **Alarme falso:** Duplicar já existe na tabela de modelos.
- [x] **P5. Pergunta "Sim / Não / Não sei"** é aceita pela API, mas não aparece no editor nem na página do paciente. Código.
- [x] **P6. Termos e anamneses pendentes** têm consulta pronta e nenhuma tela. Código. **Alarme falso:** `/termos` e `/anamneses` já filtram por Pendente.

## Como foi verificado

- Cruzamento de rotas, campos, opções fixas e códigos de erro da API com o uso no CRM.
- Duas clínicas de teste no banco DEV, apagadas ao final.
- Não testado: conta Google real, envio real por WhatsApp e e-mail, e configuração de produção.
