'use strict';
// Equilíbrio entre arenas: nenhum estilo pode ter vantagem permanente em um mapa. node testes/arenas.js
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); var A = require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js');
function mk(nome, estilo, habs) {
  return I.validarParceiro({ nexo: 'parceiro', identidade: { nome: nome, aparencia: 'x', personalidade: 'x' },
    habilidades: habs.map(function (id) { return { id: id }; }), estrategia: { estilo: estilo } }, R.CATALOGO).parceiro;
}
var estilos = Object.keys(R.ESTILOS), N = +process.argv[2] || 12, pior = 0;
var habs = [['estaca_cristal', 'onda_mare', 'reflexo_espelhado'], ['lamina_plasma', 'teleporte_curto', 'barreira_cristal'], ['rajada_termica', 'descarga_voltaica', 'teleporte_curto']];
Object.keys(A.MAPAS).forEach(function (ar) {
  var v = {}, dur = 0, n = 0, semVisao = 0, fossoTravessia = 0;
  estilos.forEach(function (e) { v[e] = [0, 0]; });
  estilos.forEach(function (e1, i) { estilos.forEach(function (e2, j) {
    if (i >= j) return;
    for (var s = 0; s < N; s++) {
      var luta = M.simular({ parceiros: [mk('A', e1, habs[s % 3]), mk('B', e2, habs[(s + 1) % 3])], arena: ar, semente: 4000 + s * 17 + i * 3 + j });
      var w = luta.fim.vencedor;
      v[e1][1]++; v[e2][1]++; if (w === 0) v[e1][0]++; else if (w === 1) v[e2][0]++;
      dur += luta.fim.t; n++; semVisao += (luta.lutadores[0].est2.tempoSemVisao + luta.lutadores[1].est2.tempoSemVisao) / (2 * luta.fim.t);
      // ninguém pode estar dentro de um fosso ou parede
      luta.lutadores.forEach(function (l) { if (A.bloqueiaPasso(luta.arena, Math.floor(l.x), Math.floor(l.y))) fossoTravessia++; });
    }
  }); });
  var linha = estilos.map(function (e) { var p = Math.round(100 * v[e][0] / v[e][1]); pior = Math.max(pior, Math.abs(p - 50)); return e.slice(0, 5) + ' ' + p + '%'; }).join('  ');
  console.log(A.MAPAS[ar].nome.padEnd(18), linha, '| dur ' + (dur / n).toFixed(0) + 's | sem visão ' + (100 * semVisao / n).toFixed(0) + '% | dentro de bloqueio ' + fossoTravessia);
  if (fossoTravessia) { console.error('FALHA: lutador terminou dentro de casa bloqueada em ' + ar); process.exit(1); }
});
console.log('Maior desvio de 50% em qualquer arena: ' + pior + ' pontos');
