> Atualização de 30/10/2026: seis lacres sem posição prévia, aplicados em dois grupos de três, confirmação no cadastro e revisão obrigatória na portaria e visão geral aberta com login individual para executar ações. Consulte [o fluxo atual](docs/WORKFLOW.md). O documento abaixo registra o planejamento original.

# PRD — MVP de Controle e Rastreabilidade de Lacres

## 1. Identificação do produto

| Item | Definição |
|---|---|
| Produto | Sistema de Validação e Rastreabilidade de Lacres |
| Unidade inicial | Santo André — Vernizes B&B |
| Versão | MVP 1.0 |
| Plataforma | Web App/PWA |
| Usuários | Cadastro, Produção, Liderança e Auditoria |
| Frontend inicial | Lovable — React e TypeScript |
| Evolução | GitHub e Antigravity |
| API futura | Cloudflare Workers |
| Banco futuro | Cloudflare D1 |
| Arquivos | Cloudflare R2 |

---

## 2. Problema

O processo atual utiliza um e-mail impresso contendo os números dos lacres.

A operação recebe os lacres físicos e compara os números contra o mesmo documento gerado manualmente.

Caso o número seja digitado incorretamente na origem, a conferência pode repetir o erro, porque não existe uma validação eletrônica independente.

O risco identificado é a aplicação de um lacre físico diferente daquele informado ao cliente, provocando:

- Divergência documental.
- Não conformidade.
- Retrabalho.
- Recusa da carga.
- Perda de confiança.
- Possíveis penalidades.

A proposta original identifica a ausência de validação eletrônica como a principal falha do processo.

---

## 3. Objetivo do MVP

Criar um sistema simples e confiável que:

1. Cadastre os sete lacres esperados.
2. Confirme eletronicamente os lacres físicos recebidos.
3. Controle o checklist da carreta.
4. Valide os quatro lacres inferiores.
5. Registre a liberação da liderança.
6. Registre a retirada do bloqueio LOTO.
7. Registre início e término do carregamento.
8. Valide os três lacres superiores.
9. Registre o motorista e a saída.
10. Gere um relatório rastreável.

---

## 4. Escopo do MVP

### Incluído

- Cadastro de ordem.
- Cadastro dos sete lacres.
- Leitura de código de barras.
- Conferência inicial.
- Checklist da carreta.
- Controle dos quatro lacres inferiores.
- Liberação da liderança.
- Registro do LOTO.
- Registro básico do carregamento.
- Controle dos três lacres superiores.
- Dados do motorista.
- Assinatura.
- Histórico.
- Relatório.
- Auditoria.
- Funcionamento offline.

### Não incluído

- Monitor de tanques.
- Gestão completa de volumes.
- Status de produção.
- Controle de qualidade.
- Indicadores de produtividade.
- Fluxo gráfico da produção.
- Integração com SAP.
- Integração com balança.
- Controle físico de válvulas.
- Controle físico do LOTO.
- Envio automático para cliente.
- Power BI.
- Gestão de estoque de lacres.

---

## 5. Fluxo operacional do MVP

### Etapa 1 — Criação da ordem

O responsável cadastra:

- Placa.
- Destino.
- Transportadora.
- Tanque.
- Produto.
- Lote.
- Volume programado.

### Etapa 2 — Cadastro dos lacres

São cadastrados sete lacres:

- Quatro lacres inferiores.
- Três lacres superiores.

O cadastro deve ser realizado preferencialmente por leitura óptica.

### Etapa 3 — Conferência inicial

A produção lê novamente os sete lacres físicos recebidos.

O sistema compara os lacres com a ordem cadastrada.

Essa etapa evita que o documento impresso seja a única referência.

### Etapa 4 — Checklist

O operador verifica as condições da carreta.

Qualquer reprovação bloqueia o processo.

### Etapa 5 — Lacres inferiores

O operador aplica e lê os quatro lacres nas saídas inferiores.

### Etapa 6 — Liderança

A liderança verifica:

- Tanque.
- Produto.
- Lote.
- Linha.
- Manobras.
- Válvulas.
- Condição segura.

Depois registra a retirada do bloqueio LOTO.

### Etapa 7 — Carregamento

O sistema registra apenas:

- Início.
- Término.
- Volume carregado.
- Ocorrências.

### Etapa 8 — Lacres superiores

Após o carregamento, são aplicados e lidos os três lacres das bocas superiores.

### Etapa 9 — Motorista

São registrados:

- Nome.
- CPF ou RG.
- Data.
- Horário.
- Assinatura.

### Etapa 10 — Finalização

O sistema valida todas as etapas e gera o relatório final.

---

## 6. Regras de negócio

