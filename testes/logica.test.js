const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logica.js');

const MIN = 60000;
const T0 = 1_800_000_000_000;

function cenario() {
  const e = L.estadoInicial();
  return { e, ps1: e.estacoes[0], ps2: e.estacoes[1], pc1: e.estacoes.find((s) => s.categoria === 'PC') };
}

test('lê minutos inteiros, decimais e mm:ss', () => {
  assert.equal(L.lerMinutos('15'), 15 * MIN);
  assert.equal(L.lerMinutos(' 12,5 '), 12.5 * MIN);
  assert.equal(L.lerMinutos('12.5'), 12.5 * MIN);
  assert.equal(L.lerMinutos('12:30'), 12.5 * MIN);
  assert.equal(L.lerMinutos('99:59'), 99 * MIN + 59000);
});

test('recusa tempos inválidos', () => {
  for (const t of ['', 'abc', '0', '0,001', '-5', '100', '12:75', '1,2,3', null]) {
    assert.equal(L.lerMinutos(t), null, `deveria recusar ${t}`);
  }
});

test('formata o relógio arredondando o segundo para cima', () => {
  assert.equal(L.relogio(15 * MIN), '15:00');
  assert.equal(L.relogio(99 * MIN + 59000), '99:59');
  assert.equal(L.relogio(400), '00:01');
  assert.equal(L.relogio(0), '00:00');
});

test('escreve a duração em minutos, com decimal quando for exato', () => {
  assert.equal(L.minutosTexto(15 * MIN), '15');
  assert.equal(L.minutosTexto(12.5 * MIN), '12,5');
  assert.equal(L.minutosTexto(12 * MIN + 20000), '12:20');
});

test('começa com 10 estações livres e fila vazia', () => {
  const { e } = cenario();
  assert.equal(e.estacoes.length, 10);
  assert.ok(e.estacoes.every((s) => s.estado === 'livre'));
  assert.equal(new Set(e.estacoes.map((s) => s.id)).size, 10);
  assert.deepEqual(e.fila, []);
});

test('o tempo restante segue o relógio do aparelho', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0);
  assert.equal(L.restante(ps1, T0 + 5 * MIN), 10 * MIN);
  assert.equal(L.restante(ps1, T0 + 60 * MIN), 0);
});

test('pausar congela o tempo e iniciar continua de onde parou', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0, 'Marina');
  L.pausar(ps1, T0 + 5 * MIN);
  assert.equal(L.restante(ps1, T0 + 50 * MIN), 10 * MIN);
  L.iniciar(ps1, T0 + 50 * MIN);
  assert.equal(L.restante(ps1, T0 + 51 * MIN), 9 * MIN);
  assert.equal(ps1.jogador, 'Marina');
});

test('situação visual: livre, uso, acabando e pausa', () => {
  const { ps1 } = cenario();
  assert.equal(L.situacao(ps1, T0), 'livre');
  L.iniciar(ps1, T0);
  assert.equal(L.situacao(ps1, T0), 'uso');
  assert.equal(L.situacao(ps1, T0 + 13 * MIN - 1), 'uso');
  assert.equal(L.situacao(ps1, T0 + 13 * MIN), 'acabando');
  L.pausar(ps1, T0 + 14 * MIN);
  assert.equal(L.situacao(ps1, T0 + 14 * MIN), 'pausa');
});

test('em uso, ajustar muda só o tempo restante', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0);
  assert.equal(L.ajustar(ps1, 5 * MIN, T0), true);
  assert.equal(L.restante(ps1, T0), 20 * MIN);
  assert.equal(ps1.padraoMs, 15 * MIN);
});

test('pausada, ajustar muda o tempo guardado', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0);
  L.pausar(ps1, T0 + 5 * MIN);
  L.ajustar(ps1, -MIN, T0 + 9 * MIN);
  assert.equal(L.restante(ps1, T0 + 20 * MIN), 9 * MIN);
});

test('livre, ajustar muda o tempo padrão', () => {
  const { ps1 } = cenario();
  L.ajustar(ps1, MIN, T0);
  assert.equal(ps1.padraoMs, 16 * MIN);
});

test('ajuste não passa de 99:59 e não zera o cronômetro', () => {
  const { ps1 } = cenario();
  L.definirTempo(ps1, 98 * MIN, T0);
  L.ajustar(ps1, 5 * MIN, T0);
  assert.equal(L.relogio(ps1.padraoMs), '99:59');
  L.definirTempo(ps1, 3 * MIN, T0);
  assert.equal(L.ajustar(ps1, -5 * MIN, T0), false);
  assert.equal(ps1.padraoMs, 3 * MIN);
});

test('reiniciar volta ao tempo padrão mantendo o jogador', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0, 'Bia');
  L.reiniciar(ps1, T0 + 8 * MIN);
  assert.equal(L.restante(ps1, T0 + 8 * MIN), 15 * MIN);
  L.pausar(ps1, T0 + 10 * MIN);
  L.reiniciar(ps1, T0 + 10 * MIN);
  assert.equal(L.restante(ps1, T0 + 30 * MIN), 15 * MIN);
  assert.equal(ps1.estado, 'pausa');
  assert.equal(ps1.jogador, 'Bia');
});

