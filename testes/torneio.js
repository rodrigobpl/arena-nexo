/*
 * Torneio de balanceamento: rivais entre si e montagens aleatórias válidas.
 * Uso: node testes/torneio.js [lutas_por_par]
 */
'use strict';
var path = require('path');
var src = path.join(__dirname, '..', 'src');
var R = require(path.join(src, 'regras.js'));
require(path.join(src, 'arena.js'));
require(path.join(src, 'ia.js'));
var M = require(path.join(src, 'motor.js'));
var I = require(path.join(src, 'nexo-importador.js'));
var RIV = require(path.join(src, 'rivais.js')).RIVAIS;

var N = parseInt(process.argv[2] || '6', 10);
var arenas = Object.keys(require(path.join(src, 'arena.js')).MAPAS);

function validar(p) {
  var r = I.validarParceiro(JSON.parse(JSON.stringify(p)), R.CATALOGO);
  if (!r.ok) throw new Error('inválido: ' + p.identidade.nome + ' ' + JSON.stringify(r.problemas));
  return r.parceiro;
}

var rivais = RIV.map(validar);

// montagens aleatórias válidas
var semente = 12345;
function rnd() { semente = (semente * 1103515245 + 12345) & 0x7fffffff; return semente / 0x7fffffff; }
var ids = R.HABILIDADES.map(function (h) { return h.id; });
var combos = [];
for (var a = 0; a < 8; a++) for (var b = a + 1; b < 8; b++) for (var c = b + 1; c < 8; c++) {
  var custo = R.HABILIDADES[a].custo + R.HABILIDADES[b].custo + R.HABILIDADES[c].custo;
  if (custo <= 13) combos.push([ids[a], ids[b], ids[c]]);
}
var estilos = Object.keys(R.ESTILOS), dists = Object.keys(R.DISTANCIAS);
var aleatorios = [], mods = R.MODIFICADORES.map(function (m) { return m.id; });
var statMod = {};
for (var k = 0; k < 60; k++) {
  var cb = combos[Math.floor(rnd() * combos.length)];
  var est = estilos[k % estilos.length];
  // modificadores aleatórios que caibam no orçamento
  var habs = cb.map(function (id) { return { id: id, nome: id, modificadores: [] }; });
  for (var tent = 0; tent < 4; tent++) {
    var h = habs[Math.floor(rnd() * 3)], m = mods[Math.floor(rnd() * mods.length)];
    if (h.modificadores.length >= 2 || h.modificadores.indexOf(m) >= 0) continue;
    h.modificadores.push(m);
    var total = habs.reduce(function (a, x) { return a + R.custoCartucho(R.habilidade(x.id), x.modificadores); }, 0);
    if (total > 13) h.modificadores.pop();
  }
  aleatorios.push(validar({ nexo: 'parceiro', formato: 1,
    identidade: { nome: 'A' + k, aparencia: 'x', personalidade: 'x' },
    habilidades: habs,
    estrategia: { estilo: est, distancia: dists[Math.floor(rnd() * 3)], reacoes: [],
      tracos: { impulsividade: Math.floor(rnd() * 101), paciencia: Math.floor(rnd() * 101), mobilidade: Math.floor(rnd() * 101), risco: Math.floor(rnd() * 101) } } }));
}

