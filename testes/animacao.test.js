'use strict';
// Sistema universal de animações (sem navegador): nomes de arquivo, substitutos e sincronia com o motor.
var path = require('path'), src = path.join(__dirname, '..', 'src');
var R = require(src + '/regras.js'); require(src + '/arena.js'); require(src + '/ia.js');
var M = require(src + '/motor.js'), I = require(src + '/nexo-importador.js'), A = require(src + '/animacao.js'), RIV = require(src + '/rivais.js').RIVAIS;
var falhas = 0; function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++; }
ok(A.ESTADOS.length === 21, '21 estados universais');
ok(A.estadoDoNome('Walk_03.png') === 'WALK' && A.estadoDoNome('espada.gif') === 'SWORD_ATTACK' && A.estadoDoNome('levantar.gif') === 'GET_UP' && A.estadoDoNome('foto.png') === null, 'nomes de arquivo em português e inglês reconhecidos');
function clipe(e, n, ev) { var q = []; for (var i = 0; i < n; i++) q.push({}); return { estado: e, quadros: q, duracoes: q.map(function () { return 100; }), caixas: q.map(function () { return null; }), eventos: ev || {}, loop: A.META[e].loop, sinc: A.META[e].sinc }; }
var pac = { tamanho: 160, base: 0.94, altura: 120, clipes: { IDLE: clipe('IDLE', 6), WALK: clipe('WALK', 8), SWORD_ATTACK: clipe('SWORD_ATTACK', 8, { impacto: 4 }), FALL: clipe('FALL', 5) } };
var cob = A.cobertura(pac);
ok(cob.proprios.length === 4 && cob.faltando.length === 0, 'estados que faltam são aproximados por substitutos (nenhum fica sem animação)');
ok(A.resolver(pac, 'RETREAT').reverso === true && A.resolver(pac, 'GET_UP').de === 'FALL' && A.resolver(pac, 'GET_UP').reverso, 'RETREAT = caminhada ao contrário; GET_UP = queda ao contrário');
var parc = RIV.map(function (r) { return I.validarParceiro(JSON.parse(JSON.stringify(r)), R.CATALOGO).parceiro; });
var certos = 0, total = 0, passadaOk = true, quedas = 0, getUp = 0;
for (var s = 0; s < 12; s++) {
  var luta = M.criarLuta({ parceiros: [parc[s % 6], parc[(s + 2) % 6]], arena: 'distrito_prisma', semente: 77 + s, contagem: false });
  var anim = [A.criarAnimador(pac), A.criarAnimador(pac)], idx = 0;
  for (var k = 0; k < 60 * 85 && !luta.fim; k++) {
    M.passo(luta);
    var res = luta.lutadores.map(function (l, i) { return anim[i].atualizar(l, 1 / 60); });
    for (; idx < luta.eventos.length; idx++) {
      var e = luta.eventos[idx];
      if (e.tipo === 'corte' && e.n === undefined) { total++; var r = res[e.lado]; if (r && r.atual.estado === 'SWORD_ATTACK' && r.atual.i === 4) certos++; }
      if (e.tipo === 'queda') quedas++;
    }
    luta.lutadores.forEach(function (l, i) {
      var r = res[i];
      if (r && r.atual.estado === 'WALK') { var f = ((l.anim.passo % 1) + 1) % 1; if (r.atual.i !== Math.floor(f * 8) % 8) passadaOk = false; }
      if (r && r.atual.estado === 'GET_UP') getUp++;
    });
  }
}
ok(total > 20 && certos === total, 'quadro de impacto da espada exibido exatamente no passo em que o motor aplica o golpe (' + certos + '/' + total + ')');
ok(passadaOk, 'quadro da caminhada = fase da passada real (sem deslizar)');
ok(quedas > 0 && getUp > 0, 'golpes fortes derrubam e o personagem levanta (' + quedas + ' quedas)');
console.log(falhas ? falhas + ' FALHA(S)' : 'Todos os testes de animação passaram.');
process.exit(falhas ? 1 : 0);
