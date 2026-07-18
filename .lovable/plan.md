
# MVP — Sistema de Validação e Rastreabilidade de Lacres

Aplicação web responsiva (com PWA e uso offline) para controlar conferência, aplicação e rastreabilidade dos 7 lacres de carretas-tanque. Sem Supabase/Firebase/backend — tudo local via IndexedDB, com uma camada de serviços preparada para trocar por Cloudflare Workers/D1 no futuro.

Observação sobre o template: o projeto atual está em TanStack Start. Vou manter o roteamento em TanStack Router (equivalente ao papel do React Router para navegação) e todas as demais tecnologias pedidas (React, TS, Vite, Tailwind, shadcn/ui, React Hook Form, Zod, IndexedDB, Service Worker). Se preferir trocar para `react-router-dom`, me avise antes de eu implementar.

---

## Escopo (o que entra)

1. Painel de Ordens (kanban por status + filtros).
2. Nova Ordem (dados da carreta/produto/lote/volume, geração de código `CAR-AAAA-NNNNNN`).
3. Cadastro dos 7 lacres esperados (4 saídas + 3 bocas), com scanner/manual/colagem, validações antifraude e justificativa quando digitado.
4. Conferência inicial independente dos 7 lacres pela produção.
5. Checklist da carreta (12 itens + dados Inmetro/higienização), bloqueio em "Não" sem aprovação da liderança.
6. Aplicação dos 4 lacres inferiores (bipagem por posição).
7. Liberação da Liderança (conferência + PIN + registro de retirada do LOTO).
8. Registro de Carregamento (início/término, volume, ocorrências).
9. Aplicação dos 3 lacres superiores.
10. Motorista e Saída + assinatura em canvas touchscreen (motorista e operador).
11. Relatório Final (visualizar/imprimir/exportar PDF simulado via `window.print`).
12. Histórico / consulta.
13. Administração (usuários demo, itens de checklist, auditoria, cancelar/corrigir).
14. Seletor de perfil no cabeçalho (Cadastro, Operador, Liderança, Admin, Consulta) — sem login real nesta fase.
15. Auditoria completa de eventos.
16. Modo offline com fila de sincronização (UUID, dedupe, indicador online/offline + pendentes).
17. Dados de demonstração (ordem `CAR-2026-000042` + ordens em diferentes etapas).

## Fora de escopo (Fase 2)

Monitor de tanques, status de produção em tempo real, gestão de volumes de todos os tanques, indicadores ambientais, fluxo gráfico de produção, dashboard avançado, integração SAP, R2/Workers/D1 reais.

---

## Identidade visual

Estilo industrial moderno inspirado nas imagens:
- Fundo azul-marinho escuro, painéis azul-petróleo, bordas azuladas.
- Semânticas: verde (confirmado), amarelo (atenção), vermelho (bloqueio/divergência), branco/cinza claro para texto.
- Botões grandes (touch/tablet/coletor), alta legibilidade, ícones Lucide.
- Tokens definidos em `src/styles.css` (`@theme` + variáveis oklch), sem cores hardcoded.

---

## Fluxo de status (não permite pular etapas)

```text
Rascunho
  → Aguardando cadastro dos lacres
  → Aguardando conferência inicial
  → Aguardando checklist
  → Aguardando lacres inferiores
  → Aguardando liderança
  → Liberado para carregamento
  → Em carregamento
  → Aguardando lacres superiores
  → Aguardando motorista
  → Finalizado
Bloqueado por divergência | Bloqueado por checklist | Cancelado (transversais)
```

Cada transição valida pré-condições no `api.ts` e grava evento de auditoria.

---

## Detalhes técnicos

### Stack
React + TS + Vite (via template atual), Tailwind v4, shadcn/ui, TanStack Router (papel de React Router), React Hook Form + Zod, `idb` para IndexedDB, `uuid`, Service Worker via `vite-plugin-pwa` (kill-switch amigável para o preview do Lovable — só registra em produção).

