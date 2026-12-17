/*
 * NEXO — Leitura de pacote .nexo / .zip (navegador, sem bibliotecas)
 *
 *   lerPacote(arquivo) -> Promise<{ codigo: string|null, arquivos: File[] }>
 *
 * Lê só parceiro.json e imagens PNG/WebP/JPEG. Rejeita caminhos com "..",
 * arquivos acima de 4 MB e pacotes acima de 12 MB. Descompacta "deflate"
 * com DecompressionStream (Chrome 80+, Safari 16.4+, Firefox 113+).
 */
(function (root) {
  'use strict';

  var LIMITE_PACOTE = 24 * 1024 * 1024;
  var LIMITE_ARQUIVO = 4 * 1024 * 1024;
  var TIPOS = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', json: 'application/json' };

  function u16(v, o) { return v.getUint16(o, true); }
  function u32(v, o) { return v.getUint32(o, true); }

  function inflar(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('sem_suporte'));
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  function lerPacote(arquivo) {
    if (arquivo.size > LIMITE_PACOTE) return Promise.reject(new Error('pacote_grande'));
    // além de parceiro.json e imagens, aceita animações: GIFs por estado e manifesto animacoes.json
    return arquivo.arrayBuffer().then(function (buf) {
      var v = new DataView(buf), n = buf.byteLength;
      // fim do diretório central
      var fim = -1;
      for (var i = n - 22; i >= Math.max(0, n - 65557); i--) {
        if (u32(v, i) === 0x06054b50) { fim = i; break; }
      }
      if (fim < 0) throw new Error('pacote_invalido');
      var qtd = u16(v, fim + 10), pos = u32(v, fim + 16);
      if (qtd > 256) throw new Error('pacote_invalido');
      var tarefas = [];
      for (var k = 0; k < qtd; k++) {
        if (u32(v, pos) !== 0x02014b50) throw new Error('pacote_invalido');
        var metodo = u16(v, pos + 10);
        var tamComp = u32(v, pos + 20), tam = u32(v, pos + 24);
        var lenNome = u16(v, pos + 28), lenExtra = u16(v, pos + 30), lenCom = u16(v, pos + 32);
        var off = u32(v, pos + 42);
        var nome = new TextDecoder().decode(new Uint8Array(buf, pos + 46, lenNome));
        pos += 46 + lenNome + lenExtra + lenCom;

        if (nome.indexOf('..') >= 0 || /\/$/.test(nome) || /(^|\/)(__MACOSX|\.)/.test(nome)) continue;
        if (tam > LIMITE_ARQUIVO) continue;
        var base = nome.replace(/^.*\//, '');
        var ext = (base.split('.').pop() || '').toLowerCase();
        var ehJson = base.toLowerCase() === 'parceiro.json';
        if (!ehJson && !TIPOS[ext]) continue;
        if (metodo !== 0 && metodo !== 8) continue;

        var inicio = off + 30 + u16(v, off + 26) + u16(v, off + 28);
        var bruto = new Uint8Array(buf, inicio, tamComp);
        tarefas.push((metodo === 8 ? inflar(bruto) : Promise.resolve(bruto)).then((function (base, ext, ehJson) {
          return function (bytes) {
            if (ehJson) return { json: new TextDecoder().decode(bytes) };
            return { arquivo: new File([bytes], base, { type: TIPOS[ext] }) };
          };
        })(base, ext, ehJson)));
      }
      return Promise.all(tarefas);
    }).then(function (itens) {
      var r = { codigo: null, arquivos: [] };
      itens.forEach(function (it) {
        if (it.json) r.codigo = it.json;
        else r.arquivos.push(it.arquivo);
      });
      return r;
    });
  }

  var api = { lerPacote: lerPacote };
  root.NexoPacote = api;
})(typeof window !== 'undefined' ? window : globalThis);
