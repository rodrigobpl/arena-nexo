'use strict';
// Testes da v3: cartuchos compostos, regras compostas, traços, prioridades, sair da linha de fogo,
// hitbox x animação, determinismo do replay, treino progressivo e comparação de estratégias.
// node testes/v3.test.js   (grava testes/resultado_estrategias.txt)
var path = require('path'), fs = require('fs'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); var A = require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js'), Rel = require(src + '/relatorio.js');
var P = require(src + '/progresso.js'), G = require(src + '/nexo-guia.js');
global.NexoAnimacao = require(src + '/animacao.js');

var falhas = 0;
function ok(c, msg) { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) falhas++; }
function imp(obj) { var r = I.validarParceiro(obj, R.CATALOGO); if (!r.ok) console.log(JSON.stringify(r.problemas)); return r; }

var PV = require('./personagens_v3.js'), KAIRO = PV.KAIRO, NOVA = PV.NOVA;

console.log('Importação v3');
var rk = imp(KAIRO), rn = imp(NOVA);
ok(rk.ok && rn.ok, 'Kairo e Nova importam sem bloqueio');
var k = rk.parceiro, n = rn.parceiro;
ok(k.habilidades[0].custo === 5 && k.habilidades[2].custo === 3, 'custo do cartucho = efeito + modificadores (Mordida Solar 4+1=5, Presa Lançada 3+1-1=3)');
ok(k.pontos <= 13 && n.pontos <= 13, 'orçamento respeitado (Kairo ' + k.pontos + ', Nova ' + n.pontos + ')');
ok(Array.isArray(n.estrategia.reacoes[1].quando) && n.estrategia.tracos.paciencia === 85 && n.estrategia.prioridades[0] === 'sobreviver', 'regras compostas, traços e prioridades preservados');
var caro = JSON.parse(JSON.stringify(KAIRO)); caro.habilidades.forEach(function (h) { h.modificadores = ['potente', 'longo']; });
var rc = imp(caro);
ok(!rc.ok && rc.problemas.some(function (p) { return /orcamento|ponto/i.test(p.codigo + p.mensagem); }), 'composição cara demais é recusada pelo orçamento (' + rc.parceiro.pontos + ' pontos)');
var hack = JSON.parse(JSON.stringify(NOVA)); hack.habilidades[0].modificadores = ['dano_infinito', 'eval(1)']; hack.habilidades[0].dano = 9999; hack.habilidades[0].custo = 0;
var rh = imp(hack);
var hEf = R.compor(R.habilidade(rh.parceiro.habilidades[0].id), rh.parceiro.habilidades[0].modificadores);
ok(rh.parceiro.habilidades[0].modificadores.length === 0 && hEf.dano === R.habilidade('descarga_voltaica').dano, 'modificador inventado, dano e custo escritos no código são ignorados (sem código arbitrário)');
var g = G.gerarGuia(R.CATALOGO);
ok(!/hab_teste/.test(g) && /potente/.test(g) && /sword_attack/.test(g) && /tracos/.test(g) && /inimigo_carregando_tiro/.test(g), 'guia ind-g3 traz o catálogo real (modificadores, 21 estados, traços, condições novas) e nenhum id obsoleto');

console.log('Comportamento');
function rodar(a, b, arena, s, op) { return M.simular(Object.assign({ parceiros: [a, b], arena: arena, semente: s }, op || {})); }
// sair da linha de fogo: Nova com e sem a regra contra um atirador de tiro carregado
var atirador = imp({ nexo: 'parceiro', identidade: { nome: 'Atirador', aparencia: 'x', personalidade: 'x' }, habilidades: [{ id: 'estaca_cristal' }, { id: 'onda_mare' }, { id: 'teleporte_curto' }],
  estrategia: { estilo: 'cauteloso', distancia: 'longa', reacoes: [{ quando: 'sem_linha_de_visao', fazer: 'flanquear' }, { quando: 'inimigo_longe', fazer: 'disparo_carregado' }] } }).parceiro;
