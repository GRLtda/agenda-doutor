# Plano: sistema ao vivo (WebSocket)

Situação em 25/12/2026: **etapas 1 e 2 prontas**, faltam 3, 4 e 5. Como funciona: [Tempo real](tempo-real.md) e `api-clinic/docs/REALTIME.md`.

## O que existia antes

- Socket.io na API, em `/realtime`, com login, salas por clínica e Redis entre instâncias. Usado pelo Chat e pelo Funil.
- Agenda e orçamentos já avisam, dentro da API, quando algo é gravado (`src/utils/clinic-activity.js`).
- No front, a conexão pertence ao Chat: só liga nas telas de Chat e Funil, para quem tem acesso ao chat.

Hoje a agenda não atualiza sozinha. Se a recepção confirma alguém, o médico só vê ao recarregar.

## Regra principal

O WebSocket **só avisa que mudou**, sem nome nem dado de paciente. A tela busca de novo pela rota normal, que já filtra o que
cada pessoa pode ver (só os próprios, da unidade ou todos). Gravar continua pela API de sempre. Se o WebSocket cair, o
sistema funciona como hoje.

## Onde vale

| Área | O que melhora | Hoje |
| --- | --- | --- |
| Atendimentos, Calendário e Resumo | Confirmou, remarcou ou cancelou: aparece para todos. Vale também para o paciente que confirma pelo WhatsApp e para a Lia | Só recarregando |
| Bloqueios de horário | O horário some para a recepção na hora | Só recarregando |
| Sino | Aviso chega mesmo sem permissão de notificação no navegador | Depende do push |
| Termos e anamnese | O médico vê na hora que o paciente assinou ou respondeu | Só recarregando |
| Conexão do WhatsApp | Conectou ou caiu, a tela muda sozinha | Pergunta de tempo em tempo |
| Funil | Menos chamadas repetidas | Já é ao vivo, mas ainda pergunta a cada 20 s |
| Execuções de Workflows e confirmações da Lia | Menos chamadas repetidas | Pergunta a cada 5 s |

## Onde não vale

| Área | Motivo |
| --- | --- |
| Texto do prontuário em edição | Atualizar por cima pode apagar o que o médico está escrevendo |
| Financeiro, relatórios e gráficos | Número mudando durante a leitura atrapalha. Atualizar ao abrir basta |
| Estoque e lista de pacientes | Mudam pouco. Reavaliar se alguém pedir |
| Configurações, equipe, assinatura e login | Mudam raramente |
| Resposta da Lia | Já chega ao vivo por outro caminho (SSE) |
| Envio de fotos e arquivos | WebSocket é pior que o envio normal |
| Espera do pagamento | Dura segundos e já funciona |
| Páginas públicas do paciente | Sem login; abrir conexão ali só aumenta o risco |

## Etapas

| Etapa | Entrega | Execução |
| --- | --- | --- |
| 1. Conexão única | Sai de dentro do Chat e passa a valer para todo usuário logado. Reconecta com espera sorteada; ao voltar, busca o que perdeu | 20 a 30 min |
| 2. Agenda | Atendimentos, Calendário, Resumo e bloqueios. O cartão voa também quando outra pessoa muda | 30 a 40 min |
| 3. Avisos | Sino, termos, anamnese e conexão do WhatsApp | 25 a 35 min |
| 4. Limpeza | Funil, Workflows e Lia deixam de perguntar toda hora; fica só uma conferência lenta de segurança | 15 a 25 min |
| 5. Carga | Teste com muitas conexões e queda geral | 20 a 30 min |

São estimativas do trabalho do Claude, com testes automáticos. Não contam o uso real no dev nem a espera de aprovação.
Cada etapa sobe no dev e é aprovada antes da seguinte. **API sempre antes das telas.**

## Testes

**Segurança (bloqueiam a entrega)**
- Clínica A nunca recebe aviso da clínica B.
- Sem permissão de agenda, não entra na sala. Quem vê só os próprios não recebe dado dos outros.
- Permissão retirada ou pessoa removida da equipe: sai da sala na hora, sem esperar o login vencer.
- Sessão vencida ou encerrada derruba a conexão. O aviso não leva dado de paciente.

**Funcionamento**
- Cada jeito de gravar agendamento gera aviso: tela, WhatsApp, Lia, chat, exclusão, lixeira e união de pacientes.
- Dez mudanças seguidas viram uma busca só. Aviso no meio de um arraste não desfaz o arraste.
- Quem fez a mudança não vê a tela piscar nem o cartão voar duas vezes.
- Formulário aberto não perde o que foi digitado.

**Queda**
- Internet cai e volta: a tela se acerta sozinha.
- Celular bloqueado ou app em segundo plano: atualiza ao voltar.
- API reinicia: todos reconectam espalhados, não no mesmo segundo.
- Redis fora: segue funcionando dentro da mesma instância.

**Carga (local, dados fictícios, em `tests/load`)**
- 500, 1.000 e 2.000 conexões paradas: memória e processador.
- 50 abas da mesma clínica com uma mudança por segundo.
- As rotas normais precisam manter p95 até 500 ms com as conexões abertas.

**Na mão, no dev:** computador e celular lado a lado, dois usuários com cargos diferentes.

## Riscos

- **Avalanche de buscas:** uma mudança faz todas as abas buscarem juntas. Espera curta e sorteada, e só busca quem mostra aquele dia.
- **Mexer na conexão do Chat:** ele está em produção. A etapa 1 só passa com todos os testes do Chat verdes.
- **Reinício da API:** derruba as conexões por alguns segundos. Elas voltam sozinhas.

## Desligar

`REALTIME_AGENDA=off` na API para de emitir os avisos da agenda sem afetar Chat e Funil. As telas voltam a agir como hoje.
