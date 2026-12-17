'use strict';
// Teste obrigatório: dois personagens diferentes, importados pelo mesmo caminho dos jogadores.
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js'), T = require('./personagens_teste.js');
var falhas = 0; function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++; }
var a = I.importarTexto(T.codigo(T.SORA), R.CATALOGO), b = I.importarTexto(T.codigo(T.TORQUE), R.CATALOGO);
ok(a.ok && b.ok, 'Sora e Torque importados a partir do texto da IA (com crases em volta)');
var A = a.parceiro, Bp = b.parceiro;
ok(A.aparencia.cabelo === 'rabo' && A.aparencia.cor_cabelo === '#ff8ac2' && Bp.aparencia.cabeca === 'robotica' && Bp.aparencia.acessorios.join() === 'chifres,mochila', 'aparência original preservada (cabelo, cabeça, acessórios)');
ok(A.habilidades[2].elemento === 'raio' && A.habilidades[2].efeito.forma === 'estrelas' && A.habilidades[0].ativacao === 'giro', 'elemento, gesto e efeito escolhidos pelo criador mantidos');
ok(A.pontos === 8 && Bp.pontos === 13, 'custos vêm do catálogo (8 e 13 pontos)');
var est = { 0: null, 1: null }, n = 40, vit = [0, 0], dur = 0, usos = [[0, 0, 0], [0, 0, 0]];
var agg = [{}, {}];
for (var s = 0; s < n; s++) {
  var lados = s % 2 ? [Bp, A] : [A, Bp];
  var luta = M.simular({ parceiros: lados, arena: Object.keys(require(src + '/arena.js').MAPAS)[s % 3], semente: 3000 + s });
  dur += luta.fim.t;
  luta.lutadores.forEach(function (l) {
    var k = l.nome === 'Sora' ? 0 : 1, e = l.est2, g = agg[k], min = luta.fim.t / 60;
    if (luta.fim.vencedor === l.lado) vit[k]++;
    g.dist = (g.dist || 0) + e.distanciaMedia / e.amostrasDist / n;
    g.corre = (g.corre || 0) + e.tempoCorrendo / luta.fim.t / n;
    g.esq = (g.esq || 0) + e.esquivas / min / n;
    g.bloq = (g.bloq || 0) + e.bloqueios / min / n;
    g.espada = (g.espada || 0) + e.tentativas.espada / min / n;
    e.habUsos.forEach(function (u, i) { usos[k][i] += u; });
  });
}
console.log('\n           dist   corre  esquivas/min  bloqueios/min  espada/min  vitórias');
['Sora  ', 'Torque'].forEach(function (nome, k) {
  var g = agg[k];
  console.log('  ' + nome + '   ' + g.dist.toFixed(1) + '   ' + (100 * g.corre).toFixed(0) + '%      ' + g.esq.toFixed(1) + '           ' + g.bloq.toFixed(1) + '          ' + g.espada.toFixed(1) + '       ' + vit[k] + '/' + n);
});
console.log('  usos de habilidade  Sora:', usos[0].join('/'), ' Torque:', usos[1].join('/'), ' duração média', (dur / n).toFixed(0) + 's');
ok(agg[0].corre > agg[1].corre * 2, 'Sora (evasiva) corre muito mais que Torque (defensivo)');
ok(agg[0].esq > agg[1].esq, 'Sora esquiva mais');
ok(agg[1].bloq > agg[0].bloq, 'Torque bloqueia mais');
ok(usos[0].every(function (u) { return u > 0; }) && usos[1].every(function (u) { return u > 0; }), 'as seis habilidades são usadas');
ok(vit[0] > 5 && vit[1] > 5, 'nenhum dos dois vence sempre');
console.log(falhas ? falhas + ' FALHA(S)' : 'Teste obrigatório passou.');
process.exit(falhas ? 1 : 0);
