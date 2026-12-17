'use strict';
// Mede se os estilos produzem comportamentos diferentes: node testes/estilos.js
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js');
function mk(nome, estilo) {
  return I.validarParceiro({ nexo: 'parceiro', identidade: { nome: nome, aparencia: 'x', personalidade: 'x' },
    habilidades: [{ id: 'estaca_cristal' }, { id: 'onda_mare' }, { id: 'reflexo_espelhado' }],
    estrategia: { estilo: estilo } }, R.CATALOGO).parceiro;
}
var adv = mk('Sparring', 'equilibrado');
var linhas = [], N = 40;
Object.keys(R.ESTILOS).forEach(function (e) {
  var t = { dist: 0, corr: 0, parado: 0, esq: 0, bloq: 0, cob: 0, atq: 0, perto: 0, vit: 0, dur: 0 };
  for (var s = 0; s < N; s++) {
    var luta = M.simular({ parceiros: [mk('Teste', e), adv], arena: ['distrito_prisma', 'nucleo_vetor', 'ponte_neon'][s % 3], semente: 900 + s });
    var l = luta.lutadores[0], x = l.est2, min = luta.fim.t / 60;
    t.dur += luta.fim.t; t.dist += x.distanciaMedia / x.amostrasDist;
    t.corr += x.tempoCorrendo / luta.fim.t; t.parado += x.tempoParado / luta.fim.t;
    t.esq += x.esquivas / min; t.bloq += x.bloqueios / min; t.cob += x.tempoSemVisao / luta.fim.t;
    t.atq += (x.tentativas.espada + x.tentativas.canhao + x.tentativas.carregado + x.habUsos[0] + x.habUsos[1] + x.habUsos[2]) / min;
    t.perto += x.tentativas.espada / min;
    if (luta.fim.vencedor === 0) t.vit++; if (luta.fim.motivo === 'tempo') t.tempo = (t.tempo || 0) + 1;
  }
  function m(k, f) { return (t[k] / N * (f || 1)).toFixed(k === 'dist' ? 1 : 0); }
  linhas.push([e.padEnd(12), m('dist'), m('corr', 100) + '%', m('parado', 100) + '%', m('esq'), m('bloq'), m('cob', 100) + '%', m('atq'), m('perto'), (100 * t.vit / N).toFixed(0) + '%', 'tempo ' + (t.tempo || 0), 'dur ' + (t.dur / N).toFixed(0)].join('  '));
});
console.log('estilo        dist  corre  parado esq/min bloq/min sem-visão atq/min espada/min vitórias(vs equilibrado)');
linhas.forEach(function (l) { console.log(l); });
