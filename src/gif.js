/*
 * NEXO — Decodificador de GIF animado (GIF87a/89a), sem dependências.
 *
 *   decodificarGIF(Uint8Array) -> { largura, altura, quadros: [{ rgba: Uint8ClampedArray, atraso: ms }] }
 *
 * Cada quadro já vem composto na tela inteira (respeitando transparência e
 * descarte), pronto para virar canvas. Saída equivalente à do gifuct-js (MIT),
 * que pode substituí-lo se o projeto passar a ter etapa de build.
 */
(function (root) {
  'use strict';

  function lerLZW(minCod, dados, total) {
    var saida = new Uint8Array(total), pos = 0;
    var limpa = 1 << minCod, fim = limpa + 1;
    var tam = minCod + 1, mascara = (1 << tam) - 1, prox = fim + 1;
    var prefixo = new Int32Array(4096), sufixo = new Uint8Array(4096), pilha = new Uint8Array(4097);
    for (var i = 0; i < limpa; i++) { prefixo[i] = -1; sufixo[i] = i; }
    var bits = 0, acum = 0, anterior = -1, primeiro = 0, k = 0;
    while (k < dados.length) {
      acum |= dados[k++] << bits; bits += 8;
      while (bits >= tam) {
        var cod = acum & mascara; acum >>>= tam; bits -= tam;
        if (cod === limpa) { tam = minCod + 1; mascara = (1 << tam) - 1; prox = fim + 1; anterior = -1; continue; }
        if (cod === fim) return saida;
        if (anterior === -1) { saida[pos++] = sufixo[cod]; anterior = cod; primeiro = cod; continue; }
        var entrada = cod, topo = 0;
        if (cod >= prox) { pilha[topo++] = primeiro; cod = anterior; }
        while (cod >= limpa) { pilha[topo++] = sufixo[cod]; cod = prefixo[cod]; }
        primeiro = sufixo[cod]; pilha[topo++] = primeiro;
        while (topo > 0 && pos < total) saida[pos++] = pilha[--topo];
        if (prox < 4096) {
          prefixo[prox] = anterior; sufixo[prox] = primeiro; prox++;
          if (prox > mascara && tam < 12) { tam++; mascara = (1 << tam) - 1; }
        }
        anterior = entrada;
      }
    }
    return saida;
  }

  function decodificarGIF(b) {
    if (!(b instanceof Uint8Array)) b = new Uint8Array(b);
    var p = 0;
    function u8() { return b[p++]; }
    function u16() { var v = b[p] | (b[p + 1] << 8); p += 2; return v; }
    var assinatura = String.fromCharCode(b[0], b[1], b[2], b[3], b[4], b[5]);
    if (assinatura !== 'GIF87a' && assinatura !== 'GIF89a') throw new Error('nao_e_gif');
    p = 6;
    var W = u16(), H = u16(), f = u8(); u8(); u8();
    if (W * H > 4096 * 4096) throw new Error('grande_demais');
    var paletaGlobal = null;
    if (f & 0x80) { var n = 2 << (f & 7); paletaGlobal = b.subarray(p, p + n * 3); p += n * 3; }
    var tela = new Uint8ClampedArray(W * H * 4), quadros = [];
    var gce = { descarte: 0, atraso: 100, transp: -1 };
    while (p < b.length) {
      var bloco = u8();
      if (bloco === 0x3B) break;
      if (bloco === 0x21) {
        var rotulo = u8();
        if (rotulo === 0xF9) {
          u8(); var flags = u8(); var atraso = u16(); var ti = u8(); u8();
          gce = { descarte: (flags >> 2) & 7, atraso: (atraso || 10) * 10, transp: flags & 1 ? ti : -1 };
        } else { var s; while ((s = u8()) !== 0) p += s; }
        continue;
      }
      if (bloco !== 0x2C) throw new Error('gif_corrompido');
      var x = u16(), y = u16(), w = u16(), h = u16(), fl = u8();
      var paleta = paletaGlobal;
      if (fl & 0x80) { var nl = 2 << (fl & 7); paleta = b.subarray(p, p + nl * 3); p += nl * 3; }
      var entrelacado = !!(fl & 0x40);
      var minCod = u8(), partes = [], tamTotal = 0, sb;
      while ((sb = u8()) !== 0) { partes.push(b.subarray(p, p + sb)); tamTotal += sb; p += sb; }
      var dados = new Uint8Array(tamTotal), o = 0;
      partes.forEach(function (pp) { dados.set(pp, o); o += pp.length; });
      var idx = lerLZW(minCod, dados, w * h);
      var antes = gce.descarte === 3 ? tela.slice() : null;
      // ordem das linhas quando entrelaçado
      var linhas = [];
      if (entrelacado) { [[0, 8], [4, 8], [2, 4], [1, 2]].forEach(function (pq) { for (var r = pq[0]; r < h; r += pq[1]) linhas.push(r); }); }
      for (var ry = 0; ry < h; ry++) {
        var linha = entrelacado ? linhas[ry] : ry, ty = y + linha;
        if (ty >= H) continue;
        for (var rx = 0; rx < w; rx++) {
          var tx = x + rx; if (tx >= W) continue;
          var ci = idx[ry * w + rx];
          if (ci === gce.transp || !paleta) continue;
          var d = (ty * W + tx) * 4;
          tela[d] = paleta[ci * 3]; tela[d + 1] = paleta[ci * 3 + 1]; tela[d + 2] = paleta[ci * 3 + 2]; tela[d + 3] = 255;
        }
      }
      quadros.push({ rgba: tela.slice(), atraso: Math.max(20, gce.atraso) });
      if (gce.descarte === 2) {
        for (var yy = y; yy < Math.min(H, y + h); yy++) for (var xx = x; xx < Math.min(W, x + w); xx++) { var dd = (yy * W + xx) * 4; tela[dd + 3] = 0; }
      } else if (gce.descarte === 3 && antes) tela = antes;
      gce = { descarte: 0, atraso: 100, transp: -1 };
      if (quadros.length > 120) break; // limite de segurança
    }
    return { largura: W, altura: H, quadros: quadros };
  }

  var api = { decodificarGIF: decodificarGIF };
  root.NexoGIF = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