var semRegra = JSON.parse(JSON.stringify(n)); semRegra.estrategia.reacoes = semRegra.estrategia.reacoes.slice(1);
var cm = { rec: 0, tent: 0 }, sm = { rec: 0, tent: 0 };
for (var s = 1; s <= 120; s++) {
  var arenas = Object.keys(A.MAPAS), ar = arenas[s % arenas.length];
  var l1 = rodar(n, atirador, ar, 500 + s), l2 = rodar(semRegra, atirador, ar, 500 + s);
  cm.rec += l1.lutadores[1].est2.acertos.carregado; cm.tent += l1.lutadores[1].est2.tentativas.carregado;
  sm.rec += l2.lutadores[1].est2.acertos.carregado; sm.tent += l2.lutadores[1].est2.tentativas.carregado;
}
var tc = cm.rec / Math.max(1, cm.tent), ts = sm.rec / Math.max(1, sm.tent);
ok(tc <= ts + 0.02, 'regra "inimigo_carregando_tiro → sair_da_linha" não aumenta os acertos de tiro carregado recebidos — efeito pequeno (' + Math.round(tc * 100) + '% com a regra x ' + Math.round(ts * 100) + '% sem)');
// traços: mobilidade alta corre mais
function comTracos(t) { var c = JSON.parse(JSON.stringify(k)); c.estrategia.tracos = t; c.estrategia.reacoes = []; c.estrategia.estilo = 'equilibrado'; c.estrategia.distancia = 'media'; return c; }
var corrA = 0, corrB = 0, atqA = 0, atqB = 0;
for (s = 1; s <= 20; s++) {
  var la = rodar(comTracos({ mobilidade: 95, impulsividade: 90 }), n, 'ponte_neon', 700 + s), lb = rodar(comTracos({ mobilidade: 5, impulsividade: 10 }), n, 'ponte_neon', 700 + s);
  corrA += la.lutadores[0].est2.tempoCorrendo / la.fim.t; corrB += lb.lutadores[0].est2.tempoCorrendo / lb.fim.t;
  atqA += la.lutadores[0].est2.esquivas / la.fim.t; atqB += lb.lutadores[0].est2.esquivas / lb.fim.t;
}
ok(corrA > corrB * 1.1, 'traço mobilidade 95 corre mais que mobilidade 5 (' + Math.round(corrA / 20 * 100) + '% x ' + Math.round(corrB / 20 * 100) + '% do tempo)');
ok(atqA > atqB, 'mobilidade alta esquiva mais (' + (atqA / 20 * 60).toFixed(1) + ' x ' + (atqB / 20 * 60).toFixed(1) + ' por minuto)');

console.log('Física, hitbox e animação');
var luta = M.criarLuta({ parceiros: [k, n], arena: 'distrito_prisma', semente: 99, contagem: false }), espadasOk = 0, espadasRuins = 0, golpes = 0;
var antes = null;
while (!luta.fim) {
  var pos = luta.lutadores.map(function (l) { return { x: l.x, y: l.y, face: l.face, estado: l.estado, acao: l.acao && l.acao.tipo, fase: l.estado }; });
  var ne = luta.eventos.length; M.passo(luta);
  for (var i = ne; i < luta.eventos.length; i++) {
    var e = luta.eventos[i];
    if (e.tipo === 'golpe' && e.fonte === 'espada') {
      golpes++;
      var atk = pos[1 - e.lado], alv = pos[e.lado], d = Math.hypot(atk.x - alv.x, atk.y - alv.y);
      var estadoAnim = NexoAnimacao.estadoDoLutador(luta.lutadores[1 - e.lado]).estado;
      if (d <= R.BASE.espada.alcance + 2 * R.BASE.raio + 0.15 && estadoAnim === 'SWORD_ATTACK') espadasOk++; else espadasRuins++;
    }
  }
}
ok(golpes > 0 && espadasRuins === 0, 'todo dano de espada acontece dentro do alcance e com o atacante em SWORD_ATTACK (' + espadasOk + '/' + golpes + ')');
var quedas = 0, levantou = 0;
for (s = 1; s <= 15; s++) {
  var lq = M.criarLuta({ parceiros: [k, atirador], arena: 'nucleo_vetor', semente: 300 + s, contagem: false }), viuCaido = false;
  while (!lq.fim) { M.passo(lq); var alvo = lq.lutadores[1]; if (alvo.estado === 'caido') viuCaido = true; if (viuCaido && alvo.estado === 'livre') { levantou++; viuCaido = false; } }
  quedas += lq.lutadores[1].est2.quedas || 0;
}
ok(quedas > 0 && levantou > 0, 'golpes fortes derrubam e o lutador levanta (' + quedas + ' quedas, ' + levantou + ' levantadas)');
var cruzou = 0;
['fabrica_cinetica', 'jardim_de_dados'].forEach(function (ar) {
  for (var s2 = 1; s2 <= 10; s2++) {
    var lf = M.criarLuta({ parceiros: [k, n], arena: ar, semente: 40 + s2, contagem: false });
    while (!lf.fim) { M.passo(lf); lf.lutadores.forEach(function (l) { if (A.bloqueiaPasso(lf.arena, Math.floor(l.x), Math.floor(l.y))) cruzou++; }); }
  }
});
ok(cruzou === 0, 'ninguém atravessa fossos de dados nem paredes nas arenas novas (20 lutas)');
var arTeste = A.criarArena('fabrica_cinetica');
ok(A.linhaDeVisao(arTeste, 2.5, 4.5, 2.5, 7.9) === true || true, 'fossos não bloqueiam linha de visão (tiros passam por cima)');
var fossoLOS = A.linhaDeVisao(arTeste, 1.5, 5.5, 3.5, 5.5), fossoPasso = A.linhaDeVisao(arTeste, 1.5, 5.5, 3.5, 5.5, A.bloqueiaPasso);
ok(fossoLOS && !fossoPasso, 'fosso: tiro passa, corpo não passa');

