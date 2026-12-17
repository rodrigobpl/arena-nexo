'use strict';
// /balance-check: matriz estilo × estilo (vitórias da linha contra a coluna). node testes/matriz.js [lutas_por_par]
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'), A = require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js');
var N = +process.argv[2] || 16, est = Object.keys(R.ESTILOS), arenas = Object.keys(A.MAPAS);
var habs = [['estaca_cristal', 'onda_mare', 'reflexo_espelhado'], ['lamina_plasma', 'teleporte_curto', 'barreira_cristal'], ['rajada_termica', 'descarga_voltaica', 'teleporte_curto'], ['estaca_cristal', 'barreira_cristal', 'teleporte_curto']];
function mk(e, h) { return I.validarParceiro({ nexo: 'parceiro', identidade: { nome: e, aparencia: 'x', personalidade: 'x' }, habilidades: h.map(function (id) { return { id: id }; }), estrategia: { estilo: e } }, R.CATALOGO).parceiro; }
var V = {}, tot = {}, stats = {};
est.forEach(function (a) { V[a] = {}; tot[a] = [0, 0]; stats[a] = { esq: 0, bloq: 0, contra: 0, n: 0, dur: 0 }; });
est.forEach(function (a, i) { est.forEach(function (b, j) {
  if (i >= j) return; var w = 0;
  for (var s = 0; s < N; s++) {
    var lados = s % 2 ? [b, a] : [a, b];
    var l = M.simular({ parceiros: [mk(lados[0], habs[s % 4]), mk(lados[1], habs[(s + 1) % 4])], arena: arenas[s % 5], semente: 7000 + s * 31 + i * 7 + j });
    var vA = l.fim.vencedor === (s % 2 ? 1 : 0); if (vA) w++; else if (l.fim.vencedor === -1) w += 0.5;
    [0, 1].forEach(function (k) { var e = l.lutadores[k].est2, st = stats[lados[k]]; st.esq += e.esquivasOk; st.bloq += e.bloqueios; st.contra += e.contraAtaques; st.n++; st.dur += l.fim.t; });
  }
  V[a][b] = w / N; V[b][a] = 1 - w / N; tot[a][0] += w; tot[a][1] += N; tot[b][0] += N - w; tot[b][1] += N;
}); });
var linhas = ['            ' + est.map(function (e) { return e.slice(0, 6).padStart(7); }).join('') + '   total  esq bloq contra dur'];
est.forEach(function (a) { var st = stats[a];
  linhas.push(a.padEnd(12) + est.map(function (b) { return (a === b ? '   -' : String(Math.round(V[a][b] * 100)).padStart(4) + '%').padStart(7); }).join('') +
    String(Math.round(100 * tot[a][0] / tot[a][1])).padStart(6) + '%' + (st.esq / st.n).toFixed(1).padStart(5) + (st.bloq / st.n).toFixed(1).padStart(5) + (st.contra / st.n).toFixed(1).padStart(7) + (st.dur / st.n).toFixed(0).padStart(4) + 's'); });
console.log(linhas.join('\n'));
require('fs').writeFileSync(path.join(__dirname, 'resultado_matriz.txt'), linhas.join('\n') + '\n');
