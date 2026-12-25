# Plano de testes

Roteiro para testar o CRM e a API módulo por módulo. Os defeitos encontrados estão em
[Correções pendentes](correcoes-pendentes.md).

Última execução: 23/12/2026, depois das correções, em banco em memória com dados fictícios. Anterior: 22/12/2026.
Situação: ✅ passou, ❌ achou defeito, ◐ testado em parte, ⬜ não testado. **Tela** = no navegador; **API** = chamada
direta; **auto** = só testes automáticos.

## Antes de começar

1. Use banco em memória ou **somente o banco DEV**. Confirme o nome do banco antes de criar ou apagar.
   Ao subir a API à mão, bloqueie a nuvem como em [Testes da API](../../../api-clinic/docs/TESTES.md): sem isso, um
   envio de arquivo vai para o bucket de produção.
2. Crie duas clínicas novas (A e B), com e-mails de teste. A segunda serve para provar o isolamento.
3. Rode o seed de demonstração só na clínica A.
4. Mantenha o envio de e-mail desligado e a Stripe em modo de teste.
5. Não faça logins seguidos em menos de 1 segundo: o antifraude bloqueia o IP (item C5).
6. Ao terminar, apague só os dados das duas clínicas e confira se sobrou algo.

## Em toda tela

- Abrir, atualizar a página (F5) e voltar pelo navegador.
- Enviar o formulário vazio, com valor inválido e com valor repetido.
- Clicar duas vezes rápido no botão de salvar.
- Conferir os estados vazio, carregando e erro.
- Olhar o console e a aba de rede: erro, chamada repetida ou acima de 500 ms.
- Repetir em 375 px de largura e com um cargo restrito.

## Módulos

| Módulo | O que testar | Situação em 23/12/2026 |
| --- | --- | --- |
| Cadastro e onboarding | Cadastro vazio, e-mail repetido, CEP, CNPJ, escolha de plano | ✅ cadastro vazio na tela; CEP, plano e senha auto |
| Login e sessão | Senha errada, bloqueio, renovação, sair de todos | ✅ entrar e voltar ao endereço pedido na tela; o resto auto |
| Recuperar senha, Google, chave de acesso, 2FA | Fluxo completo | ◐ só auto |
| Resumo | Números, atalhos, atividades | ✅ tela |
| Agenda | Criar, conflito, horário sem vaga, bloqueio | ✅ uma recarga só; bloqueio recusa criar e remarcar |
| Agenda: remarcar | Pelo detalhe do agendamento (não existe arrastar) | ◐ API e auto |
| Atendimentos | Confirmar, iniciar, prontuário, finalizar | ✅ tela: marcado para outro dia, cancelar, iniciar e finalizar |
| Atendimento com cobrança | Procedimento, várias formas de pagamento, saldo | ◐ só auto |
| Pacientes | Lista, busca, criar, CPF repetido, abas | ✅ lista na tela; criação e CPF repetido pela API; abas auto |
| Anamnese pública | Vazia, parcial, envio duplo, reabrir | ✅ vazia, clique duplo e reabrir |
| Termo público | Abrir, assinar, reabrir, PDF | ✅ assinado na tela, HTML perigoso removido; PDF auto |
| Planejamento facial | Criar, editar, vincular | ◐ criar e finalizar pela API; mapa auto |
| Galeria, fotos e logo | Tipos, tamanho, arquivo falso, exclusão | ◐ só auto. **Falta uma foto real no DEV** |
| Orçamentos | Criar, desconto, aprovar, importar | ✅ API: preço, desconto, aprovar e PDF; importar auto |
| Procedimentos | Criar, nome repetido, preço, kit | ◐ nome repetido é aceito (R7) |
| Estoque | Produto, lote, baixa, kit, saldo simultâneo | ✅ exclusão com impacto na tela; lote repetido e fração |
| Financeiro | Conta, baixa, estorno, totais, vencimento | ✅ clique duplo, 4 baixas juntas, estorno, vence hoje |
| Equipe e cargos | Convite, troca de cargo, limite de médicos | ◐ convite e repetido pela API; A12 aguarda decisão |
| Configurações | Todas as abas, salvar, F5 | ✅ todas as abas e F5; salvar só Identidade, o resto auto |
| Perfil e assinatura | Dados, dispositivos, planos | ◐ abrir na tela; planos auto |
| Histórico de atividades | Registro das ações feitas | ✅ tela |
| Ajuda | Lista, busca, progresso | ◐ abertura; ainda sem vídeos publicados |
| Notificações | Lista, marcar como lida | ◐ só auto |
| Lia | Conversa, ações com confirmação, isolamento | ◐ só auto |
| Workflows | Lista, criar, executar | ◐ abertura da tela; o resto auto |
| Marketing | Mensagens, modelos, conexão | ⬜ adiado a pedido (só a abertura de Modelos) |
| Celular (375 px) | Rolagem lateral, cortes, tamanho dos botões | ✅ 15 telas sem rolagem lateral nem botão abaixo de 32 px |

## API

| Verificação | Como | Situação em 23/12/2026 |
| --- | --- | --- |
| Isolamento entre clínicas | Com o login de B, chamar **todas as 279 rotas** com id, com os ids de A (17 mil chamadas) | ✅ nada vazou nem mudou; virou teste permanente |
| Rotas sem permissão | `npm run test:permissions` | ✅ |
| Token adulterado | Sem assinatura e com assinatura trocada | ✅ auto |
| Campos proibidos | Tentar mudar plano e assinatura pela clínica | ✅ |
| Injeção de operadores | Objeto no lugar de texto na busca | ✅ ignorado |
| Renovação de sessão reutilizada | Usar duas vezes o mesmo código de renovação | ✅ auto |
| Agendamento simultâneo | 5 pedidos iguais | ✅ só 1 criado |
| Baixa e pagamento simultâneos | 4 baixas de conta juntas | ✅ só 1 gravada; estoque auto |
| Arquivos | Falso PDF, executável, imagem corrompida | ✅ auto |
| Entradas inválidas | Página inválida, valor negativo, campo vazio | ✅ |
| Lentidão | Muitos dados e produção | ⬜ não medido |

## Testes automáticos

Resultado em 23/12/2026:

- CRM: 27 suítes, checagem de tipos e build de produção. ✅
- API (`npm run test:all`): 163 de 163 arquivos, sem acesso à nuvem, e checagem de tipos. ✅
- Admin: 14 arquivos, 103 testes. ✅
- Não executados: `test:units-migrate`, `test:migration`, `test:appointment-confirmation:browser`,
  `test:blog:browser` e `12-live-webhook` (este usa a Stripe em modo de teste e o banco do `.env`).

## Quando repetir

- **A cada entrega:** suíte do módulo alterado e o roteiro "Em toda tela".
- **Antes do deploy:** todas as suítes (`test:all` já inclui o isolamento) e envio de uma foto real no DEV.
- **Por mês:** o plano completo, incluindo celular e cargo restrito.

## Contratos entre tela e API

Veja [Lacunas de contrato](lacunas-de-contrato.md). Repita o cruzamento ao criar campo, opção ou rota.
