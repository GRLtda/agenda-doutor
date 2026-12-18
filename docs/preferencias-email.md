# Preferências de e-mail da conta

Aba **E-mails** no Meu Perfil (`profile=1&profileTab=email`), com o conteúdo em
`src/components/profile/EmailPreferences.vue` e a API em
`src/api/emailPreferences.js` (`/v2/email-preferences`). Contrato, catálogo de
tipos, hierarquia de elegibilidade e variáveis:
[api-agendadoutor/docs/EMAIL.md](../../api-agendadoutor/docs/EMAIL.md).

## O que o usuário vê

- Os tipos de e-mail agrupados por categoria, cada um com descrição e controle
  de receber/não receber:
  - **Segurança e acesso** (códigos, recuperação, avisos de segurança): marcados
    como "Sempre enviado" — essenciais, sem controle individual.
  - **Ações da conta** (vinculação Google, convite de equipe), **Operacionais**
    (desconexão do WhatsApp) e **Comunicados**: controláveis quando a
    administração está com o tipo ativado.
- **Tipo desativado pela administração**: o controle fica travado com a nota
  "Desativado pela administração. Sua escolha fica guardada e volta a valer se
  o tipo for reativado."
- **Consentimento**: "Novidades e ofertas por e-mail" (promocional), explícito
  e retirável quando quiser.
- Rodapé de alterações não salvas com Cancelar/Salvar (padrão das
  configurações); sucesso e falha global em toast; falha de carregamento com
  "Tentar de novo".

## Regras que a interface apenas reflete

- A hierarquia de envio vive na API: desativado pelo admin nunca envia;
  obrigatórios sempre enviam; o usuário controla o resto. A interface não
  replica a regra.
- Salvar envia só os tipos controláveis; preferências de tipos desativados pela
  administração permanecem no backend (preservadas).

## Verificação

No desktop, abra **Meu Perfil**, selecione **Armazenamento** e depois
**E-mails**. O título e o conteúdo devem mudar juntos, sem fechar o perfil.
O teste de preferências cobre essa troca e a volta para Armazenamento.

```powershell
npm run test:email-preferences
npm run build
npm run test:design-system
```
