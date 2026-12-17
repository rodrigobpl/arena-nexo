/*
 * NEXO INDEPENDENTE — Armazenamento de parceiros e lutas
 *
 * Dois modos com a mesma interface (tudo devolve Promise):
 *   - 'servidor': usa servidor/servidor.js (conta por token, dono verificado no servidor)
 *   - 'local'   : IndexedDB deste navegador (MODO DE TESTE: sem verificação real de dono)
 *
 * registro = { id, dono, criadoEm, atualizadoEm, parceiro, imagens:{retrato, folha, icones[]}, proprio? }
 */
(function (root) {
  'use strict';

  function uid() {
    var a = new Uint8Array(12); (root.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; });
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
    return null;
  }

  // ---------- local (IndexedDB, com memória como reserva) ----------
  function criarLocal() {
    var dispositivo = ls('nexo_dispositivo') || (function () { var d = 'local-' + uid(); ls('nexo_dispositivo', d); return d; })();
    var memoria = { registros: {}, lutas: {} }, dbp = null;
    function db() {
      if (dbp) return dbp;
      dbp = new Promise(function (res) {
        try {
          var req = indexedDB.open('nexo-independente', 1);
          req.onupgradeneeded = function () { req.result.createObjectStore('registros', { keyPath: 'id' }); req.result.createObjectStore('lutas', { keyPath: 'id' }); };
          req.onsuccess = function () { res(req.result); };
          req.onerror = function () { res(null); };
        } catch (e) { res(null); }
      });
      return dbp;
    }
    function op(loja, modo, fn) {
      return db().then(function (d) {
        if (!d) return fn(null, memoria[loja]);
        return new Promise(function (res, rej) {
          var tx = d.transaction(loja, modo), st = tx.objectStore(loja), r = fn(st);
          tx.oncomplete = function () { res(r && r.result !== undefined ? r.result : r); };
          tx.onerror = function () { rej(tx.error); };
        });
      });
    }
    function todos(loja) {
      return op(loja, 'readonly', function (st, mem) { return st ? st.getAll() : Object.keys(mem).map(function (k) { return mem[k]; }); });
    }
    function por(loja, obj) {
      return op(loja, 'readwrite', function (st, mem) { if (st) st.put(obj); else mem[obj.id] = obj; return obj; }).then(function () { return obj; });
    }
    return {
      modo: 'local', dispositivo: dispositivo,
      aviso: 'Modo de teste local: os parceiros ficam só neste navegador e a propriedade não é verificada por um servidor.',
      meus: function () { return todos('registros').then(function (l) { return l.filter(function (r) { return r.dono === dispositivo; }).sort(function (a, b) { return b.atualizadoEm - a.atualizadoEm; }); }); },
      registrados: function () { return todos('registros').then(function (l) { return l.filter(function (r) { return r.dono !== dispositivo; }); }); },
      salvar: function (reg) {
        if (reg.id && reg.dono && reg.dono !== dispositivo) return Promise.reject(new Error('Só o dono pode editar este parceiro.'));
        var agora = Date.now();
        reg.id = reg.id || uid(); reg.dono = dispositivo; reg.criadoEm = reg.criadoEm || agora; reg.atualizadoEm = agora;
        return por('registros', reg);
      },
      adicionarAdversario: function (reg) {
        reg.id = uid(); reg.dono = 'importado-' + uid(); reg.criadoEm = reg.atualizadoEm = Date.now();
        return por('registros', reg);
      },
      remover: function (id) { return op('registros', 'readwrite', function (st, mem) { if (st) st.delete(id); else delete mem[id]; }); },
      salvarLuta: function (l) { l.id = l.id || uid(); return por('lutas', l); },
      historico: function () { return todos('lutas').then(function (l) { return l.sort(function (a, b) { return b.data - a.data; }).slice(0, 30); }); }
    };
  }

  // ---------- servidor ----------
  function criarServidor(base) {
    var token = ls('nexo_token'), conta = ls('nexo_conta');
    function req(metodo, caminho, corpo) {
      var h = { 'Content-Type': 'application/json' };
      if (token) h.Authorization = 'Bearer ' + token;
      return fetch(base + caminho, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.erro || ('Erro ' + r.status)); return j; });
      });
    }
    function garantirConta() {
      if (token) return Promise.resolve();
      return req('POST', '/contas', {}).then(function (j) { token = j.token; conta = j.conta; ls('nexo_token', token); ls('nexo_conta', conta); });
    }
    var lutasLocais = criarLocal();
    return {
      modo: 'servidor', aviso: 'Conectado ao servidor NEXO: seu parceiro fica salvo na sua conta.',
      get dispositivo() { return conta; },
      meus: function () { return garantirConta().then(function () { return req('GET', '/parceiros?meus=1'); }).then(function (j) { return j.parceiros; }); },
      registrados: function () { return garantirConta().then(function () { return req('GET', '/parceiros'); }).then(function (j) { return j.parceiros.filter(function (r) { return r.dono !== conta; }); }); },
      salvar: function (reg) {
        return garantirConta().then(function () {
          var corpo = { parceiro: reg.parceiro, imagens: reg.imagens, animacoes: reg.animacoes || null, versoes: reg.versoes || [], progresso: reg.progresso || null };
          return reg.id ? req('PUT', '/parceiros/' + encodeURIComponent(reg.id), corpo) : req('POST', '/parceiros', corpo);
        }).then(function (j) { return j.registro; });
      },
      adicionarAdversario: function (reg) { return lutasLocais.adicionarAdversario(reg); },
      remover: function (id) { return req('DELETE', '/parceiros/' + encodeURIComponent(id)); },
      salvarLuta: lutasLocais.salvarLuta, historico: lutasLocais.historico
    };
  }

  // Detecta servidor na mesma origem; sem ele, modo local
  function iniciar() {
    var base = root.NEXO_API || '/api';
    if (location.protocol === 'file:') return Promise.resolve(criarLocal());
    return Promise.race([
      fetch(base + '/saude').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
      new Promise(function (res) { setTimeout(function () { res(null); }, 1500); })
    ]).then(function (j) { return j && j.nexo ? criarServidor(base) : criarLocal(); });
  }

  root.NexoArmazenamento = { iniciar: iniciar, uid: uid };
})(typeof window !== 'undefined' ? window : globalThis);
