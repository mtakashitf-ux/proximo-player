// Tela, toques, som e salvamento. As regras ficam em logica.js.
(() => {
  const L = globalThis.Logica;
  const CHAVE = 'proximo-player';
  const ROTULOS = { livre: 'Vaga disponível', uso: 'Em uso', acabando: 'Acabando', pausa: 'Pausado' };
  const ERRO_TEMPO = 'Use um tempo entre 0,1 e 99,9. Exemplos: 15 ou 12,5.';
  const $ = (id) => document.getElementById(id);

  let estado = L.carregar(ler());
  let tela = 'estacoes';
  let fichaId = null;   // estação aberta na ficha
  let pessoaId = null;  // pessoa aberta na ficha (null = nova)
  let arrastando = false;

  // ---------- Apoio ----------

  function ler() {
    try { return localStorage.getItem(CHAVE); } catch { return null; }
  }

  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(estado)); }
    catch { avisar('Não foi possível salvar neste aparelho. Não feche o app.'); }
  }

  function rotular(no, texto) {
    if (no.getAttribute('aria-label') !== texto) no.setAttribute('aria-label', texto);
  }

  function el(tag, props = {}, ...filhos) {
    const { foco, rotulo, ...resto } = props;
    const no = Object.assign(document.createElement(tag), resto);
    if (tag === 'button') no.type = 'button';
    if (foco) no.dataset.foco = foco;
    if (rotulo) rotular(no, rotulo);
    no.append(...filhos);
    return no;
  }

  function icone(nome) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', `#i-${nome}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.append(use);
    return svg;
  }

  // Só mexe na tela quando o texto muda: mantém leve com dezenas de estações.
  function escrever(no, texto) {
    if (no.textContent !== texto) no.textContent = texto;
  }

  const acharEstacao = (id) => estado.estacoes.find((s) => s.id === id);
  const rotuloAcao = (est) => ({ livre: 'Iniciar', uso: 'Pausar', pausa: 'Continuar' })[est.estado];

  function mudar(acao) {
    fecharAviso();
    acao();
    salvar();
    desenhar();
  }

  function mudarComDesfazer(mensagem, acao) {
    const antes = JSON.stringify(estado);
    mudar(acao);
    avisar(mensagem, () => mudar(() => {
      estado = L.carregar(antes);
      L.liberarVencidas(estado, Date.now()); // o que acabou nesse meio-tempo já foi avisado
    }));
  }

  // ---------- Aviso rápido ----------

  const [avisoTexto, avisoBotao] = $('aviso').children;
  let avisoTimer;

  function avisar(texto, desfazer) {
    clearTimeout(avisoTimer);
    avisoTexto.textContent = texto;
    avisoBotao.hidden = !desfazer;
    avisoBotao.onclick = desfazer ?? null;
    $('aviso').hidden = false;
    avisoTimer = setTimeout(fecharAviso, desfazer ? 7000 : 5000);
  }

  function fecharAviso() {
    clearTimeout(avisoTimer);
    $('aviso').hidden = true;
  }

  avisoTexto.onclick = fecharAviso;

  // O fim de tempo tem aviso próprio, para não apagar um "Desfazer" ainda útil.
  let encerradas = [];
  let avisoFimTimer;

  function avisarFim(vencidas) {
    encerradas.push(...vencidas.map(({ nome, jogador }) => (jogador ? `${nome} (${jogador})` : nome)));
    const extras = encerradas.length - 3;
    const lista = encerradas.slice(0, 3).join(', ') + (extras > 0 ? ` e mais ${extras}` : '');
    $('aviso-fim').firstElementChild.textContent = `Tempo encerrado: ${lista}`;
    $('aviso-fim').hidden = false;
    clearTimeout(avisoFimTimer);
    avisoFimTimer = setTimeout(fecharAvisoFim, 7000);
  }

  function fecharAvisoFim() {
    clearTimeout(avisoFimTimer);
    $('aviso-fim').hidden = true;
    encerradas = [];
  }

  $('aviso-fim').onclick = fecharAvisoFim;

  // Ao enviar ou remover, o botão da próxima pessoa surge sob o dedo: ignora o segundo toque.
  let ignorarToquesAte = 0;

  function ignorarToqueDuplo() {
    ignorarToquesAte = performance.now() + 600;
  }

  addEventListener('click', (ev) => {
    if (performance.now() >= ignorarToquesAte) return;
    ev.stopPropagation();
    ev.preventDefault();
  }, { capture: true });

  // ---------- Som e tela acesa ----------

  let audio;

  // O navegador só libera som depois de um toque na tela.
  function prepararSom() {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }

  function tocar() {
    navigator.vibrate?.([200, 100, 200]);
    if (audio?.state !== 'running') return;
    [[880, 0], [1175, 0.16], [1568, 0.32]].forEach(([hz, atraso]) => {
      const t = audio.currentTime + atraso;
      const osc = audio.createOscillator();
      const vol = audio.createGain();
      osc.type = 'square';
      osc.frequency.value = hz;
      vol.gain.setValueAtTime(0.12, t);
      vol.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(vol).connect(audio.destination);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  let trava = null;
  let pedindoTrava = false;

  async function manterTelaAcesa() {
    const querer = !document.hidden && estado.estacoes.some((s) => s.estado === 'uso');
    if (!querer) {
      trava?.release().catch(() => {});
      trava = null;
      return;
    }
    if (trava || pedindoTrava || !navigator.wakeLock) return;
    pedindoTrava = true;
    try {
      trava = await navigator.wakeLock.request('screen');
      trava.addEventListener('release', () => { trava = null; });
    } catch { /* economia de bateria ou aparelho sem suporte */ }
    pedindoTrava = false;
  }

  // ---------- Estações ----------

  const cards = new Map();

  function criarCard(id) {
    const c = {
      nome: el('span'),
      selo: el('b', { textContent: 'Acabou' }),
      tempo: el('p', { className: 'tempo' }),
      detalhe: el('p', { className: 'detalhe' }),
      abrir: el('button', { className: 'abrir', onclick: () => abrirEstacao(id) }),
      icone: icone('iniciar'),
    };
    c.acao = el('button', { className: 'acao', onclick: () => alternar(id) }, c.icone);
    c.raiz = el('div', { className: 'card' }, el('p', { className: 'nome' }, c.nome, c.selo), c.tempo, c.detalhe, c.abrir, c.acao);
    return c;
  }

  function alternar(id) {
    const est = acharEstacao(id);
    mudar(() => (est.estado === 'uso' ? L.pausar(est, Date.now()) : L.iniciar(est, Date.now())));
  }

  function textoAcabou(est) {
    if (!est.acabou) return '';
    return est.acabou.jogador ? ` · Acabou: ${est.acabou.jogador}` : ' · Acabou agora';
  }

  function pintarCard(est, agora) {
    const c = cards.get(est.id);
    const s = L.situacao(est, agora);
    if (c.raiz.dataset.s !== s) {
      c.raiz.dataset.s = s;
      c.icone.firstChild.setAttribute('href', est.estado === 'uso' ? '#i-pausar' : '#i-iniciar');
    }
    c.raiz.classList.toggle('alerta', est.alerta);
    c.raiz.classList.toggle('acabou', !!est.acabou);
    c.selo.hidden = !est.acabou;
    escrever(c.nome, est.nome);
    escrever(c.tempo, s === 'livre' ? ROTULOS.livre : L.relogio(L.restante(est, agora)));
    escrever(c.detalhe, s === 'livre'
      ? est.acabou?.jogador || `${L.minutosTexto(est.padraoMs)} min`
      : est.jogador || ROTULOS[s]);
    rotular(c.acao, `${rotuloAcao(est)} ${est.nome}`);
    rotular(c.abrir, `Abrir ${est.nome}: ${ROTULOS[s]}${textoAcabou(est)}`);
  }

  function desenharEstacoes(agora) {
    const ids = estado.estacoes.map((s) => s.id);
    if (ids.join() !== [...cards.keys()].join()) {
      cards.clear();
      ids.forEach((id) => cards.set(id, criarCard(id)));
      $('grade').replaceChildren(...[...cards.values()].map((c) => c.raiz));
      $('grade').style.setProperty('--total', ids.length);
    }
    estado.estacoes.forEach((s) => pintarCard(s, agora));
    $('sem-estacoes').hidden = ids.length > 0;
    $('categorias').replaceChildren(...L.categorias(estado).map((c) => el('option', { value: c })));
  }

  // ---------- Ficha da estação ----------

  function abrirEstacao(id) {
    const est = acharEstacao(id);
    fichaId = id;
    if (est.alerta) mudar(() => { est.alerta = false; });
    $('fe-nome').value = est.nome;
    $('fe-categoria').value = est.categoria;
    $('fe-minutos').value = '';
    $('fe-erro').textContent = '';
    pintarFicha(Date.now());
    $('ficha-estacao').showModal();
  }

  function pintarFicha(agora) {
    const est = fichaId && acharEstacao(fichaId);
    if (!est) return;
    const s = L.situacao(est, agora);
    const resta = L.restante(est, agora);
    const livre = est.estado === 'livre';
    const proximo = livre ? L.proximoPara(estado, est) : null;
    $('fe-visor').dataset.s = s;
    escrever($('fe-titulo'), est.nome);
    escrever($('fe-estado'), est.jogador ? `${ROTULOS[s]} · ${est.jogador}` : ROTULOS[s] + textoAcabou(est));
    escrever($('fe-tempo'), L.relogio(resta));
    escrever($('fe-acao'), rotuloAcao(est));
    escrever($('fe-rotulo-tempo'), livre ? 'Tempo padrão desta estação (min)' : 'Tempo restante (min)');
    $('fe-uso').hidden = livre;
    $('fe-chamar').hidden = !proximo;
    if (proximo) escrever($('fe-chamar'), `Chamar ${proximo.nome} da fila`);
    for (const b of $('fe-ajustes').children) b.disabled = resta + b.dataset.min * L.MINUTO <= 0;
  }

  const naFicha = (acao) => () => {
    const est = acharEstacao(fichaId);
    if (est) mudar(() => acao(est, Date.now()));
  };

  $('fe-acao').onclick = () => {
    alternar(fichaId);
    $('ficha-estacao').close();
  };
  $('fe-reiniciar').onclick = naFicha(L.reiniciar);
  for (const b of $('fe-ajustes').children) {
    b.onclick = naFicha((est, agora) => L.ajustar(est, b.dataset.min * L.MINUTO, agora));
  }

  $('fe-chamar').onclick = () => {
    const est = acharEstacao(fichaId);
    const pessoa = L.proximoPara(estado, est);
    $('ficha-estacao').close();
    if (pessoa) enviar(pessoa, est);
  };

  $('fe-encerrar').onclick = () => {
    const est = acharEstacao(fichaId);
    $('ficha-estacao').close();
    mudarComDesfazer(`${est.nome} liberada`, () => L.encerrar(est));
  };

  $('fe-excluir').onclick = () => {
    const est = acharEstacao(fichaId);
    $('ficha-estacao').close();
    mudarComDesfazer(`${est.nome} excluída`, () => L.removerEstacao(estado, est.id));
  };

  $('fe-form-tempo').onsubmit = (ev) => {
    ev.preventDefault();
    const ms = L.lerMinutos($('fe-minutos').value);
    if (!ms) {
      $('fe-erro').textContent = ERRO_TEMPO;
      return;
    }
    naFicha((est, agora) => L.definirTempo(est, ms, agora))();
    $('fe-minutos').value = '';
    $('fe-minutos').blur();
  };
  $('fe-minutos').oninput = () => { $('fe-erro').textContent = ''; };

  // Nome e categoria salvam enquanto se digita; vazio mantém o último valor.
  for (const campo of ['nome', 'categoria']) {
    const entrada = $(`fe-${campo}`);
    entrada.oninput = () => {
      const valor = entrada.value.trim();
      if (valor) naFicha((est) => { est[campo] = valor; })();
    };
    entrada.onchange = () => { entrada.value = acharEstacao(fichaId)?.[campo] ?? ''; };
  }

  $('ficha-estacao').addEventListener('close', () => { fichaId = null; });

  // ---------- Novas estações ----------

  function abrirNova() {
    $('fn-categoria').value = '';
    $('fn-quantidade').value = '1';
    $('fn-tempo').value = '15';
    $('ficha-nova').querySelector('.erro').textContent = '';
    $('ficha-nova').showModal();
    $('fn-categoria').focus();
  }

  $('ficha-nova').querySelector('form').onsubmit = (ev) => {
    ev.preventDefault();
    const categoria = $('fn-categoria').value.trim();
    const quantidade = Number($('fn-quantidade').value);
    const padraoMs = L.lerMinutos($('fn-tempo').value);
    let erro = '';
    if (!categoria) erro = 'Escreva o equipamento. Exemplo: Xbox.';
    else if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 50) erro = 'A quantidade vai de 1 a 50.';
    else if (!padraoMs) erro = ERRO_TEMPO;
    ev.target.querySelector('.erro').textContent = erro;
    if (erro) return;
    mudar(() => L.adicionarEstacoes(estado, { categoria, quantidade, padraoMs }));
    $('ficha-nova').close();
    avisar(quantidade === 1 ? `${estado.estacoes.at(-1).nome} adicionada` : `${quantidade} estações adicionadas`);
  };

  // ---------- Fila ----------

  function enviar(pessoa, est) {
    let ok = false;
    ignorarToqueDuplo();
    mudarComDesfazer(`${pessoa.nome} → ${est.nome}`, () => { ok = L.enviar(estado, pessoa.id, est.id, Date.now()); });
    if (!ok) avisar(`${est.nome} não está mais livre`);
  }

  function tirar(pessoa) {
    ignorarToqueDuplo();
    mudarComDesfazer(`${pessoa.nome} saiu da fila`, () => L.removerPessoa(estado, pessoa.id));
  }

  function textoEspera(pessoa, agora) {
    const preferencia = L.textoPreferencia(estado, pessoa);
    const onde = preferencia === 'Qualquer estação' ? 'Tudo ocupado' : `Esperando ${preferencia}`;
    const ms = L.esperaPara(estado, pessoa, agora);
    return ms === null ? `${onde}, em pausa` : `${onde}, libera em ${L.relogio(ms)}`;
  }

  function atualizarEspera(agora) {
    const no = $('lista-fila').querySelector('.espera');
    if (no && estado.fila.length) escrever(no, textoEspera(estado.fila[0], agora));
  }

  // Amarelo marca a primeira pessoa que pode jogar agora, mesmo que não seja a primeira da fila.
  function criarLinha(pessoa, i, vaga, pode) {
    const primeiro = i === 0;
    const preferencia = L.textoPreferencia(estado, pessoa);
    const ordem = (nome, rotulo, destino, inativo) => el('button', {
      className: 'ordem', disabled: inativo, rotulo: `${rotulo} ${pessoa.nome}`, foco: `${nome}-${pessoa.id}`,
      onclick: () => mudar(() => L.mover(estado, pessoa.id, destino)),
    }, icone(nome));
    const alca = el('span', { className: 'alca' }, icone('arrastar'));
    const linha = el('li', { className: `${primeiro ? 'primeiro' : ''} ${pode ? 'pode' : ''}`.trim() },
      alca,
      el('button', { className: 'pessoa', foco: `abrir-${pessoa.id}`, onclick: () => abrirPessoa(pessoa) },
        ...(primeiro || pode ? [el('small', { textContent: primeiro ? 'Próximo da fila' : 'Já pode jogar' })] : []),
        el('strong', { textContent: primeiro ? pessoa.nome : `${i + 1}. ${pessoa.nome}` }),
        el('small', { textContent: pessoa.obs ? `${preferencia} · ${pessoa.obs}` : preferencia })),
      ordem('subir', 'Subir', i - 1, primeiro),
      ordem('descer', 'Descer', i + 1, i === estado.fila.length - 1));
    alca.onpointerdown = (ev) => arrastar(ev, linha, pessoa.id);
    const envio = el('div', { className: 'envio' });
    if (vaga) envio.append(el('button', { className: 'mandar', textContent: `Enviar para ${vaga.nome}`, onclick: () => enviar(pessoa, vaga) }));
    else if (primeiro) envio.append(el('p', { className: 'espera', textContent: textoEspera(pessoa, Date.now()) }));
    if (primeiro || pode) envio.append(el('button', { className: 'tirar', textContent: 'Remover', onclick: () => tirar(pessoa) }));
    if (envio.children.length) linha.append(envio);
    return linha;
  }

  function desenharFila() {
    if (arrastando) return;
    const foco = document.activeElement?.dataset?.foco;
    const vagas = L.vagasDaFila(estado);
    const pode = estado.fila.find((p) => vagas.has(p.id));
    $('lista-fila').replaceChildren(...estado.fila.map((p, i) => criarLinha(p, i, vagas.get(p.id), p === pode)));
    if (foco) $('lista-fila').querySelector(`[data-foco="${foco}"]`)?.focus();
    $('fila-vazia').hidden = estado.fila.length > 0;
    escrever($('aba-fila'), estado.fila.length ? `Fila (${estado.fila.length})` : 'Fila');
  }

  // Move os vizinhos em volta da linha arrastada: tirá-la da página cancelaria o toque.
  function arrastar(ev, linha, id) {
    if (arrastando || ev.button > 0) return;
    ev.preventDefault();
    const rolagem = $('tela-fila');
    let y = ev.clientY;
    arrastando = true;
    linha.classList.add('arrastando');

    const meio = (no) => {
      const r = no.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    const reposicionar = () => {
      while (linha.previousElementSibling && y < meio(linha.previousElementSibling)) linha.after(linha.previousElementSibling);
      while (linha.nextElementSibling && y > meio(linha.nextElementSibling)) linha.before(linha.nextElementSibling);
    };
    const rolar = () => {
      if (!arrastando) return;
      const area = rolagem.getBoundingClientRect();
      if (y < area.top + 48) rolagem.scrollTop -= 8;
      else if (y > area.bottom - 48) rolagem.scrollTop += 8;
      reposicionar();
      requestAnimationFrame(rolar);
    };
    const mexer = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      y = e.clientY;
      reposicionar();
    };
    const soltar = (e) => {
      if (e.pointerId !== ev.pointerId) return;
      removeEventListener('pointermove', mexer);
      removeEventListener('pointerup', soltar);
      removeEventListener('pointercancel', soltar);
      arrastando = false;
      const indice = [...$('lista-fila').children].indexOf(linha);
      if (e.type === 'pointerup' && estado.fila[indice]?.id !== id) mudar(() => L.mover(estado, id, indice));
      else desenharFila();
    };
    addEventListener('pointermove', mexer);
    addEventListener('pointerup', soltar);
    addEventListener('pointercancel', soltar);
    requestAnimationFrame(rolar);
  }

  // ---------- Ficha da pessoa ----------

  function abrirPessoa(pessoa) {
    pessoaId = pessoa?.id ?? null;
    const ficha = $('ficha-pessoa');
    $('fp-titulo').textContent = pessoa ? pessoa.nome : 'Adicionar à fila';
    $('fp-nome').value = pessoa?.nome ?? '';
    $('fp-obs').value = pessoa?.obs ?? '';
    ficha.querySelector('.erro').textContent = '';
    ficha.querySelector('[type=submit]').textContent = pessoa ? 'Salvar' : 'Adicionar';
    $('fp-remover').hidden = !pessoa;

    $('fp-preferencia').replaceChildren(
      el('option', { value: '', textContent: 'Qualquer estação' }),
      el('optgroup', { label: 'Equipamento' },
        ...L.categorias(estado).map((c) => el('option', { value: `cat:${c}`, textContent: c }))),
      el('optgroup', { label: 'Estação específica' },
        ...estado.estacoes.map((s) => el('option', { value: `est:${s.id}`, textContent: s.nome }))));
    $('fp-preferencia').value = pessoa?.preferencia ?? '';
    if ($('fp-preferencia').selectedIndex < 0) $('fp-preferencia').value = '';

    const livres = pessoa ? estado.estacoes.filter((s) => s.estado === 'livre') : [];
    const sugerida = pessoa && (L.vagasDaFila(estado).get(pessoa.id) ?? L.vagaPara(estado, pessoa));
    livres.sort((a, b) => (b === sugerida) - (a === sugerida));
    $('fp-enviar').hidden = !livres.length;
    $('fp-vagas').replaceChildren(...livres.map((s) => el('button', {
      className: s === sugerida ? 'contorno' : '', textContent: s.nome,
      onclick: () => {
        ficha.close();
        enviar(pessoa, s);
      },
    })));

    ficha.showModal();
    if (!pessoa) $('fp-nome').focus();
  }

  $('ficha-pessoa').querySelector('form').onsubmit = (ev) => {
    ev.preventDefault();
    const dados = { nome: $('fp-nome').value.trim(), preferencia: $('fp-preferencia').value, obs: $('fp-obs').value.trim() };
    if (!dados.nome) {
      ev.target.querySelector('.erro').textContent = 'Escreva o nome da pessoa.';
      $('fp-nome').focus();
      return;
    }
    const pessoa = estado.fila.find((p) => p.id === pessoaId);
    mudar(() => (pessoa ? Object.assign(pessoa, dados) : L.adicionarPessoa(estado, dados)));
    $('ficha-pessoa').close();
  };

  $('fp-remover').onclick = () => {
    const pessoa = estado.fila.find((p) => p.id === pessoaId);
    $('ficha-pessoa').close();
    if (pessoa) tirar(pessoa);
  };

  // ---------- Geral ----------

  function desenhar() {
    const agora = Date.now();
    desenharEstacoes(agora);
    desenharFila();
    pintarFicha(agora);
    const livres = estado.estacoes.filter((s) => s.estado === 'livre').length;
    escrever($('resumo'), livres === 0 ? 'Nenhuma vaga livre' : livres === 1 ? '1 vaga livre' : `${livres} vagas livres`);
    rotular($('botao-som'), estado.som ? 'Desligar som' : 'Ligar som');
    $('botao-som').querySelector('use').setAttribute('href', estado.som ? '#i-som' : '#i-mudo');
    manterTelaAcesa();
  }

  function mostrarTela(nova) {
    tela = nova;
    for (const b of document.querySelectorAll('nav button')) {
      const ativa = b.dataset.tela === tela;
      if (ativa) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
      $(`tela-${b.dataset.tela}`).hidden = !ativa;
    }
    rotular($('botao-adicionar'), tela === 'fila' ? 'Adicionar pessoa à fila' : 'Adicionar estações');
  }

  function atualizar() {
    const agora = Date.now();
    const vencidas = L.liberarVencidas(estado, agora);
    if (!vencidas.length) {
      estado.estacoes.forEach((s) => { if (s.estado === 'uso') pintarCard(s, agora); });
      pintarFicha(agora);
      atualizarEspera(agora);
      return;
    }
    avisarFim(vencidas);
    if (estado.som) tocar();
    salvar();
    desenhar();
  }

  for (const b of document.querySelectorAll('nav button')) b.onclick = () => mostrarTela(b.dataset.tela);
  $('botao-adicionar').onclick = () => (tela === 'fila' ? abrirPessoa(null) : abrirNova());
  $('botao-som').onclick = () => {
    mudar(() => { estado.som = !estado.som; });
    if (estado.som) tocar();
  };

  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('click', (ev) => {
      if (ev.target === d || ev.target.closest('[data-fechar]')) d.close();
    });
  }

  addEventListener('pointerdown', prepararSom, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) atualizar();
    manterTelaAcesa();
  });
  addEventListener('storage', (ev) => {
    if (ev.key !== CHAVE) return;
    estado = L.carregar(ev.newValue);
    desenhar();
  });

  mostrarTela('estacoes');
  desenhar();
  atualizar();
  setInterval(atualizar, 250);

  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
