# Responsividade: alterações e validação

O login, a troca de conta, a saída e o desbloqueio agora usam a navegação do TanStack Router, preservando o documento e o estado da aplicação. A visão geral pode aparecer enquanto o acesso é validado; a inicialização não substitui mais a página inteira por “Abrindo a operação”. Os controles aguardam a hidratação antes de aceitar cliques.

A leitura de uma ordem passou de seis consultas em sequência para uma consulta com relacionamentos. O painel/histórico recebem uma listagem resumida em uma única consulta, sem buscar separadamente cada ordem nem carregar imagens de assinaturas.

Gravações operacionais retornam o estado confirmado da ordem. A tela, o indicador de etapas e a navegação seguinte reaproveitam esse resultado. Uma divergência retorna o bloqueio já persistido, sem leituras extras. Se a leitura do detalhe falhar depois do commit, a interface invalida o resultado anterior e faz a leitura de recuperação, sem repetir a gravação.

Há compartilhamento das leituras simultâneas e uma janela de reutilização de três segundos no navegador. Dados são separados por sessão e limpos ao sair ou trocar de conta. Uma leitura atrasada não sobrescreve o resultado de uma gravação. Consultas periódicas do painel não se sobrepõem nem rodam em aba oculta. Nenhuma dessas mudanças elimina a validação do perfil, da sessão ou da etapa nas gravações.

O leitor mostra “Validando lacre…” assim que inicia a operação, bloqueia envios repetidos e retorna o foco ao campo após a resposta. O sucesso continua dependendo da confirmação do servidor.

## Medição local

Comparação em desenvolvimento, com a mesma ordem temporária. São três amostras por leitura e duas por gravação na interface; a rede e a carga do ambiente variam. Os valores não representam um SLA.

| Operação | Antes | Depois |
| --- | ---: | ---: |
| Ler detalhe da ordem, média | 591 ms | 193 ms |
| Listar ordens, média | 759 ms | 193 ms |
| Salvar lacre e atualizar a tela, média | 2679 ms | 616 ms |
| Requisições da interface por lacre | 4–5 | 1 |

## Verificação

- `node api/tests/order-cache.test.mjs`: seis testes de leituras simultâneas, respostas atrasadas, recuperação, isolamento entre sessões e expiração da janela de reutilização.
- `python3 api/tests/workflow.py`: fluxo completo, autenticação, permissões, bloqueio/desbloqueio e revisão da portaria.
- Navegador: login, troca de conta e saída preservaram o mesmo documento; a bipagem duplicada gerou uma única gravação; avanço de etapa e divergência atualizaram a interface sem leituras redundantes.
- Verificações de tipos e compilação do projeto.

As ordens, contas e sessões temporárias de teste são removidas ao concluir as verificações.
