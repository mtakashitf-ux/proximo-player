# Próximo Player

Controle de tempo das estações e fila de espera para eventos gamer. Funciona sem internet em Android e iPhone.

**Abrir o app:** https://mtakashitf-ux.github.io/proximo-player/

## Ver no computador
Abra o `index.html` com dois cliques. (A instalação e o modo offline só funcionam pelo link publicado.)

## Colocar no celular
1. Abra https://mtakashitf-ux.github.io/proximo-player/ no celular, com internet.
2. Adicione à tela inicial:
   - **Android (Chrome):** menu ⋮ → *Adicionar à tela inicial* / *Instalar app*.
   - **iPhone (Safari):** Compartilhar → *Adicionar à Tela de Início*.
3. Abra pelo ícone uma vez ainda com internet. Depois disso, funciona em modo avião.

## Usar no evento
- **Botão ▶ / ❚❚ do card:** inicia ou pausa.
- **Tocar no card:** muda tempo, nome e categoria, reinicia, encerra ou exclui.
- **Tempo:** aceita `15`, `12,5` ou `12:30`, até `99:59`.
- **Estação livre:** mudar o tempo muda o padrão dela. **Em uso:** muda só a partida atual.
- **Fila:** quem tem vaga compatível mostra o botão *Enviar*; o amarelo marca a primeira pessoa que já pode jogar. Toque em um nome para editar ou remover.
- **"Acabou" no card:** o tempo daquela estação terminou. A marca fica até a próxima partida.
- **Ordem da fila:** arraste pelos pontinhos ou use as setas.

## Limites
- Com a tela bloqueada, o tempo continua certo, mas o som pode não tocar. O app tenta manter a tela acesa enquanto houver estação em uso.
- O iPhone não vibra por apps desse tipo.
- Os dados ficam só no aparelho. Limpar os dados do navegador ou remover o app apaga tudo.

## Atualizações futuras
- **Versão em APK para Android:** instalar como um aplicativo comum, sem passar pelo navegador.
- **Avisos por WhatsApp (em estudo):** avisar quem está na fila quando faltar pouco para a sua vez. Começaria por um botão que abre a conversa com a mensagem pronta; o envio automático teria custo por mensagem e exigiria um servidor. O telefone só seria usado com autorização da pessoa.

## Para quem for mexer no código
- Testes: `node --test` nesta pasta.
- Depois de alterar qualquer arquivo, aumente o número em `VERSAO`, no `sw.js`; sem isso, os celulares continuam com a versão antiga.
