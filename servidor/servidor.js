#!/usr/bin/env node
/*
 * NEXO INDEPENDENTE — Servidor de referência (Node 18+, sem dependências)
 *
 *   node servidor/servidor.js            -> http://localhost:8080
 *   PORTA=3000 DADOS=./dados.json node servidor/servidor.js
 *
 * Serve o jogo (dist/index.html) e a API:
 *   GET    /api/saude
 *   POST   /api/contas                    cria conta anônima -> { conta, token }
 *   GET    /api/parceiros[?meus=1]        lista (para duelos assíncronos)
 *   GET    /api/parceiros/:id
 *   POST   /api/parceiros                 cria (exige token) -> dono = conta do token
 *   PUT    /api/parceiros/:id             atualiza (só o dono)
 *   DELETE /api/parceiros/:id             remove (só o dono)
 *
 * O parceiro é revalidado aqui com o MESMO importador do jogo: o navegador
 * não consegue gravar habilidade fora do catálogo nem orçamento acima de 13.
 * Autenticação desta versão: conta anônima por token (o token só existe no
 * aparelho que criou a conta; o servidor guarda apenas o hash). Login com
 * e-mail/Google é um passo seguinte, ligado ao mesmo campo "dono".
 */
'use strict';
var http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
var SRC = path.join(__dirname, '..', 'src');
var R = require(path.join(SRC, 'regras.js'));
var I = require(path.join(SRC, 'nexo-importador.js'));

var PORTA = +process.env.PORTA || 8080;
var ARQ = process.env.DADOS || path.join(__dirname, 'dados.json');
var INDEX = path.join(__dirname, '..', 'dist', 'index.html');
var LIMITE_CORPO = 24 * 1024 * 1024, LIMITE_IMG = 1.6 * 1024 * 1024, LIMITE_TIRA = 3 * 1024 * 1024;
var ESTADOS_ANIM = ['IDLE', 'WALK', 'RUN', 'RETREAT', 'DASH', 'DODGE', 'TURN', 'GUARD', 'PARRY', 'SWORD_ATTACK', 'CANNON_CHARGE', 'CANNON_FIRE', 'SPECIAL_START', 'SPECIAL_ACTIVE', 'SPECIAL_RECOVERY', 'HIT', 'KNOCKBACK', 'FALL', 'GET_UP', 'VICTORY', 'DEFEAT'];

var db = { contas: {}, parceiros: {} };
try { db = JSON.parse(fs.readFileSync(ARQ, 'utf8')); } catch (e) { /* começa vazio */ }
var gravando = null;
function gravar() {
  clearTimeout(gravando);
  gravando = setTimeout(function () {
    fs.writeFileSync(ARQ + '.tmp', JSON.stringify(db)); fs.renameSync(ARQ + '.tmp', ARQ);
  }, 200);
}
function hash(t) { return crypto.createHash('sha256').update(t).digest('hex'); }
function id() { return crypto.randomBytes(12).toString('hex'); }

