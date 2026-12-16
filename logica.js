// Regras de tempo, estações e fila. Não acessa a tela nem o armazenamento.
(function (raiz) {
  const MINUTO = 60000;
  const MAXIMO = 99 * MINUTO + 59000;
  const LIMITE_ACABANDO = 2 * MINUTO;
  const ESTADOS = ['livre', 'uso', 'pausa'];

  // ---------- Tempo ----------

  // Aceita "15", "12,5", "12.5" e "12:30". Devolve milissegundos ou null.
  function lerMinutos(texto) {
    const t = String(texto ?? '').trim();
    let ms;
    const relogio = /^(\d{1,2}):([0-5]\d)$/.exec(t);
    if (relogio) ms = relogio[1] * MINUTO + relogio[2] * 1000;
    else if (/^\d+([.,]\d+)?$/.test(t)) ms = Math.round(parseFloat(t.replace(',', '.')) * 60) * 1000;
    else return null;
    return ms >= 1000 && ms <= MAXIMO ? ms : null;
  }

  function relogio(ms) {
    const s = Math.ceil(Math.max(0, ms) / 1000);
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function minutosTexto(ms) {
    const decimos = ms / (MINUTO / 10);
    return Number.isInteger(decimos) ? String(decimos / 10).replace('.', ',') : relogio(ms);
  }

  // ---------- Estações ----------

  function novaEstacao(estado, nome, categoria, padraoMs) {
    return {
      id: `e${estado.proximoId++}`, nome, categoria, padraoMs,
      estado: 'livre', fimEm: null, restanteMs: null, jogador: '', alerta: false, acabou: null,
    };
  }

  function adicionarEstacoes(estado, { categoria, quantidade, padraoMs }) {
    const cat = categoria.trim();
    const usados = estado.estacoes
      .filter((s) => s.categoria === cat)
      .map((s) => Number(/#(\d+)$/.exec(s.nome)?.[1] ?? 0));
    const base = Math.max(0, ...usados);
    for (let i = 1; i <= quantidade; i++) {
      const nome = `${cat} #${String(base + i).padStart(2, '0')}`;
      estado.estacoes.push(novaEstacao(estado, nome, cat, padraoMs));
    }
  }

  function estadoInicial() {
    const estado = { versao: 1, som: true, proximoId: 1, estacoes: [], fila: [] };
    for (const [categoria, quantidade] of [['PS5', 3], ['PC', 4], ['Mesa', 2], ['Simulador', 1]]) {
      adicionarEstacoes(estado, { categoria, quantidade, padraoMs: 15 * MINUTO });
    }
    return estado;
  }

  function restante(est, agora) {
    if (est.estado === 'uso') return Math.max(0, est.fimEm - agora);
    return est.estado === 'pausa' ? est.restanteMs : est.padraoMs;
  }

  function situacao(est, agora) {
    return est.estado === 'uso' && restante(est, agora) <= LIMITE_ACABANDO ? 'acabando' : est.estado;
  }

  function iniciar(est, agora, jogador) {
    if (est.estado === 'uso') return;
    if (jogador !== undefined) est.jogador = jogador;
    est.fimEm = agora + restante(est, agora);
    est.restanteMs = null;
    est.estado = 'uso';
    est.alerta = false;
    est.acabou = null;
  }

  function pausar(est, agora) {
    if (est.estado !== 'uso') return;
    est.restanteMs = restante(est, agora);
    est.fimEm = null;
    est.estado = 'pausa';
  }

  // Livre: muda o tempo padrão. Em uso ou pausada: muda só o tempo restante.
  function definirTempo(est, ms, agora) {
    if (est.estado === 'uso') est.fimEm = agora + ms;
    else if (est.estado === 'pausa') est.restanteMs = ms;
    else est.padraoMs = ms;
  }

  function ajustar(est, deltaMs, agora) {
    const novo = restante(est, agora) + deltaMs;
    if (novo <= 0) return false;
    definirTempo(est, Math.min(novo, MAXIMO), agora);
    return true;
  }

  function reiniciar(est, agora) {
    if (est.estado !== 'livre') definirTempo(est, est.padraoMs, agora);
  }

  function encerrar(est) {
    est.estado = 'livre';
    est.fimEm = null;
    est.restanteMs = null;
    est.jogador = '';
    est.alerta = false;
    est.acabou = null;
  }

  // "alerta" pisca até alguém tocar; "acabou" fica até a próxima partida.
  function liberarVencidas(estado, agora) {
    const vencidas = [];
    for (const est of estado.estacoes) {
      if (est.estado !== 'uso' || est.fimEm > agora) continue;
      const { id, nome, jogador } = est;
      vencidas.push({ id, nome, jogador });
      encerrar(est);
      est.alerta = true;
      est.acabou = { jogador };
    }
    return vencidas;
  }

  function removerEstacao(estado, id) {
    estado.estacoes = estado.estacoes.filter((s) => s.id !== id);
  }

  function categorias(estado) {
    return [...new Set(estado.estacoes.map((s) => s.categoria))];
  }

  // ---------- Fila ----------
  // Preferência: '' (qualquer), 'cat:PS5' ou 'est:e3'.

  function aceita(est, preferencia) {
    if (preferencia.startsWith('cat:')) return est.categoria === preferencia.slice(4);
    if (preferencia.startsWith('est:')) return est.id === preferencia.slice(4);
    return true;
  }

  // Uma preferência por algo que não existe mais vale como "qualquer".
  function preferenciaValida(estado, pessoa) {
    return estado.estacoes.some((s) => aceita(s, pessoa.preferencia)) ? pessoa.preferencia : '';
  }

  function textoPreferencia(estado, pessoa) {
    const pref = preferenciaValida(estado, pessoa);
    if (pref.startsWith('cat:')) return pref.slice(4);
    if (pref.startsWith('est:')) return estado.estacoes.find((s) => s.id === pref.slice(4)).nome;
    return 'Qualquer estação';
  }

  function adicionarPessoa(estado, { nome, preferencia = '', obs = '' }) {
    const pessoa = { id: `p${estado.proximoId++}`, nome, preferencia, obs };
    estado.fila.push(pessoa);
    return pessoa;
  }

  function removerPessoa(estado, id) {
    estado.fila = estado.fila.filter((p) => p.id !== id);
  }

  function mover(estado, id, indice) {
    const pessoa = estado.fila.find((p) => p.id === id);
    if (!pessoa) return;
    removerPessoa(estado, id);
    estado.fila.splice(Math.max(0, indice), 0, pessoa);
  }

  function vagaPara(estado, pessoa) {
    const pref = preferenciaValida(estado, pessoa);
    return estado.estacoes.find((s) => s.estado === 'livre' && aceita(s, pref)) ?? null;
  }

  // Quem pode jogar agora: cada pessoa, por ordem de chegada, fica com uma vaga diferente.
  function vagasDaFila(estado) {
    const livres = estado.estacoes.filter((s) => s.estado === 'livre');
    const vagas = new Map();
    for (const pessoa of estado.fila) {
      const pref = preferenciaValida(estado, pessoa);
      const i = livres.findIndex((s) => aceita(s, pref));
      if (i >= 0) vagas.set(pessoa.id, livres.splice(i, 1)[0]);
    }
    return vagas;
  }

  // Menor tempo até liberar uma estação que sirva, ou null se nenhum tempo estiver correndo.
  function esperaPara(estado, pessoa, agora) {
    const pref = preferenciaValida(estado, pessoa);
    const tempos = estado.estacoes
      .filter((s) => s.estado === 'uso' && aceita(s, pref))
      .map((s) => restante(s, agora));
    return tempos.length ? Math.min(...tempos) : null;
  }

  function proximoPara(estado, est) {
    return estado.fila.find((p) => aceita(est, preferenciaValida(estado, p))) ?? null;
  }

  function enviar(estado, pessoaId, estacaoId, agora) {
    const pessoa = estado.fila.find((p) => p.id === pessoaId);
    const est = estado.estacoes.find((s) => s.id === estacaoId);
    if (!pessoa || !est || est.estado !== 'livre') return false;
    iniciar(est, agora, pessoa.nome);
    removerPessoa(estado, pessoaId);
    return true;
  }

  // ---------- Dados salvos ----------

  const texto = (v) => typeof v === 'string';
  const numero = (v) => Number.isFinite(v);

  function estacaoValida(s) {
    return !!s && texto(s.id) && texto(s.nome) && texto(s.categoria) && texto(s.jogador)
      && numero(s.padraoMs) && ESTADOS.includes(s.estado)
      && (s.estado !== 'uso' || numero(s.fimEm))
      && (s.estado !== 'pausa' || numero(s.restanteMs))
      && (s.acabou == null || texto(s.acabou.jogador));
  }

  const pessoaValida = (p) => !!p && texto(p.id) && texto(p.nome) && texto(p.preferencia) && texto(p.obs);

  function carregar(json) {
    try {
      const d = JSON.parse(json);
      if (numero(d.proximoId) && d.estacoes.every(estacaoValida) && d.fila.every(pessoaValida)) return d;
    } catch { /* dados ausentes ou corrompidos */ }
    return estadoInicial();
  }

  const Logica = {
    MINUTO, lerMinutos, relogio, minutosTexto,
    estadoInicial, carregar, adicionarEstacoes, removerEstacao, categorias,
    restante, situacao, iniciar, pausar, definirTempo, ajustar, reiniciar, encerrar, liberarVencidas,
    adicionarPessoa, removerPessoa, mover, vagaPara, vagasDaFila, esperaPara, proximoPara, enviar, textoPreferencia,
  };
  if (typeof module !== 'undefined') module.exports = Logica;
  else raiz.Logica = Logica;
})(globalThis);
