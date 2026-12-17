'use strict';
// Teste da API de propriedade: node testes/servidor.test.js
var path = require('path'), os = require('os'), fs = require('fs');
process.env.DADOS = path.join(os.tmpdir(), 'nexo-teste-' + Date.now() + '.json');
var server = require(path.join(__dirname, '..', 'servidor', 'servidor.js'));
var RIV = require(path.join(__dirname, '..', 'src', 'rivais.js')).RIVAIS;
var falhas = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) falhas++; }
server.listen(0, async function () {
  var base = 'http://localhost:' + server.address().port + '/api';
  async function api(met, cam, corpo, token) {
    var h = { 'Content-Type': 'application/json' }; if (token) h.Authorization = 'Bearer ' + token;
    var r = await fetch(base + cam, { method: met, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
    return { s: r.status, j: await r.json() };
  }
  var a = (await api('POST', '/contas')).j, b = (await api('POST', '/contas')).j;
  ok(a.token && b.token && a.conta !== b.conta, 'duas contas criadas');
  var sem = await api('POST', '/parceiros', { parceiro: RIV[0], imagens: {} });
  ok(sem.s === 401, 'criar sem token é recusado (401)');
  var cr = await api('POST', '/parceiros', { parceiro: RIV[0], imagens: {} }, a.token);
  ok(cr.s === 201 && cr.j.registro.dono === a.conta, 'A cria parceiro e vira dono');
  var idp = cr.j.registro.id;
  var trap = JSON.parse(JSON.stringify(RIV[1])); trap.habilidades[0].id = 'poder_infinito';
  ok((await api('POST', '/parceiros', { parceiro: trap, imagens: {} }, a.token)).s === 422, 'habilidade fora do catálogo é recusada no servidor (422)');
  var caro = JSON.parse(JSON.stringify(RIV[1])); caro.habilidades = [{ id: 'rajada_termica', nome: 'x' }, { id: 'descarga_voltaica', nome: 'y' }, { id: 'lamina_plasma', nome: 'z' }];
  ok((await api('POST', '/parceiros', { parceiro: caro, imagens: {} }, a.token)).s === 422, 'orçamento acima de 13 é recusado (422)');
  var num = JSON.parse(JSON.stringify(RIV[2])); num.habilidades[0].dano = 99999; num.habilidades[0].custo = 0;
  var cn = await api('POST', '/parceiros', { parceiro: num, imagens: {} }, a.token);
  ok(cn.s === 201 && cn.j.registro.parceiro.habilidades[0].custo === 4 && cn.j.registro.parceiro.habilidades[0].dano === undefined, 'números enviados pela IA são descartados (custo volta a 4)');
  ok((await api('POST', '/parceiros', { parceiro: RIV[3], imagens: { retrato: 'javascript:alert(1)' } }, a.token)).s === 422, 'imagem que não é PNG é recusada');
  var px = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  var anim = { tamanho: 160, base: 0.94, altura: 125, origem: 'gif', clipes: { IDLE: { n: 2, tira: px, duracoes: [100, 100], caixas: [{ x: 1, y: 2, w: 3, h: 4 }], loop: true }, HACK: { n: 1, tira: px } } };
  var prog = { xp: 500, elo: 1100, lutas: 3, vitorias: 2, conquistas: ['intocavel', '<script>'], cosmetico: { aura: '#39e6ff', titulo: 'Punidor' }, porRevisao: { '1': { lutas: 3, vitorias: 2 } } };
  var ca = await api('POST', '/parceiros', { parceiro: RIV[4], imagens: {}, animacoes: anim, versoes: [{ data: 1, parceiro: RIV[4] }, { parceiro: { lixo: 1 } }], progresso: prog }, a.token);
  ok(ca.s === 201 && ca.j.registro.animacoes.clipes.IDLE && !ca.j.registro.animacoes.clipes.HACK, 'animações por estado são aceitas e estados desconhecidos descartados');
  ok(ca.j.registro.versoes.length === 1 && ca.j.registro.progresso.conquistas.length === 1 && ca.j.registro.progresso.elo === 1100, 'versões revalidadas e progresso com tipos limitados');
  var animRuim = { clipes: { IDLE: { n: 1, tira: 'javascript:alert(1)' } } };
  ok((await api('POST', '/parceiros', { parceiro: RIV[4], imagens: {}, animacoes: animRuim }, a.token)).s === 422, 'animação que não é PNG é recusada');
  var outro = await api('PUT', '/parceiros/' + idp, { parceiro: RIV[3], imagens: {} }, b.token);
  ok(outro.s === 403, 'B não consegue editar o parceiro de A (403)');
  ok((await api('DELETE', '/parceiros/' + idp, null, b.token)).s === 403, 'B não consegue apagar o parceiro de A (403)');
  var p2 = JSON.parse(JSON.stringify(RIV[0])); p2.revisao = 2; p2.identidade.personalidade = 'nova';
  var up = await api('PUT', '/parceiros/' + idp, { parceiro: p2, imagens: {} }, a.token);
  ok(up.s === 200 && up.j.registro.parceiro.identidade.personalidade === 'nova', 'A atualiza o próprio parceiro');
  var lista = await api('GET', '/parceiros', null, b.token);
  ok(lista.s === 200 && lista.j.parceiros.length === 3, 'B vê os parceiros registrados para duelo assíncrono');
  var meus = await api('GET', '/parceiros?meus=1', null, b.token);
  ok(meus.j.parceiros.length === 0, 'B não tem parceiros próprios');
  server.close(); fs.unlink(process.env.DADOS, function () {});
  console.log(falhas ? falhas + ' FALHA(S)' : 'Todos os testes do servidor passaram.');
  process.exit(falhas ? 1 : 0);
});
