/*
 * NEXO — Preparação das imagens do parceiro (navegador, usa canvas)
 *
 *   carregarImagem(fileOuBlob)            -> Promise<canvas>   (rejeita arquivos inválidos)
 *   identificarArquivos(lista, parceiro)  -> { retrato, movimentos, icones[3] } (Files)
 *   prepararRetrato(canvas)               -> { canvas(512), fundoRemovido }
 *   prepararFolha(canvas, cat)            -> { ok, quadros[54], tamanhoQuadro, fundoRemovido, vazios, medida }
 *   prepararIcone(canvas)                 -> { canvas(256), fundoRemovido }
 *   iconeElemento(cor, indice)            -> canvas(256) usado quando falta ícone
 *   corDominante(canvas)                  -> '#rrggbb'
 *
 * Toda imagem é redesenhada num canvas novo, o que descarta metadados.
 */
(function (root) {
  'use strict';

  var LIMITE_BYTES = 4 * 1024 * 1024;
  var TIPOS_OK = ['image/png', 'image/webp', 'image/jpeg'];
  var TAMANHO_QUADRO = 128;

  function novoCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function carregarImagem(arq) {
    return new Promise(function (resolve, reject) {
      if (!arq) return reject(new Error('sem_arquivo'));
      if (arq.size > LIMITE_BYTES) return reject(new Error('grande_demais'));
      if (arq.type && TIPOS_OK.indexOf(arq.type) < 0) return reject(new Error('tipo_invalido'));
      var url = URL.createObjectURL(arq);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        if (img.naturalWidth > 8192 || img.naturalHeight > 8192) return reject(new Error('grande_demais'));
        var c = novoCanvas(img.naturalWidth, img.naturalHeight);
        c.getContext('2d').drawImage(img, 0, 0);
        resolve(c);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('tipo_invalido')); };
      img.src = url;
    });
  }

  // ---------- transparência e fundo ----------

  function dados(c) { return c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height); }

  function bordaTransparente(c) {
    var d = dados(c).data, w = c.width, h = c.height, total = 0, transp = 0;
    function px(x, y) { total++; if (d[(y * w + x) * 4 + 3] < 200) transp++; }
    for (var x = 0; x < w; x += 2) { px(x, 0); px(x, h - 1); }
    for (var y = 0; y < h; y += 2) { px(0, y); px(w - 1, y); }
    return transp / total > 0.5;
  }

  // Remove o fundo sólido por preenchimento a partir das bordas.
  function removerFundo(c) {
    var img = dados(c), d = img.data, w = c.width, h = c.height;
    var cont = {}, melhor = null, max = 0;
    function amostra(x, y) {
      var i = (y * w + x) * 4;
      var k = (d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3);
      cont[k] = (cont[k] || 0) + 1;
      if (cont[k] > max) { max = cont[k]; melhor = [d[i], d[i + 1], d[i + 2]]; }
    }
    for (var x = 0; x < w; x += 3) { amostra(x, 0); amostra(x, h - 1); }
    for (var y = 0; y < h; y += 3) { amostra(0, y); amostra(w - 1, y); }
    if (!melhor) return false;
    var tol = 42 * 42 * 3;
    function parecido(i) {
      var dr = d[i] - melhor[0], dg = d[i + 1] - melhor[1], db = d[i + 2] - melhor[2];
      return dr * dr + dg * dg + db * db <= tol;
    }
    var visto = new Uint8Array(w * h), pilha = [];
    function semear(x, y) { var p = y * w + x; if (!visto[p] && parecido(p * 4)) { visto[p] = 1; pilha.push(p); } }
    for (x = 0; x < w; x++) { semear(x, 0); semear(x, h - 1); }
    for (y = 0; y < h; y++) { semear(0, y); semear(w - 1, y); }
    var removidos = 0;
    while (pilha.length) {
      var p = pilha.pop(), px = p % w, py = (p - px) / w;
      d[p * 4 + 3] = 0; removidos++;
      if (px > 0) semear(px - 1, py);
      if (px < w - 1) semear(px + 1, py);
      if (py > 0) semear(px, py - 1);
      if (py < h - 1) semear(px, py + 1);
    }
    c.getContext('2d').putImageData(img, 0, 0);
    return removidos > w * h * 0.05;
  }

  /*
   * Fundo sólido de animações (GIF exportado com fundo colorido ou preto).
   * - Se a borda for uniforme (cor exata de paleta, típico de GIF), usa tolerância pequena: não come o preto/azul do personagem.
   * - O preenchimento a partir da borda é feito sobre a máscara ERODIDA: contornos finos (1-4 px) da mesma cor do fundo
   *   não servem de passagem para o interior do personagem. Depois a área é dilatada de volta, só sobre pixels da cor do fundo.
   */
  function removerFundoAnim(c) {
    var img = dados(c), d = img.data, w = c.width, h = c.height, N = w * h;
    var amostras = [];
    for (var x = 0; x < w; x += 2) { amostras.push(x, (h - 1) * w + x); }
    for (var y = 0; y < h; y += 2) { amostras.push(y * w, y * w + w - 1); }
    var cont = {}, melhor = null, max = 0;
    amostras.forEach(function (p) { var i = p * 4, k = (d[i] >> 2) + ',' + (d[i + 1] >> 2) + ',' + (d[i + 2] >> 2); cont[k] = (cont[k] || 0) + 1; if (cont[k] > max) { max = cont[k]; melhor = [d[i], d[i + 1], d[i + 2]]; } });
    if (!melhor) return false;
    function dist2(i) { var a = d[i] - melhor[0], b = d[i + 1] - melhor[1], e = d[i + 2] - melhor[2]; return a * a + b * b + e * e; }
    var uniforme = amostras.filter(function (p) { return dist2(p * 4) <= 36 * 3; }).length / amostras.length;
    var tol = uniforme > 0.85 ? 12 * 12 * 3 : 42 * 42 * 3, R = uniforme > 0.85 ? 2 : 1;
    var cand = new Uint8Array(N);
    for (var p = 0; p < N; p++) cand[p] = d[p * 4 + 3] < 16 || dist2(p * 4) <= tol ? 1 : 0;
    // erosão (vizinhança 3x3), R vezes; fora da imagem conta como fundo
    var er = cand.slice(), tmp = new Uint8Array(N);
    for (var it = 0; it < R; it++) {
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        var q = y * w + x, v = er[q];
        if (v) for (var dy = -1; dy <= 1 && v; dy++) for (var dx = -1; dx <= 1; dx++) {
          var yy = y + dy, xx = x + dx;
          if (yy >= 0 && yy < h && xx >= 0 && xx < w && !er[yy * w + xx]) { v = 0; break; }
        }
        tmp[q] = v;
      }
      er.set(tmp);
    }
    // preenchimento a partir da borda sobre a máscara erodida
    var fundo = new Uint8Array(N), pilha = [];
    function semear(q) { if (er[q] && !fundo[q]) { fundo[q] = 1; pilha.push(q); } }
    for (x = 0; x < w; x++) { semear(x); semear((h - 1) * w + x); }
    for (y = 0; y < h; y++) { semear(y * w); semear(y * w + w - 1); }
    while (pilha.length) {
      var r = pilha.pop(), rx = r % w;
      if (rx > 0) semear(r - 1); if (rx < w - 1) semear(r + 1);
      if (r >= w) semear(r - w); if (r < N - w) semear(r + w);
    }
    // dilatação de volta (R+1), limitada à cor do fundo
    for (it = 0; it <= R; it++) {
      tmp.set(fundo);
      for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
        q = y * w + x; if (fundo[q] || !cand[q]) continue;
        if ((x > 0 && fundo[q - 1]) || (x < w - 1 && fundo[q + 1]) || (y > 0 && fundo[q - w]) || (y < h - 1 && fundo[q + w])) tmp[q] = 1;
      }
      fundo.set(tmp);
    }
    var removidos = 0;
    for (p = 0; p < N; p++) if (fundo[p]) { d[p * 4 + 3] = 0; removidos++; }
    c.getContext('2d').putImageData(img, 0, 0);
    return removidos > N * 0.05;
  }

  function caixaOpaca(c, limiar) {
    var d = dados(c).data, w = c.width, h = c.height;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > (limiar || 12)) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function encaixar(origem, caixa, lado, margem, alinharBase) {
    var out = novoCanvas(lado, lado), ctx = out.getContext('2d');
    if (!caixa) return out;
    var util = lado * (1 - 2 * margem);
    var esc = Math.min(util / caixa.w, util / caixa.h);
    var w = caixa.w * esc, h = caixa.h * esc;
    var x = (lado - w) / 2;
    var y = alinharBase ? lado - lado * margem - h : (lado - h) / 2;
    ctx.imageSmoothingEnabled = esc < 1; // pixel art nítida ao ampliar
    ctx.drawImage(origem, caixa.x, caixa.y, caixa.w, caixa.h, x, y, w, h);
    return out;
  }

  function prepararRetrato(c) {
    var fundoRemovido = false;
    if (!bordaTransparente(c)) fundoRemovido = removerFundo(c);
    return { canvas: encaixar(c, caixaOpaca(c), 512, 0.06, true), fundoRemovido: fundoRemovido };
  }

  function prepararIcone(c) {
    var fundoRemovido = false;
    if (!bordaTransparente(c)) fundoRemovido = removerFundo(c);
    return { canvas: encaixar(c, caixaOpaca(c), 256, 0.08, false), fundoRemovido: fundoRemovido };
  }

  // ---------- folha de movimentos ----------

  function prepararFolha(c, cat) {
    var cols = cat.folha.colunas, lins = cat.folha.linhas;
    var medida = c.width + 'x' + c.height;
    var restoX = c.width % cols, restoY = c.height % lins;
    var tolX = Math.min(restoX, cols - restoX), tolY = Math.min(restoY, lins - restoY);
    var qw = c.width / cols, qh = c.height / lins;
    if (tolX > 2 || tolY > 2 || qw < 16 || qh < 16 || Math.abs(qw / qh - 1) > 0.35) {
      return { ok: false, medida: medida };
    }
    var fundoRemovido = false;
    if (!bordaTransparente(c)) fundoRemovido = removerFundo(c);

    // recorta cada quadro e mede a base (pés)
    var brutos = [], bases = [], alturas = [];
    for (var l = 0; l < lins; l++) for (var k = 0; k < cols; k++) {
      var q = novoCanvas(qw, qh);
      q.getContext('2d').drawImage(c, Math.round(k * qw), Math.round(l * qh), Math.round(qw), Math.round(qh), 0, 0, q.width, q.height);
      var cx = caixaOpaca(q, 24);
      brutos.push({ canvas: q, caixa: cx });
      if (cx) { bases.push(cx.y + cx.h); alturas.push(cx.h); }
    }
    if (!bases.length) return { ok: false, medida: medida, vazia: true };
    bases.sort(function (a, b) { return a - b; });
    alturas.sort(function (a, b) { return a - b; });
    var baseComum = bases[Math.floor(bases.length / 2)];

    // escala única para a folha inteira: o personagem mantém o tamanho entre quadros
    var alvo = TAMANHO_QUADRO;
    var esc = (alvo * 0.86) / Math.max(qw, qh);
    var quadros = [], vazios = 0;
    for (var i = 0; i < brutos.length; i++) {
      var b = brutos[i], out = novoCanvas(alvo, alvo), ctx = out.getContext('2d');
      if (!b.caixa) {
        vazios++;
        var anterior = i % cols > 0 ? quadros[i - 1] : (quadros[cat.linhaEspera * cols] || null);
        if (anterior) ctx.drawImage(anterior, 0, 0);
        quadros.push(out);
        continue;
      }
      var deslocY = baseComum - (b.caixa.y + b.caixa.h);
      if (Math.abs(deslocY) > qh * 0.08) deslocY = 0; // pulos e quedas ficam como estão
      ctx.imageSmoothingEnabled = esc < 1;
      var w = qw * esc, h = qh * esc;
      ctx.drawImage(b.canvas, (alvo - w) / 2, alvo - alvo * 0.04 - h + deslocY * esc, w, h);
      quadros.push(out);
    }
    return { ok: true, quadros: quadros, tamanhoQuadro: alvo, fundoRemovido: fundoRemovido, vazios: vazios, medida: medida };
  }

  // ---------- identificação dos arquivos ----------

  function identificarArquivos(lista, parceiro, medidas) {
    // medidas: Map File -> {w,h} (opcional, para decidir por formato)
    var r = { retrato: null, movimentos: null, icones: [null, null, null], ignorados: [] };
    var nomesP = parceiro && parceiro.imagens ? parceiro.imagens : {};
    var nomesIc = parceiro && parceiro.habilidades ? parceiro.habilidades.map(function (h) { return (h.icone || '').toLowerCase(); }) : [];
    var sobra = [];
    lista.forEach(function (f) {
      var n = (f.name || '').toLowerCase();
      var base = n.replace(/^.*[\\/]/, '');
      var mIc = base.match(/(?:habilidade|icone|icon|hab)[ _-]?([123])\b/);
      if (base === (nomesP.retrato || '').toLowerCase() || /retrato|portrait|perfil/.test(base)) r.retrato = r.retrato || f;
      else if (base === (nomesP.movimentos || '').toLowerCase() || /moviment|sprite|folha|sheet/.test(base)) r.movimentos = r.movimentos || f;
      else if (nomesIc.indexOf(base) >= 0 && !r.icones[nomesIc.indexOf(base)]) r.icones[nomesIc.indexOf(base)] = f;
      else if (mIc && !r.icones[+mIc[1] - 1]) r.icones[+mIc[1] - 1] = f;
      else sobra.push(f);
    });
    // sem nome reconhecível: decide pelo formato da imagem
    sobra.forEach(function (f) {
      var m = medidas && medidas.get(f);
      var proporcao = m ? m.w / m.h : 1;
      if (!r.movimentos && m && Math.abs(proporcao - 6 / 9) < 0.08 && m.w >= 300) { r.movimentos = f; return; }
      if (!r.retrato) { r.retrato = f; return; }
      var livre = r.icones.indexOf(null);
      if (livre >= 0) r.icones[livre] = f; else r.ignorados.push(f);
    });
    return r;
  }

  // ---------- cores e ícone padrão ----------

  function corDominante(c) {
    var p = novoCanvas(48, 48), ctx = p.getContext('2d');
    ctx.drawImage(c, 0, 0, 48, 48);
    var d = ctx.getImageData(0, 0, 48, 48).data, cont = {}, melhor = null, max = 0;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      var r = d[i], g = d[i + 1], b = d[i + 2];
      var mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      var sat = mx === 0 ? 0 : (mx - mn) / mx;
      if (sat < 0.3 || mx < 70) continue; // ignora cinzas e sombras
      var k = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5);
      cont[k] = (cont[k] || 0) + 1 + sat;
      if (cont[k] > max) { max = cont[k]; melhor = [r, g, b]; }
    }
    if (!melhor) return '#39e6ff';
    return '#' + melhor.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('');
  }

  function iconeElemento(cor, indice) {
    var c = novoCanvas(256, 256), ctx = c.getContext('2d');
    ctx.translate(128, 128);
    ctx.strokeStyle = cor; ctx.fillStyle = cor; ctx.lineWidth = 14; ctx.lineJoin = 'round';
    ctx.shadowColor = cor; ctx.shadowBlur = 24;
    ctx.beginPath();
    var lados = [3, 4, 6][indice % 3];
    for (var i = 0; i <= lados; i++) {
      var a = -Math.PI / 2 + i * 2 * Math.PI / lados;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 82, Math.sin(a) * 82);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.fill();
    return c;
  }

  var api = {
    TAMANHO_QUADRO: TAMANHO_QUADRO,
    carregarImagem: carregarImagem,
    identificarArquivos: identificarArquivos,
    prepararRetrato: prepararRetrato,
    prepararFolha: prepararFolha,
    prepararIcone: prepararIcone,
    removerFundo: removerFundo, removerFundoAnim: removerFundoAnim,
    corDominante: corDominante,
    iconeElemento: iconeElemento
  };
  root.NexoImagens = api;
})(typeof window !== 'undefined' ? window : globalThis);
