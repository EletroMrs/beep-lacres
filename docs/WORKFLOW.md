# Fluxo operacional atual

A visão geral abre sem login. A criação de ordens e as demais telas exigem uma sessão individual, aberta por um popup com fundo desfocado. O usuário pode digitar username e senha ou escolher uma pessoa nas bolinhas agrupadas por perfil. No cabeçalho ficam o nome/perfil, a troca de usuário e a opção Sair. Não há seletor livre de responsáveis.

| Perfil | Responsabilidade |
| --- | --- |
| Administrador / Supervisor | Cadastros, equipe, etapas operacionais e desbloqueio justificado |
| Liderança | Cadastro/expedição de ordens e liberação da etapa de liderança, sem acesso a Cadastros |
| Operador | Conferir, responder checklist, aplicar lacres e iniciar/pausar/retomar/finalizar carga |
| Portaria | Registrar nome e RG do motorista, bipar os três lacres inferiores e finalizar a saída |
| Consulta / Auditoria | Consultar ordens, relatórios e histórico |

Todos os usuários existentes receberam a senha inicial solicitada `1234`. O cadastro contém nome do operador, nome de usuário, senha e perfil; o administrador altera a senha nessa mesma tela. Não há matrícula. Fulvio e Alvaro continuam cadastrados como supervisores administradores.

A sessão termina após 15 minutos sem atividade, tanto no navegador quanto na API. As consultas automáticas do painel não mantêm uma sessão inativa. Sair revoga a sessão; trocar de conta exige a senha da próxima pessoa. Senhas, alterações de perfil e desativação de usuários invalidam sessões anteriores. A senha mestra interna permanece como confirmação adicional do desbloqueio de ordens, sempre com justificativa.

```mermaid
flowchart TD
 A[Cadastro da ordem e dos seis lacres] --> B[Conferência inicial dos seis lacres]
 B --> C[Checklist da carreta]
 C --> D[Aplicação dos três lacres inferiores]
 D --> E[Liberação da liderança e retirada do LOTO]
 E --> F[Carregamento: início, pausa, retomada e término]
 F --> G[Aplicação dos três lacres superiores]
 G --> I[Motorista e portaria: nome, RG e leitura dos três inferiores]
 I --> J[Liberação da saída e finalização]
 B -. Divergência .-> X[Ordem bloqueada]
 D -. Divergência .-> X
 G -. Divergência .-> X
 I -. Divergência .-> X
 C -. Reprovação .-> X
 X --> Y[Administrador registra justificativa]
 Y --> Z[Retomar a etapa interrompida]
```

Os códigos esperados não são exibidos nas telas de conferência ou aplicação. Leituras aceitas podem ser exibidas após validação. Registros de lacres são editáveis apenas pela liderança/administrador antes da liberação para produção. A operação não altera o cadastro original.

Antes do primeiro lacre, a liderança/administrador seleciona a cor da ordem. Branco, Amarelo e Laranja estão disponíveis; administradores podem cadastrar novas cores, editar e desativar em Cadastros. Nome e referência visual são preservados na ordem, mesmo se o cadastro de cores mudar no futuro. Uma vez cadastrados os números, a cor somente pode ser trocada removendo todos os lacres do rascunho. Ordens antigas sem cor não recebem uma cor inventada.

No cadastro são informados apenas seis números, sem atribuir saída, boca ou posição. Digitação, Enter, Tab e câmera abrem um popup com o código; somente a confirmação salva o registro. Cancelar permite corrigir sem gravar. Não há justificativa para digitação nem para leitura.

Na operação, Enter, Tab e câmera validam diretamente o código contra a ordem. A conferência inicial aceita os seis em qualquer ordem. A aplicação inferior aceita três números ainda não aplicados; a superior aceita os três restantes. O grupo é registrado no momento da aplicação, e a portaria revisa os três realmente aplicados na etapa inferior. Não há seleção de posição, e leituras repetidas não contam como novos lacres. As telas avançam ao concluir a conferência inicial ou a aplicação de cada grupo.