var stats = { hab: {}, estilo: {}, duracao: [], tempo: 0, total: 0, acoes: { esquivas: 0, bloqueios: 0, contra: 0, cobertura: 0, interrompido: 0, refletidos: 0, perfeitos: 0 } };
function conta(chave, mapa, venceu) {
  var s = mapa[chave] || (mapa[chave] = { v: 0, n: 0 });
  s.n++; if (venceu) s.v++;
}
function lutar(pa, pb, sem, ar) {
  var luta = M.simular({ parceiros: [pa, pb], arena: ar, semente: sem });
  var v = luta.fim ? luta.fim.vencedor : -1;
  stats.total++; stats.duracao.push(luta.fim ? luta.fim.t : 99);
  if (luta.fim && luta.fim.motivo === 'tempo') stats.tempo++;
  [pa, pb].forEach(function (p, lado) {
    var venceu = v === lado, l = luta.lutadores[lado];
    if (v >= 0) {
      p.habilidades.forEach(function (h) { conta(h.id, stats.hab, venceu); (h.modificadores || []).forEach(function (m) { conta(m, statMod, venceu); }); });
      conta(p.estrategia.estilo, stats.estilo, venceu);
    }
    stats.acoes.esquivas += l.est2.esquivasOk; stats.acoes.bloqueios += l.est2.bloqueios; stats.acoes.contra += l.est2.contraAtaques;
    stats.acoes.cobertura += l.est2.tempoCobertura; stats.acoes.interrompido += l.est2.interrompido; stats.acoes.refletidos += l.est2.refletidos;
    stats.acoes.perfeitos += l.est2.bloqueiosPerfeitos;
  });
  return { v: v, luta: luta };
}

var t0 = Date.now();
// 1) rivais todos contra todos, dos dois lados
var tabela = rivais.map(function () { return rivais.map(function () { return 0; }); });
var vitRival = rivais.map(function () { return 0; }), jogRival = rivais.map(function () { return 0; });
for (var i = 0; i < rivais.length; i++) for (var j = 0; j < rivais.length; j++) {
  if (i === j) continue;
  for (var n = 0; n < N; n++) {
    var r = lutar(rivais[i], rivais[j], 1000 + i * 97 + j * 13 + n, arenas[n % arenas.length]);
    jogRival[i]++; jogRival[j]++;
    if (r.v === 0) { vitRival[i]++; tabela[i][j]++; } else if (r.v === 1) { vitRival[j]++; tabela[j][i]++; }
  }
}
// 2) montagens aleatórias
for (var q = 0; q < aleatorios.length; q++) for (var w = 0; w < 6; w++) {
  var adv = aleatorios[(q + 1 + w * 7) % aleatorios.length];
  lutar(aleatorios[q], adv, 50000 + q * 31 + w, arenas[(q + w) % arenas.length]);
}

function pct(s) { return s ? (100 * s.v / s.n).toFixed(0) + '% (' + s.n + ')' : '-'; }
console.log('Lutas:', stats.total, 'em', ((Date.now() - t0) / 1000).toFixed(1) + 's');
var dur = stats.duracao.slice().sort(function (a, b) { return a - b; });
console.log('Duração mediana:', dur[Math.floor(dur.length / 2)].toFixed(1) + 's', '| p10', dur[Math.floor(dur.length * .1)].toFixed(1), '| p90', dur[Math.floor(dur.length * .9)].toFixed(1), '| por tempo:', (100 * stats.tempo / stats.total).toFixed(0) + '%');
console.log('\nRivais (vitórias totais):');
rivais.forEach(function (r, i) { console.log('  ' + r.identidade.nome.padEnd(9), (100 * vitRival[i] / jogRival[i]).toFixed(0) + '%', ' vs', tabela[i].join(' ')); });
console.log('\nHabilidades (taxa de vitória de quem a usa):');
Object.keys(stats.hab).sort().forEach(function (k) { console.log('  ' + k.padEnd(18), pct(stats.hab[k])); });
console.log('\nModificadores (taxa de vitória de quem usa):');
Object.keys(statMod).sort().forEach(function (k) { console.log('  ' + k.padEnd(18), pct(statMod[k])); });
console.log('\nEstilos:');
Object.keys(stats.estilo).forEach(function (k) { console.log('  ' + k.padEnd(12), pct(stats.estilo[k])); });
console.log('\nPor luta (média):', Object.keys(stats.acoes).map(function (k) { return k + ' ' + (stats.acoes[k] / stats.total).toFixed(1); }).join(' | '));