function responder(res, status, obj) {
  var corpo = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(corpo);
}
function lerCorpo(req) {
  return new Promise(function (ok, falha) {
    var partes = [], tam = 0;
    req.on('data', function (c) { tam += c.length; if (tam > LIMITE_CORPO) { falha(new Error('grande')); req.destroy(); } else partes.push(c); });
    req.on('end', function () { try { ok(partes.length ? JSON.parse(Buffer.concat(partes).toString('utf8')) : {}); } catch (e) { falha(new Error('json')); } });
  });
}
function contaDe(req) {
  var m = /^Bearer\s+([a-f0-9]{64})$/i.exec(req.headers.authorization || '');
  if (!m) return null;
  var h = hash(m[1]);
  for (var c in db.contas) if (db.contas[c].tokenHash === h) return c;
  return null;
}
function imagemOk(v) { return v == null || (typeof v === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < LIMITE_IMG); }
function limparImagens(im) {
  im = im || {};
  var r = { retrato: im.retrato || null, folha: im.folha || null, icones: Array.isArray(im.icones) ? im.icones.slice(0, 3) : [] };
  if (!imagemOk(r.retrato) || !imagemOk(r.folha) || !r.icones.every(imagemOk)) return null;
  return r;
}
// Animações: só tiras PNG por estado conhecido, com números limitados (nada executável)
function limparAnimacoes(a) {
  if (a == null) return null;
  if (typeof a !== 'object' || !a.clipes) return undefined;
  var num = function (v, lo, hi) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo; };
  var r = { versao: 1, tamanho: num(a.tamanho, 32, 512), base: num(a.base, 0.5, 1), altura: num(a.altura, 1, 512), origem: String(a.origem || '').slice(0, 40), provisorio: !!a.provisorio, avisos: (Array.isArray(a.avisos) ? a.avisos : []).slice(0, 6).map(function (x) { return String(x).slice(0, 200); }), clipes: {} };
  for (var e in a.clipes) {
    if (ESTADOS_ANIM.indexOf(e) < 0) continue;
    var c = a.clipes[e], n = num(c.n, 1, 120);
    if (typeof c.tira !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(c.tira) || c.tira.length > LIMITE_TIRA) return undefined;
    r.clipes[e] = { n: n, tira: c.tira, loop: !!c.loop,
      duracoes: (Array.isArray(c.duracoes) ? c.duracoes : []).slice(0, n).map(function (d) { return num(d, 16, 2000); }),
      caixas: (Array.isArray(c.caixas) ? c.caixas : []).slice(0, n).map(function (b) { b = b || {}; return { x: num(b.x, 0, 512), y: num(b.y, 0, 512), w: num(b.w, 0, 512), h: num(b.h, 0, 512) }; }),
      eventos: { impacto: c.eventos && c.eventos.impacto !== undefined ? num(c.eventos.impacto, 0, n - 1) : undefined } };
  }
  return r;
}
// Versões anteriores: cada uma é revalidada pelo importador; no máximo 12
function limparVersoes(vs) {
  if (!Array.isArray(vs)) return [];
  return vs.slice(-12).map(function (v) { var r = I.validarParceiro(v && v.parceiro, R.CATALOGO); return r.ok ? { revisao: r.parceiro.revisao, data: Number(v.data) || 0, parceiro: r.parceiro } : null; }).filter(Boolean);
}
// Progresso: guardado como enviado pelo cliente, só com tipos limitados. NÃO é verificado pelo servidor (ver LEIAME).
function limparProgresso(p) {
  if (!p || typeof p !== 'object') return null;
  var n = function (v, hi) { v = Number(v); return isFinite(v) ? Math.max(0, Math.min(hi, Math.round(v))) : 0; };
  return { xp: n(p.xp, 1e7), elo: n(p.elo, 4000) || 1000, lutas: n(p.lutas, 1e6), vitorias: n(p.vitorias, 1e6), treino: Math.max(1, n(p.treino, 3)),
    conquistas: (Array.isArray(p.conquistas) ? p.conquistas : []).filter(function (c) { return typeof c === 'string' && /^[a-z_]{2,30}$/.test(c); }).slice(0, 40),
    cosmetico: { aura: /^#[0-9a-f]{6}$/i.test(p.cosmetico && p.cosmetico.aura) ? p.cosmetico.aura : null, rastro: !!(p.cosmetico && p.cosmetico.rastro), titulo: p.cosmetico && typeof p.cosmetico.titulo === 'string' ? p.cosmetico.titulo.slice(0, 20) : null },
    porRevisao: (function () { var o = {}; Object.keys(p.porRevisao || {}).slice(0, 50).forEach(function (k) { if (/^\d{1,4}$/.test(k)) o[k] = { lutas: n(p.porRevisao[k].lutas, 1e6), vitorias: n(p.porRevisao[k].vitorias, 1e6) }; }); return o; })(),
    vencidosTreino: (function () { var o = {}; Object.keys(p.vencidosTreino || {}).slice(0, 60).forEach(function (k) { if (/^[123]:[^\s]{1,30}$/.test(k)) o[k] = true; }); return o; })() };
}
function extras(corpo, reg) {
  var an = limparAnimacoes(corpo.animacoes);
  if (an === undefined) return 'Animações inválidas (tiras PNG por estado, até 3 MB cada).';
  reg.animacoes = an; reg.versoes = limparVersoes(corpo.versoes); reg.progresso = limparProgresso(corpo.progresso);
  return null;
}
function publico(reg) { return reg; }

var server = http.createServer(function (req, res) {
  var url = new URL(req.url, 'http://x'), p = url.pathname;
  if (p === '/' || p === '/index.html') {
    fs.readFile(INDEX, function (e, b) {
      if (e) { res.writeHead(500); return res.end('Rode "python3 construir.py" antes.'); }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(b);
    });
    return;
  }
  if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
  if (p.indexOf('/api/') !== 0) { res.writeHead(404); return res.end(); }

  var conta = contaDe(req), m;
  if (p === '/api/saude' && req.method === 'GET') return responder(res, 200, { nexo: true, motor: R.VERSAO });

  if (p === '/api/contas' && req.method === 'POST') {
    var token = crypto.randomBytes(32).toString('hex'), c = 'c-' + id();
    db.contas[c] = { tokenHash: hash(token), criadaEm: Date.now() }; gravar();
    return responder(res, 201, { conta: c, token: token });
  }

  if (p === '/api/parceiros' && req.method === 'GET') {
    var meus = url.searchParams.get('meus') === '1';
    if (meus && !conta) return responder(res, 401, { erro: 'Entre na sua conta.' });
    var lista = Object.keys(db.parceiros).map(function (k) { return db.parceiros[k]; })
      .filter(function (r) { return meus ? r.dono === conta : true; })
      .sort(function (a, b) { return b.atualizadoEm - a.atualizadoEm; }).slice(0, 200);
    return responder(res, 200, { parceiros: lista.map(publico) });
  }

  if (p === '/api/parceiros' && req.method === 'POST') {
    if (!conta) return responder(res, 401, { erro: 'Entre na sua conta.' });
    return lerCorpo(req).then(function (corpo) {
      var v = I.validarParceiro(corpo.parceiro, R.CATALOGO);
      if (!v.ok) return responder(res, 422, { erro: 'Parceiro inválido.', problemas: v.problemas });
      var im = limparImagens(corpo.imagens);
      if (!im) return responder(res, 422, { erro: 'Imagens inválidas (PNG em data URL, até 1,6 MB cada).' });
      var agora = Date.now(), reg = { id: id(), dono: conta, criadoEm: agora, atualizadoEm: agora, parceiro: v.parceiro, imagens: im };
      var erroX = extras(corpo, reg); if (erroX) return responder(res, 422, { erro: erroX });
      db.parceiros[reg.id] = reg; gravar();
      responder(res, 201, { registro: reg });
    }, function (e) { responder(res, 400, { erro: e.message === 'grande' ? 'Envio grande demais.' : 'JSON inválido.' }); });
  }

  if ((m = /^\/api\/parceiros\/([a-f0-9]{24})$/.exec(p))) {
    var reg = db.parceiros[m[1]];
    if (!reg) return responder(res, 404, { erro: 'Parceiro não encontrado.' });
    if (req.method === 'GET') return responder(res, 200, { registro: publico(reg) });
    if (!conta) return responder(res, 401, { erro: 'Entre na sua conta.' });
    if (reg.dono !== conta) return responder(res, 403, { erro: 'Só o dono pode alterar este parceiro.' });
    if (req.method === 'DELETE') { delete db.parceiros[reg.id]; gravar(); return responder(res, 200, { ok: true }); }
    if (req.method === 'PUT') {
      return lerCorpo(req).then(function (corpo) {
        var v = I.validarParceiro(corpo.parceiro, R.CATALOGO);
        if (!v.ok) return responder(res, 422, { erro: 'Parceiro inválido.', problemas: v.problemas });
        var im = limparImagens(corpo.imagens);
        if (!im) return responder(res, 422, { erro: 'Imagens inválidas.' });
        v.parceiro.revisao = Math.max(v.parceiro.revisao, (reg.parceiro.revisao || 1));
        var novo = { parceiro: v.parceiro }, erroX = extras(corpo, novo); if (erroX) return responder(res, 422, { erro: erroX });
        reg.parceiro = v.parceiro; reg.imagens = im; reg.animacoes = novo.animacoes; reg.versoes = novo.versoes; reg.progresso = novo.progresso;
        reg.atualizadoEm = Date.now(); gravar();
        responder(res, 200, { registro: reg });
      }, function () { responder(res, 400, { erro: 'JSON inválido.' }); });
    }
  }
  responder(res, 404, { erro: 'Rota desconhecida.' });
});

if (require.main === module) server.listen(PORTA, function () { console.log('NEXO em http://localhost:' + PORTA + '  (dados: ' + ARQ + ')'); });
module.exports = server;