test('encerrar libera a estação e limpa o jogador, sem alerta', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0, 'Bia');
  L.encerrar(ps1);
  assert.equal(ps1.estado, 'livre');
  assert.equal(ps1.jogador, '');
  assert.equal(ps1.alerta, false);
  assert.equal(L.restante(ps1, T0), 15 * MIN);
});

test('ao zerar, a estação fica livre e é avisada uma única vez', () => {
  const { e, ps1, ps2 } = cenario();
  L.iniciar(ps1, T0, 'Marina');
  L.iniciar(ps2, T0);
  L.ajustar(ps2, 5 * MIN, T0);
  assert.deepEqual(L.liberarVencidas(e, T0 + 15 * MIN - 1), []);
  assert.deepEqual(L.liberarVencidas(e, T0 + 15 * MIN), [{ id: ps1.id, nome: 'PS5 #01', jogador: 'Marina' }]);
  assert.equal(ps1.estado, 'livre');
  assert.equal(ps1.alerta, true);
  assert.equal(ps2.estado, 'uso');
  assert.deepEqual(L.liberarVencidas(e, T0 + 16 * MIN), []);
});

test('iniciar de novo apaga o alerta', () => {
  const { e, ps1 } = cenario();
  L.iniciar(ps1, T0);
  L.liberarVencidas(e, T0 + 20 * MIN);
  L.iniciar(ps1, T0 + 21 * MIN);
  assert.equal(ps1.alerta, false);
});

test('adiciona várias estações continuando a numeração', () => {
  const { e } = cenario();
  L.adicionarEstacoes(e, { categoria: ' PS5 ', quantidade: 2, padraoMs: 10 * MIN });
  assert.deepEqual(e.estacoes.slice(-2).map((s) => s.nome), ['PS5 #04', 'PS5 #05']);
  L.adicionarEstacoes(e, { categoria: 'Pinball', quantidade: 1, padraoMs: 10 * MIN });
  assert.equal(e.estacoes.at(-1).nome, 'Pinball #01');
  assert.equal(new Set(e.estacoes.map((s) => s.id)).size, 13);
});

test('lista as categorias sem repetir', () => {
  const { e } = cenario();
  assert.deepEqual(L.categorias(e), ['PS5', 'PC', 'Mesa', 'Simulador']);
});

test('a vaga sugerida respeita a preferência', () => {
  const { e, ps1, ps2, pc1 } = cenario();
  const qualquer = L.adicionarPessoa(e, { nome: 'Rafa' });
  const querPc = L.adicionarPessoa(e, { nome: 'Bia', preferencia: 'cat:PC' });
  const querPs2 = L.adicionarPessoa(e, { nome: 'Leo', preferencia: `est:${ps2.id}` });
  assert.equal(L.vagaPara(e, qualquer), ps1);
  assert.equal(L.vagaPara(e, querPc), pc1);
  assert.equal(L.vagaPara(e, querPs2), ps2);
  L.iniciar(ps2, T0);
  assert.equal(L.vagaPara(e, querPs2), null);
});

test('preferência por algo excluído vale como qualquer', () => {
  const { e, ps1, ps2 } = cenario();
  const p = L.adicionarPessoa(e, { nome: 'Leo', preferencia: `est:${ps2.id}` });
  L.removerEstacao(e, ps2.id);
  assert.equal(L.vagaPara(e, p), ps1);
  assert.equal(L.textoPreferencia(e, p), 'Qualquer estação');
});

test('enviar da fila inicia a estação e promove o próximo', () => {
  const { e, ps1 } = cenario();
  const a = L.adicionarPessoa(e, { nome: 'Marina' });
  L.adicionarPessoa(e, { nome: 'Rafa' });
  assert.equal(L.enviar(e, a.id, ps1.id, T0), true);
  assert.equal(ps1.jogador, 'Marina');
  assert.equal(L.restante(ps1, T0), 15 * MIN);
  assert.deepEqual(e.fila.map((p) => p.nome), ['Rafa']);
});

test('não envia para estação ocupada nem perde a pessoa', () => {
  const { e, ps1 } = cenario();
  const a = L.adicionarPessoa(e, { nome: 'Marina' });
  L.iniciar(ps1, T0, 'Outro');
  assert.equal(L.enviar(e, a.id, ps1.id, T0), false);
  assert.equal(ps1.jogador, 'Outro');
  assert.equal(e.fila.length, 1);
});

test('a estação chama o primeiro da fila que aceita jogar nela', () => {
  const { e, ps1, pc1 } = cenario();
  L.adicionarPessoa(e, { nome: 'Marina', preferencia: 'cat:PC' });
  L.adicionarPessoa(e, { nome: 'Rafa' });
  assert.equal(L.proximoPara(e, ps1).nome, 'Rafa');
  assert.equal(L.proximoPara(e, pc1).nome, 'Marina');
});