| Código | Regra |
|---|---|
| RN-001 | Cada ordem deve possuir exatamente sete lacres |
| RN-002 | Quatro lacres são inferiores |
| RN-003 | Três lacres são superiores |
| RN-004 | Um lacre não pode ser utilizado em duas ordens |
| RN-005 | Lacres duplicados devem ser bloqueados |
| RN-006 | A conferência inicial é obrigatória |
| RN-007 | Lacre divergente bloqueia a ordem |
| RN-008 | Checklist reprovado bloqueia a ordem |
| RN-009 | Resposta negativa exige observação |
| RN-010 | Exceção exige aprovação da liderança |
| RN-011 | Lacres inferiores são aplicados antes do carregamento |
| RN-012 | A liderança deve liberar o carregamento |
| RN-013 | A retirada do LOTO deve ser registrada |
| RN-014 | Lacres superiores são aplicados após o carregamento |
| RN-015 | A assinatura do motorista é obrigatória |
| RN-016 | Ordem finalizada não pode ser editada normalmente |
| RN-017 | Reabertura exige justificativa |
| RN-018 | Digitação manual de lacre exige justificativa |
| RN-019 | Toda ação crítica gera auditoria |
| RN-020 | Operações offline devem utilizar UUID |

---

## 7. Máquina de estados

```text
RASCUNHO
   ↓
AGUARDANDO_CADASTRO_LACRES
   ↓
AGUARDANDO_CONFERENCIA_INICIAL
   ↓
AGUARDANDO_CHECKLIST
   ↓
AGUARDANDO_LACRES_INFERIORES
   ↓
AGUARDANDO_LIDERANCA
   ↓
LIBERADO_PARA_CARREGAMENTO
   ↓
EM_CARREGAMENTO
   ↓
AGUARDANDO_LACRES_SUPERIORES
   ↓
AGUARDANDO_MOTORISTA
   ↓
FINALIZADO
```

Estados de exceção:

```text
BLOQUEADO_POR_DIVERGENCIA
BLOQUEADO_POR_CHECKLIST
CANCELADO
```

---

## 8. Modelo de dados reduzido para Cloudflare D1

### 8.1 `users`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| name | TEXT |
| employee_number | TEXT |
| email | TEXT |
| role | TEXT |
| active | INTEGER |
| created_at | TEXT |

### 8.2 `loading_orders`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| order_number | TEXT UNIQUE |
| status | TEXT |
| trailer_plate | TEXT |
| destination | TEXT |
| carrier | TEXT |
| tank_code | TEXT |
| product_code | TEXT |
| product_description | TEXT |
| lot_number | TEXT |
| planned_volume_liters | REAL |
| loaded_volume_liters | REAL |
| created_by | TEXT |
| created_at | TEXT |
| loading_started_at | TEXT |
| loading_finished_at | TEXT |
| finalized_at | TEXT |

### 8.3 `seals`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| loading_order_id | TEXT |
| seal_number | TEXT UNIQUE |
| position | TEXT |
| initial_checked | INTEGER |
| initial_checked_by | TEXT |
| initial_checked_at | TEXT |
| applied | INTEGER |
| applied_by | TEXT |
| applied_at | TEXT |
| entry_method | TEXT |
| status | TEXT |

Posições:

```text
BOTTOM_1
BOTTOM_2
BOTTOM_3
BOTTOM_4
TOP_1
TOP_2
TOP_3
```

### 8.4 `checklist_items`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| title | TEXT |
| sequence | INTEGER |
| active | INTEGER |

### 8.5 `checklist_responses`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| loading_order_id | TEXT |
| checklist_item_id | TEXT |
| response | TEXT |
| observation | TEXT |
| answered_by | TEXT |
| answered_at | TEXT |
| approved_by | TEXT |
| approval_reason | TEXT |

### 8.6 `leadership_releases`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| loading_order_id | TEXT |
| leader_id | TEXT |
| trailer_confirmed | INTEGER |
| tank_confirmed | INTEGER |
| product_confirmed | INTEGER |
| lot_confirmed | INTEGER |
| line_confirmed | INTEGER |
| maneuvers_confirmed | INTEGER |
| valves_confirmed | INTEGER |
| safe_condition_confirmed | INTEGER |
| loto_removed | INTEGER |
| observation | TEXT |
| released_at | TEXT |

### 8.7 `departures`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| loading_order_id | TEXT |
| driver_name | TEXT |
| document_type | TEXT |
| document_number | TEXT |
| departure_date | TEXT |
| departure_time | TEXT |
| driver_signature_key | TEXT |
| operator_signature_key | TEXT |
| created_at | TEXT |

### 8.8 `audit_logs`

| Campo | Tipo |
|---|---|
| id | TEXT PK |
| loading_order_id | TEXT |
| entity_type | TEXT |
| entity_id | TEXT |
| action | TEXT |
| user_id | TEXT |
| before_json | TEXT |
| after_json | TEXT |
| reason | TEXT |
| device_id | TEXT |
| offline_created | INTEGER |
| created_at | TEXT |

