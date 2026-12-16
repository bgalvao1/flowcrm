# Origem do lead e venda no GA4

O que este recurso faz, por empresa (cliente do CRM):

1. O site do cliente carrega `flowcrm-tracking.js`. O script guarda a origem da visita (UTM, `gclid`, `gbraid`, `wbraid`, `fbclid`, página de entrada, referência) num cookie próprio por 90 dias e lê o `client_id` do GA4 no cookie `_ga`.
2. O formulário `<form data-flowcrm>` envia o lead para `POST /api/public/leads`. O lead entra no CRM na etapa **Prospecção**, com `origem = site` e todos os campos de atribuição.
3. Quando o lead é movido para **Fechado**, o Worker envia ao GA4, pelo Measurement Protocol, o evento recomendado `close_convert_lead` com `value` (valor do lead) e `currency = BRL`, usando o mesmo `client_id` do visitante. O envio acontece uma vez por lead. Se falhar, ele tenta de novo na próxima alteração de lead da empresa.

O card e a ficha do lead mostram a origem, a campanha, o termo, o anúncio e se a venda já foi enviada ao GA4.

## Ordem de publicação (importante)

O Worker novo lê colunas que ainda não existem no D1. Aplique a migração **antes** de publicar o código:

```bash
npx wrangler d1 migrations apply flowcrm --remote
```

A migração só adiciona colunas e índices; nenhum dado existente muda.

## Configuração por cliente

### 1. No GA4 do cliente
- Administrador → Fluxos de dados → fluxo **Web** do site → **Chaves secretas da API do Measurement Protocol** → Criar. Copie o valor.
- Administrador → Eventos → marque `close_convert_lead` como **evento principal (key event)** depois que ele aparecer (ou crie-o antes em "Eventos principais" → Novo).
- Em Administrador → Definições personalizadas, crie a dimensão de evento `lead_source` se quiser ver a fonte gravada no CRM nos relatórios.

### 2. No FlowCRM (Acesso CRM → Integrações da empresa)
- **GA4 Measurement ID**: o `G-XXXX` do **mesmo fluxo web do site** (não um fluxo separado do CRM).
- **GA4 API secret**: o valor criado acima. Ele é gravado no servidor e nunca volta para o navegador.
- **Token do formulário**: clique em Gerar.
- **Domínios autorizados**: ex.: `https://www.cliente.com.br, https://lp.cliente.com.br`. Vazio aceita qualquer domínio (não recomendado).
- Copie o código exibido.

### 3. No site / landing page
```html
<script src="https://flowcrm.bgalvao1.workers.dev/flowcrm-tracking.js" data-token="TOKEN" defer></script>

<form data-flowcrm data-flowcrm-sucesso="/obrigado">
  <input name="nome" required>
  <input name="email" type="email">
  <input name="whatsapp">
  <textarea name="mensagem"></textarea>
  <button type="submit">Enviar</button>
</form>
```
- O script precisa estar em **todas as páginas** de entrada (para capturar a UTM onde o visitante chega), não só na página do formulário.
- Formulário com `action` próprio (Elementor, RD, etc.): o lead é enviado ao CRM em paralelo e o envio original segue normal.
- Formulário em React/JS: chame `window.FlowCRM.enviarLead({ nome, email, whatsapp, mensagem })`.

### 4. No GTM do site
- Mantenha a tag do Google (GA4) normal. Sem ela não existe cookie `_ga` e a venda não pode ser ligada ao visitante.
- Crie um acionador de Evento personalizado `flowcrm_lead_enviado` e use-o para disparar `generate_lead` no GA4 e as conversões de lead do Google Ads / Meta no navegador.
- Se usa consentimento (LGPD / Consent Mode), o `_ga` só existe depois do aceite; sem aceite o lead entra no CRM com UTM, mas sem `client_id`, e a venda não vai ao GA4.

## Limitações que você precisa saber
- **A fonte da verdade do ROI é o CRM**, não o GA4. O CRM guarda UTM/gclid em cada lead; o GA4 só recebe a venda quando há `client_id`.
- O Google só repassa ao Google Ads eventos do Measurement Protocol enviados até **63 dias** depois da última visita do usuário ao site. Venda que fecha depois disso aparece no GA4, mas não é exportada ao Ads.
- A venda enviada dias depois não herda a sessão original (isso só vale até 24 h). Ela é atribuída pelo histórico do `client_id` no GA4.
- Para o Google Ads otimizar lances por venda de forma robusta, o passo seguinte é a importação de conversões offline pelo `gclid` direto no Google Ads (ou conversões otimizadas para leads). Os campos `gclid`, `gbraid` e `wbraid` já ficam gravados para isso.
- O endpoint público tem honeypot e verificação de domínio, mas não tem limite de taxa. Se aparecer spam, ative uma regra de Rate Limiting no painel da Cloudflare para `/api/public/leads`.

Referência: [Measurement Protocol – casos de uso e prazos](https://developers.google.com/analytics/devguides/collection/protocol/ga4/use-cases), [Eventos recomendados do GA4](https://support.google.com/analytics/answer/9267735).