### Camada de serviços
- `src/types/domain.ts` — tipos: `Order`, `Seal` (`position: 'SAIDA_1'|...|'BOCA_3'`, `stage: 'expected'|'initial'|'applied'`), `ChecklistItem/Answer`, `LeadershipRelease`, `Loading`, `Driver`, `Signature`, `AuditEvent`, `User`, `Profile`.
- `src/config/status.ts` — enum de status, máquina de transições, labels/cores.
- `src/services/api.ts` — API pública consumida pelas telas (única forma de ler/escrever). Assinatura estável para troca futura por Workers/D1.
- `src/services/mockApi.ts` — implementação atual sobre IndexedDB (stores: `orders`, `seals`, `checklists`, `events`, `users`, `signatures`, `attachments`, `outbox`).
- `src/services/offlineQueue.ts` — outbox com UUID por operação, dedupe, retry, listener `online/offline`, contador de pendentes.
- `src/services/audit.ts` — helper para gravar `AuditEvent` (usuário, perfil, antes/depois, justificativa, dispositivo, online/offline).
- `src/services/seed.ts` — dados de demonstração idempotentes na primeira carga.

### Componentes-chave
- `SealScanner` — input com foco automático, aceita scanner-como-teclado (Enter finaliza), digitação e colagem; normaliza (uppercase, trim); anti-duplicação; beep + flash verde/vermelho; funciona offline.
- `SignaturePad` — canvas touch/mouse, exporta PNG base64 salvo no IndexedDB.
- `StatusBadge`, `ProgressSeals` (x/7), `OfflineIndicator`, `ProfileSwitcher`, `AuditTimeline`, `ConfirmPinDialog`.

### Regras de validação de lacres
- Sem duplicados na mesma ordem, sem mesma posição duplicada, sem reuso entre ordens (checado no `api.ts`).
- Normalização (uppercase, sem espaços).
- Digitação manual exige `justification` obrigatória.
- Conferência inicial em qualquer sequência; aplicação por posição específica.
- Divergência → modal vermelho, bloqueia etapa, gera `AuditEvent`, muda status para "Bloqueado por divergência" até liderança resolver.

### Perfis
Guardas por rota checam o perfil atual (contexto React). Seletor de perfil visível no header em modo demonstração.

### Estrutura de rotas (TanStack Router — `src/routes/`)
```
index.tsx                → Painel de Ordens
orders.new.tsx           → Nova Ordem
orders.$id.seals.tsx     → Cadastro dos 7 lacres esperados
orders.$id.verify.tsx    → Conferência inicial
orders.$id.checklist.tsx → Checklist
orders.$id.bottom.tsx    → Lacres inferiores
orders.$id.release.tsx   → Liberação da liderança + LOTO
orders.$id.loading.tsx   → Carregamento
orders.$id.top.tsx       → Lacres superiores
orders.$id.driver.tsx    → Motorista + assinaturas
orders.$id.report.tsx    → Relatório final
history.tsx              → Histórico
admin.tsx                → Administração
```

### PWA / offline
`vite-plugin-pwa` com registro apenas em produção; cache do app-shell; leituras/escritas via `mockApi` funcionam offline por padrão. Indicador de conectividade + contador de itens em outbox.

---

## Critérios de aceite

Todos os 15 itens do briefing (criar ordem, cadastrar 7 lacres, conferência independente, bloqueio em divergência, bloqueio em checklist, liderança obrigatória, LOTO obrigatório, 4 inferiores obrigatórios, 3 superiores obrigatórios, assinatura funcional, relatório visível, persistência após reload, offline demonstrável, sem Supabase/Firebase, todo acesso via `api.ts`).

---

## Entregas por incremento (ordem de execução)

1. Design system (tokens escuros industriais) + shell/header com seletor de perfil e indicador offline.
2. Tipos, `api.ts`, `mockApi.ts` (IndexedDB), `offlineQueue`, `audit`, `seed`.
3. Painel de Ordens + filtros.
4. Nova Ordem + Cadastro de Lacres Esperados + `SealScanner`.
5. Conferência inicial + fluxo de divergência.
6. Checklist + bloqueios/exceções.
7. Lacres inferiores + Liberação da Liderança (PIN + LOTO).
8. Carregamento + Lacres superiores.
9. Motorista + `SignaturePad` + Finalização.
10. Relatório Final (imprimível) + Histórico.
11. Administração + Auditoria.
12. PWA/Service Worker + polimento offline + verificação dos 15 critérios.

Confirma o plano e a manutenção do TanStack Router (em vez de `react-router-dom`) para eu começar a implementar?