---

## 9. API reduzida do MVP

### Ordens

```http
GET    /api/v1/loading-orders
POST   /api/v1/loading-orders
GET    /api/v1/loading-orders/:id
PATCH  /api/v1/loading-orders/:id
POST   /api/v1/loading-orders/:id/cancel
POST   /api/v1/loading-orders/:id/reopen
```

### Lacres

```http
POST /api/v1/loading-orders/:id/seals/register
GET  /api/v1/loading-orders/:id/seals
POST /api/v1/loading-orders/:id/seals/initial-check
POST /api/v1/loading-orders/:id/seals/apply
POST /api/v1/loading-orders/:id/seals/manual-entry
POST /api/v1/loading-orders/:id/seals/resolve-divergence
```

### Checklist

```http
GET /api/v1/checklist/items
GET /api/v1/loading-orders/:id/checklist
PUT /api/v1/loading-orders/:id/checklist/:itemId
POST /api/v1/loading-orders/:id/checklist/approve-exception
```

### Liderança

```http
POST /api/v1/loading-orders/:id/leadership-release
GET  /api/v1/loading-orders/:id/leadership-release
```

### Carregamento

```http
POST /api/v1/loading-orders/:id/start-loading
POST /api/v1/loading-orders/:id/finish-loading
```

### Saída

```http
POST /api/v1/loading-orders/:id/departure
POST /api/v1/loading-orders/:id/signatures
POST /api/v1/loading-orders/:id/finalize
```

### Relatórios

```http
GET /api/v1/loading-orders/:id/report
GET /api/v1/reports/loading-orders
```

### Sincronização

```http
POST /api/v1/sync/batch
GET  /api/v1/sync/changes
```

---

## 10. Critérios de aceite

### Fluxo normal

A ordem somente poderá ser finalizada quando:

- Os sete lacres estiverem cadastrados.
- Os sete lacres tiverem sido conferidos inicialmente.
- O checklist estiver aprovado.
- Os quatro lacres inferiores estiverem confirmados.
- A liderança tiver liberado o processo.
- A retirada do LOTO estiver registrada.
- O carregamento estiver encerrado.
- Os três lacres superiores estiverem confirmados.
- O motorista estiver identificado.
- As assinaturas estiverem registradas.

### Divergência de lacre

Ao ler um lacre diferente:

- O sistema deve exibir alerta vermelho.
- A etapa deve ser bloqueada.
- O evento deve ser registrado.
- A liderança deve ser acionada.
- O operador não deve conseguir continuar.

### Checklist reprovado

Quando um item receber resposta “Não”:

- A observação deve ser obrigatória.
- A ordem deve ser bloqueada.
- Somente a liderança pode aprovar exceção.

### Operação offline

Sem conexão:

- A ordem previamente baixada deve continuar disponível.
- A leitura deve continuar funcionando.
- As operações devem ficar na fila.
- A sincronização não pode gerar duplicidade.

---

## 11. Fase 2 — Monitor de Operações

Após a estabilização do controle de lacres, a solução poderá evoluir para o monitor apresentado nas imagens de referência.

### Escopo futuro

- Monitor de tanques.
- Capacidade e volume atual.
- Código e lote por tanque.
- Status de produção.
- Fluxo tanque → produção → qualidade → carregamento.
- Carregamentos em andamento.
- Saldo de tanque.
- Histórico operacional.
- Observações.
- Relatórios avançados.
- Indicadores de tempo.
- Integração SAP.
- Integração com balança.
- Power BI.
- Alertas operacionais.
- Controle de carregamento em tempo real.

### Evolução prevista

```text
FASE 1
Controle e rastreabilidade de lacres
        ↓
FASE 1.1
Piloto, funcionamento offline e melhorias
        ↓
FASE 2
Monitor de produção e carregamentos
        ↓
FASE 3
Integrações com SAP, balança e indicadores
```

---

## 12. Decisão técnica atualizada

| Tema | Direcionamento |
|---|---|
| Principal objetivo do MVP | Controle dos sete lacres |
| Monitor de operações | Fase 2 |
| Gestão detalhada de tanques | Fase 2 |
| Controle de volume | Apenas registro básico no MVP |
| Checklist | Obrigatório no MVP |
| Liderança e LOTO | Obrigatórios no MVP |
| Assinatura do motorista | Obrigatória no MVP |
| Lovable | Criação da interface inicial |
| Antigravity | Evolução e backend |
| Banco | Cloudflare D1 |
| Arquivos e assinaturas | Cloudflare R2 |
| API | Cloudflare Workers |
| Operação offline | Prevista no MVP |