test('move pessoas na fila sem sair dos limites', () => {
  const { e } = cenario();
  const [a, b, c] = ['A', 'B', 'C'].map((nome) => L.adicionarPessoa(e, { nome }));
  const ordem = () => e.fila.map((p) => p.nome).join('');
  L.mover(e, c.id, 0);
  assert.equal(ordem(), 'CAB');
  L.mover(e, c.id, 99);
  assert.equal(ordem(), 'ABC');
  L.mover(e, a.id, -1);
  assert.equal(ordem(), 'ABC');
  L.removerPessoa(e, b.id);
  assert.equal(ordem(), 'AC');
});

test('dados salvos voltam iguais depois de fechar o app', () => {
  const { e, ps1 } = cenario();
  L.iniciar(ps1, T0, 'Marina');
  L.adicionarPessoa(e, { nome: 'Rafa', preferencia: 'cat:PC', obs: 'camisa azul' });
  const volta = L.carregar(JSON.stringify(e));
  assert.deepEqual(volta, e);
  assert.equal(L.restante(volta.estacoes[0], T0 + MIN), 14 * MIN);
  assert.deepEqual(L.liberarVencidas(volta, T0 + 60 * MIN).map((x) => x.jogador), ['Marina']);
});

test('dados ausentes ou corrompidos abrem a configuração inicial', () => {
  for (const ruim of [null, '', '{quebrado', '42', '{}', '{"estacoes":[{"id":1}],"fila":[]}', '{"estacoes":[null],"fila":[]}']) {
    assert.equal(L.carregar(ruim).estacoes.length, 10, `entrada: ${ruim}`);
  }
});

test('aceita um painel salvo sem nenhuma estação', () => {
  const { e } = cenario();
  e.estacoes = [];
  assert.equal(L.carregar(JSON.stringify(e)).estacoes.length, 0);
});

test('a fila distribui as vagas por ordem de chegada, sem repetir estação', () => {
  const { e } = cenario();
  e.estacoes.filter((s) => s.categoria === 'PS5').forEach((s) => L.iniciar(s, T0));
  e.estacoes.filter((s) => s.categoria === 'PC').slice(1).forEach((s) => L.iniciar(s, T0));
  const ana = L.adicionarPessoa(e, { nome: 'Ana', preferencia: 'cat:PS5' });
  const gui = L.adicionarPessoa(e, { nome: 'Guilherme', preferencia: 'cat:PC' });
  const leo = L.adicionarPessoa(e, { nome: 'Leo', preferencia: 'cat:PC' });
  const bia = L.adicionarPessoa(e, { nome: 'Bia' });
  const vagas = L.vagasDaFila(e);
  assert.equal(vagas.has(ana.id), false);
  assert.equal(vagas.get(gui.id).nome, 'PC #01');
  assert.equal(vagas.has(leo.id), false);
  assert.equal(vagas.get(bia.id).nome, 'Mesa #01');
});

test('a espera é o menor tempo entre as estações que servem', () => {
  const { e, ps1, ps2, pc1 } = cenario();
  const ps3 = e.estacoes[2];
  [ps1, ps2, ps3, pc1].forEach((s) => L.iniciar(s, T0));
  L.definirTempo(ps2, 4 * MIN, T0);
  L.definirTempo(pc1, MIN, T0);
  L.pausar(ps3, T0);
  const ana = L.adicionarPessoa(e, { nome: 'Ana', preferencia: 'cat:PS5' });
  assert.equal(L.esperaPara(e, ana, T0 + MIN), 3 * MIN);
});

test('sem nenhum tempo correndo, a espera é desconhecida', () => {
  const { e, ps1 } = cenario();
  L.iniciar(ps1, T0);
  L.pausar(ps1, T0);
  const ana = L.adicionarPessoa(e, { nome: 'Ana', preferencia: `est:${ps1.id}` });
  assert.equal(L.esperaPara(e, ana, T0), null);
});

test('a estação lembra quem acabou até a próxima partida', () => {
  const { e, ps1 } = cenario();
  L.iniciar(ps1, T0, 'Bia');
  L.liberarVencidas(e, T0 + 15 * MIN);
  assert.deepEqual(ps1.acabou, { jogador: 'Bia' });
  L.ajustar(ps1, MIN, T0 + 16 * MIN);
  assert.deepEqual(ps1.acabou, { jogador: 'Bia' });
  L.iniciar(ps1, T0 + 17 * MIN, 'Leo');
  assert.equal(ps1.acabou, null);
});

test('encerrar antes da hora não marca como acabou', () => {
  const { ps1 } = cenario();
  L.iniciar(ps1, T0, 'Bia');
  L.encerrar(ps1);
  assert.equal(ps1.acabou, null);
});

test('abre dados salvos pela versão anterior, sem a marca de acabou', () => {
  const { e, ps1 } = cenario();
  L.iniciar(ps1, T0, 'Marina');
  e.estacoes.forEach((s) => { delete s.acabou; });
  assert.equal(L.carregar(JSON.stringify(e)).estacoes[0].jogador, 'Marina');
});