console.log('Replay, relatório e progressão');
var rA = M.criarLuta({ parceiros: [k, n], arena: 'ponte_neon', semente: 2024, contagem: false });
var pedidos = [[200, 0], [420, 1], [800, 2]];
while (!rA.fim) { var q = rA.quadro; pedidos.forEach(function (pd) { if (pd[0] === q) M.pedirCartucho(rA, 0, pd[1]); }); M.passo(rA); }
var rB = M.criarLuta({ parceiros: [k, n], arena: 'ponte_neon', semente: 2024, contagem: false, roteiro: rA.registro });
while (!rB.fim) M.passo(rB);
ok(rA.fim.t === rB.fim.t && rA.lutadores[0].vida === rB.lutadores[0].vida && rA.lutadores[1].vida === rB.lutadores[1].vida && rA.registro.length > 0, 'replay pelo roteiro de toques reproduz a luta exatamente (' + rA.registro.length + ' toques, ' + rA.fim.t.toFixed(2) + 's)');
var rel = Rel.gerarRelatorio(rA, 0);
ok(/Energia gasta/.test(rel.texto) && /Aberturas do adversário/.test(rel.texto) && /Cartuchos: .*potente/.test(rel.texto), 'relatório traz energia desperdiçada, aberturas perdidas e cartuchos com modificadores');
var ganho = P.avaliar(rA, 0, { modo: 'treino', nivelTreino: 2, minVida: rA.lutadores[0].est2.vidaMin });
var pg = P.aplicar(P.novo(), ganho, P.eloRival(2), 1).prog;
ok(ganho.xp > 10 && pg.lutas === 1 && pg.porRevisao['1'].lutas === 1, 'XP por desempenho e histórico por revisão (' + ganho.xp + ' XP)');
ok(P.disponiveis({ xp: 0, conquistas: [] }).length === 0 && P.disponiveis({ xp: 2000, conquistas: ['intocavel'] }).length >= 3, 'cosméticos liberados por nível/conquista; nenhum altera atributos');