Cada número fica permanentemente reservado à primeira ordem em `seal_registry`. Uma remoção do cadastro, cancelamento ou exclusão da ordem não o libera para outra ordem. Uma correção pode recadastrar o mesmo número na própria ordem original, antes da liberação. O banco protege também inserções concorrentes e informa a ordem anterior na tentativa de reutilização. Números existentes foram reservados durante a migração.

A função transacional `tt_action` valida perfil, estágio, quantidades e pré-requisitos no banco, bloqueia a ordem em divergências e grava a auditoria. O desbloqueio preserva os números esperados e retoma o estágio interrompido. Uma reprovação do checklist pode ser excepcionalmente aprovada pelo administrador durante esse desbloqueio, com justificativa.

Finalização exige os seis lacres conferidos e aplicados, checklist aprovado, liberação da liderança, LOTO, carga encerrada, nome/RG do motorista e três conferências únicas na portaria. Ordens finalizadas rejeitam novas alterações.

Relatórios incluem filtros por período e status, busca, exportação CSV, relatório individual para impressão/PDF, registros da portaria e auditoria. A base operacional permite criar, editar e desativar transportadoras, destinos, tanques e produtos, oferecidos como sugestões no cadastro de ordens.


## Higienização e datas

Todas as datas de entrada e exibição usam DD/MM/YYYY, independentemente do idioma do navegador. Timestamps incluem hora, minuto e segundo no fuso de Brasília. A próxima higienização é calculada no servidor e na tela, adicionando três meses de calendário (com ajuste para o último dia do mês).

Na data de vencimento (+3 meses), o certificado já é considerado vencido. Registrar uma data vencida bloqueia a ordem e direciona a análise à administração. Uma justificativa sozinha não torna o certificado válido: o administrador precisa registrar uma higienização válida e depois justificar e confirmar o desbloqueio com a senha mestra. Datas futuras são recusadas. A validade é reavaliada ao concluir o checklist, liberar pela liderança, iniciar/retomar e finalizar o carregamento.

## Pausas e operadores

O carregamento permite observações no início, na pausa, na retomada e na conclusão. Os motivos de pausa são almoço, troca de turno, fim de expediente, manutenção e outro (este exige descrição). Uma carga pausada não pode ser finalizada antes de ser retomada. O mesmo operador ou outro operador autorizado pode retomar. Nome e perfil no momento do evento, horário do servidor, motivo, observações e volume final são preservados em `loading_events` e na auditoria.

## Painel, cadastro e relatórios

A visão geral mostra apenas ordens em andamento, agrupadas por cadastro, conferência, checklist, inferiores, liderança, carregamento, superiores, motorista/portaria e bloqueios. O modo TV amplia a área do painel, atualiza a cada dez segundos e alterna páginas de cartões a cada doze segundos quando necessário. Encerradas e canceladas ficam no histórico, que abre na aba Encerradas e permite consultar também ordens em andamento ou todas.

O cadastro abre em popup com o título “Cadastrar Nova Ordem de Produção”. Os volumes são numéricos em litros, com apresentação brasileira (27.000), e há atalho flutuante + em celulares/tablets para os perfis que cadastram ordens.

Motorista e portaria constituem uma única etapa final, executada pela portaria ou administrador. Ela exige somente nome e RG do motorista e as três novas leituras dos lacres inferiores. Não há coleta de assinaturas. Dados históricos anteriores continuam preservados no banco. O horário de saída é definido pelo servidor na finalização.

O relatório individual apresenta dados do material, cor, responsáveis e horários de cada lacre, checklist detalhado, certificado, liderança/LOTO, carregamento com pausas e operadores, dados do motorista, revisão final e linha do tempo cronológica completa. A consulta de auditoria por ordem é paginada internamente e não corta em 500 eventos. A impressão usa A4 em fundo branco, sem navegação ou notificações, com cabeçalhos de tabela repetidos e opção de salvar como PDF pela janela de impressão do navegador.
