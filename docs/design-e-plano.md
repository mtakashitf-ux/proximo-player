# Próximo Player: design e plano

Aprovado em 14/12/2026.

## Objetivo
Controlar o tempo de uso de estações (consoles, PCs, mesas, simuladores) e a fila de espera em eventos presenciais,
em qualquer celular e sem internet. Um operador, um aparelho.

**Fora do escopo:** login, nuvem, sincronização entre aparelhos, relatórios.

## Abordagens consideradas
| Opção | Prós | Contras |
|---|---|---|
| **PWA em HTML/CSS/JS puro (escolhida)** | Um código para Android e iPhone, leve, sem loja | Instalação exige um link HTTPS uma vez; o som pode não tocar com a tela bloqueada |
| Flutter / React Native | Alarme nativo | Mais trabalho; distribuir no iPhone exige conta paga |

## Regras
- Tempo: aceita `15`, `12,5`, `12.5` ou `12:30`; mínimo 1 s, máximo `99:59`.
- Estados: `livre` (#FFCC00), `uso` (#0D1A32), `uso` com 2 min ou menos (#FF5A1F), `pausa` (#242424). Fundo #0A0A0A.
- Em uso, guarda-se o horário de término (`fimEm`), nunca um contador. Assim bloquear a tela não atrasa o tempo.
- Ao zerar: a estação fica livre, pisca até ser tocada e o som toca.
- Com a estação livre, ajustar o tempo muda o tempo padrão; em uso, muda só o tempo restante.
- Fila única por ordem de chegada. Preferência: qualquer, uma categoria ou uma estação específica.
  Se a preferência deixar de existir, vale como "qualquer".
- Encerrar, remover e excluir não pedem confirmação, mas oferecem "Desfazer".

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `logica.js` | Regras de tempo, estações, fila e leitura dos dados salvos. Não toca na tela. |
| `app.js` | Tela, toques, som, salvamento |
| `index.html`, `estilo.css` | Estrutura e visual |
| `sw.js`, `manifest.webmanifest`, `icones/` | Instalação e modo offline |
| `testes/logica.test.js` | Testes (`node --test`) |

## Etapas
1. Lógica com testes escritos antes.
2. Telas de Estações e Fila.
3. Som, tela acesa, instalação e offline.
4. Conferência no navegador: 360 px de largura, 40 estações, recarregar, servidor desligado.

## Situações que merecem atenção
1. Tempo digitado errado (vazio, letras, `0`, `100`): recusar e avisar.
2. App fechado enquanto o tempo acaba: ao reabrir, a estação aparece livre.
3. Excluir estação preferida por alguém da fila: a pessoa não fica presa.
4. Dados salvos corrompidos: abrir com a configuração inicial, sem tela branca.
5. Enviar alguém para uma estação já ocupada: recusar sem tirar a pessoa da fila.