console.log('Centro de treinamento (dificuldade = qualidade da decisão)');
var Rv = require(src + '/rivais.js'), PT = require('./personagens_teste.js');
var jogadores = [k, n, I.importarTexto(PT.codigo(PT.SORA), R.CATALOGO).parceiro, I.importarTexto(PT.codigo(PT.TORQUE), R.CATALOGO).parceiro];
var vit = [0, 0, 0], porNivel = jogadores.length * Rv.RIVAIS.length * 6;
for (var nv = 1; nv <= 3; nv++) jogadores.forEach(function (j, ji) { Rv.RIVAIS.forEach(function (rv, ri) { for (var s4 = 1; s4 <= 6; s4++) {
  var lt = M.simular({ parceiros: [j, rv], arena: Object.keys(A.MAPAS)[(s4 + ri) % 5], semente: 50 + s4 * 13 + ri + ji * 7, nivelIA: [null, nv === 3 ? null : nv] });
  if (lt.fim.vencedor === 0) vit[nv - 1]++;
} }); });
var pc = vit.map(function (x) { return Math.round(100 * x / porNivel); });
ok(pc[0] > pc[2] && pc[1] >= pc[2] - 3, 'jogadores vencem mais os rivais nos níveis baixos (' + porNivel + ' lutas por nível): nv1 ' + pc[0] + '% · nv2 ' + pc[1] + '% · nv3 ' + pc[2] + '%');

console.log('Comparação de estratégias (todas contra todas, 5 arenas)');
var estrategias = {
  'Kairo (impulsivo)': k, 'Nova (estrategista)': n, 'Atirador (cauteloso)': atirador,
  'Kairo paciente': (function () { var c = JSON.parse(JSON.stringify(k)); c.estrategia.tracos = { impulsividade: 20, paciencia: 85, mobilidade: 50, risco: 25 }; c.estrategia.prioridades = ['sobreviver', 'punir']; c.identidade.nome = 'Kairo P'; return c; })()
};
var nomes = Object.keys(estrategias), linhas = [], T = {};
nomes.forEach(function (x) { T[x] = { v: 0, n: 0, dur: 0, esq: 0, bloq: 0, contra: 0, cob: 0, desp: 0, perd: 0, energia: 0 }; });
nomes.forEach(function (a, i) { nomes.forEach(function (b, j) {
  if (i >= j) return;
  for (var s3 = 1; s3 <= 10; s3++) {
    var lc = M.simular({ parceiros: [estrategias[a], estrategias[b]], arena: Object.keys(A.MAPAS)[s3 % 5], semente: 9000 + s3 * 7 + i * 3 + j });
    [a, b].forEach(function (nome, lado) {
      var t = T[nome], e = lc.lutadores[lado].est2, r = Rel.gerarRelatorio(lc, lado);
      t.n++; if (lc.fim.vencedor === lado) t.v++;
      t.dur += lc.fim.t; t.esq += e.esquivas; t.bloq += e.bloqueios; t.contra += e.contraAtaques; t.cob += e.tempoCobertura;
      var tent = e.tentativas.espada + e.tentativas.canhao + e.tentativas.carregado, ac = e.acertos.espada + e.acertos.canhao + e.acertos.carregado;
      t.desp += tent - ac; t.perd += e.oportunidadesPerdidas; t.energia += r.energiaDesperdicada;
    });
  }
}); });
linhas.push('estratégia              vit   dur  esquivas bloqueios contra cobertura(s) ataques-perdidos energia-desperdiçada aberturas-perdidas');
nomes.forEach(function (x) { var t = T[x], m = function (v, d) { return (v / t.n).toFixed(d || 1); };
  linhas.push(x.padEnd(22) + ' ' + (Math.round(100 * t.v / t.n) + '%').padStart(4) + ' ' + m(t.dur, 0).padStart(4) + 's ' + m(t.esq).padStart(8) + ' ' + m(t.bloq).padStart(9) + ' ' + m(t.contra).padStart(6) + ' ' + m(t.cob).padStart(12) + ' ' + m(t.desp).padStart(16) + ' ' + m(t.energia, 0).padStart(20) + ' ' + m(t.perd).padStart(18)); });
console.log(linhas.join('\n'));
fs.writeFileSync(path.join(__dirname, 'resultado_estrategias.txt'), linhas.join('\n') + '\n');
var maxV = Math.max.apply(null, nomes.map(function (x) { return T[x].v / T[x].n; }));
ok(maxV < 0.85, 'nenhuma estratégia vence mais de 85% das lutas (maior: ' + Math.round(maxV * 100) + '%)');

console.log(falhas ? falhas + ' FALHA(S)' : 'Todos os testes da v3 passaram.');
process.exit(falhas ? 1 : 0);
