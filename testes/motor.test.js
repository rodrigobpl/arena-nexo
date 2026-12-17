'use strict';
// Testes do motor e das regras: node testes/motor.test.js
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); var A = require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js'), G = require(src + '/nexo-guia.js');
var RIV = require(src + '/rivais.js').RIVAIS, Rel = require(src + '/relatorio.js');
var falhas = 0; function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++; }
var v = function (p) { return I.validarParceiro(JSON.parse(JSON.stringify(p)), R.CATALOGO); };

ok(RIV.every(function (r) { return v(r).ok; }), 'os 6 rivais passam no mesmo importador dos jogadores');
ok(R.HABILIDADES.length === 8 && R.CATALOGO.orcamento === 13, '8 habilidades autorizadas, orçamento 13');
ok(R.HABILIDADES.every(function (h) { return h.fraqueza && h.energia > 0 && h.recarga > 0 && h.preparo > 0; }), 'toda habilidade tem custo de energia, preparo, recarga e ponto fraco');
var guia = G.gerarGuia(R.CATALOGO);
ok(guia.indexOf('{{') < 0 && guia.indexOf('lamina_plasma') > 0, 'guia gerado com o catálogo desta versão, sem marcadores sobrando');
var trap = JSON.parse(JSON.stringify(RIV[0])); trap.habilidades = [{ id: 'rajada_termica' }, { id: 'descarga_voltaica' }, { id: 'lamina_plasma' }];
ok(!v(trap).ok, 'combinação de 14 pontos é recusada');
trap.habilidades = [{ id: 'invencivel' }, { id: 'teleporte_curto' }, { id: 'onda_mare' }];
ok(!v(trap).ok, 'habilidade inventada é recusada');
var p = JSON.parse(JSON.stringify(RIV[0])); p.habilidades[0].dano = 9999; p.estrategia.reacoes.push({ quando: 'sempre', fazer: 'vencer' });
var vp = v(p); ok(vp.ok && vp.parceiro.habilidades[0].dano === undefined && vp.parceiro.estrategia.reacoes.length === 2, 'dano escrito pela IA e reação inexistente são descartados');

var parc = RIV.map(function (r) { return v(r).parceiro; });
var op = { parceiros: [parc[0], parc[3]], arena: 'distrito_prisma', semente: 4242, roteiro: [{ t: 200, lado: 0, slot: 0 }, { t: 900, lado: 0, slot: 2 }] };
var a = M.simular(JSON.parse(JSON.stringify(op))), b = M.simular(JSON.parse(JSON.stringify(op)));
ok(a.fim && b.fim && a.fim.t === b.fim.t && a.lutadores[1].vida === b.lutadores[1].vida && a.eventos.length === b.eventos.length, 'replay: mesma semente + mesmos pedidos = mesma luta');
var sanidade = true, terminam = true, dentro = true;
for (var s = 1; s <= 30; s++) {
  var l = M.simular({ parceiros: [parc[s % 6], parc[(s + 1 + s % 4) % 6]], arena: Object.keys(A.MAPAS)[s % 3], semente: s * 7919 });
  if (!l.fim) terminam = false;
  l.lutadores.forEach(function (f) {
    if (!isFinite(f.x) || !isFinite(f.y) || f.vida < 0 || f.energia < 0 || f.energia > 100.01) sanidade = false;
    if (A.ehSolido(l.arena, Math.floor(f.x), Math.floor(f.y)) && !l.arena.temp[Math.floor(f.y) * l.arena.w + Math.floor(f.x)]) dentro = false;
  });
}
ok(terminam, '30 lutas variadas terminam (nocaute ou tempo)');
ok(sanidade, 'posições, vida e energia sempre válidas');
ok(dentro, 'ninguém termina dentro de obstáculo');
var luta = M.simular({ parceiros: [parc[1], parc[2]], arena: 'ponte_neon', semente: 11 });
var tipos = {}; luta.eventos.forEach(function (e) { tipos[e.tipo] = 1; });
ok(tipos.disparo && tipos.corte && tipos.golpe && tipos.habilidade, 'luta tem disparos, cortes, golpes e habilidades');
var rel = Rel.gerarRelatorio(luta, 0);
ok(/RELATÓRIO DA BATALHA NEXO/.test(rel.texto) && rel.momentos.length > 0 && rel.melhorias.length > 0, 'relatório com momentos decisivos e melhorias');
var e = luta.lutadores[0].est2; ok(e.danoCausado <= 1000 && luta.lutadores[1].est2.danoCausado <= 1000, 'dano contabilizado não passa da vida');
console.log(falhas ? falhas + ' FALHA(S)' : 'Todos os testes do motor passaram.');
process.exit(falhas ? 1 : 0);
