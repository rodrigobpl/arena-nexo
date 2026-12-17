/*
 * NEXO INDEPENDENTE — Renderizador isométrico 2.5D (Canvas 2D)
 *
 *   criarRender(canvas, luta, { visuais:[v0,v1] }) -> { desenhar(), redimensionar(), destruir() }
 *   visual = { cores:[c1,c2,c3], corpo, capacete, quadros?: canvas[54] }
 *
 * Desenha piso de circuitos, obstáculos, barreiras, guerreiros articulados
 * (ou a folha 6x9 importada), avisos de ataque, projéteis e efeitos.
 * Não altera a luta: só lê o estado e consome luta.eventos.
 */
(function (root) {
  'use strict';

  var R = root.NexoRegras, B = R.BASE;

  function rgb(h) { var n = parseInt((h || '#39e6ff').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function clareia(h, f) { var c = rgb(h); return 'rgb(' + c.map(function (v) { return Math.round(v + (255 - v) * f); }).join(',') + ')'; }
  function escurece(h, f) { var c = rgb(h); return 'rgb(' + c.map(function (v) { return Math.round(v * (1 - f)); }).join(',') + ')'; }
  function semente(n) { return function () { n = (n * 16807) % 2147483647; return n / 2147483647; }; }

  function criarRender(canvas, luta, op) {
    var ctx = canvas.getContext('2d');
    // Qualidade adaptativa (perf-profile v4.3): 2 = alta, 1 = média (resolução 1,5x, sem sombras), 0 = leve (resolução 1x, menos partículas)
    var qualidade = 2, LIM_DPR = [1, 1.5, 2], LIM_PART = [140, 240, 420];
    var sombraNativa = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
    if (sombraNativa && sombraNativa.set) Object.defineProperty(ctx, 'shadowBlur', {
      get: function () { return sombraNativa.get.call(this); },
      set: function (v) { sombraNativa.set.call(this, qualidade >= 2 ? v : 0); }, configurable: true });
    var ar = luta.arena;
    var W = 0, H = 0, dpr = 1, TW = 40, TH = 20, OX = 0, OY = 0, ALT = 0;
    var piso = null, fundo = null;
    var particulas = [], textos = [], cortes = [], aneis = [], raios = [], fantasmas = [], escudosFlash = [];
    var tremor = 0, idxEvento = 0, ultimo = performance.now(), relogio = 0;
    var visuais = op.visuais;
    var corArena = ar.cor, corArena2 = ar.cor2;

    // ---------- geometria ----------
    function iso(x, y) { return [OX + (x - y) * TW / 2, OY + (x + y) * TH / 2]; }

    function redimensionar() {
      var r = canvas.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, LIM_DPR[qualidade]);
      W = r.width; H = r.height;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      var topo = Math.min(64, H * 0.14), base = Math.min(84, H * 0.2); TOPO = topo; BASE = base;
      var n = (ar.w + ar.h) / 2;
      TW = Math.min(W * 0.96 / n, (H - topo - base * 0.55) / (n / 2 + 1.1));
      TH = TW / 2; ALT = TW * 0.62;
      OX = W / 2 - (ar.w - ar.h) / 2 * TW / 2;
      OY = topo + ALT * 0.9 + (H - topo - base * 0.55 - (n * TH + ALT)) / 2;
      prepararFundo(); prepararPiso();
    }

    function prepararFundo() {
      fundo = document.createElement('canvas');
      fundo.width = canvas.width; fundo.height = canvas.height;
      var g = fundo.getContext('2d'); g.scale(dpr, dpr);
      var gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#070b1c'); gr.addColorStop(0.6, '#0a1030'); gr.addColorStop(1, '#04060f');
      g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // horizonte de prédios
      var rnd = semente(77), x = -10;
      while (x < W) {
        var bw = 18 + rnd() * 46, bh = H * (0.12 + rnd() * 0.3);
        g.fillStyle = 'rgba(14,22,52,' + (0.6 + rnd() * 0.3) + ')';
        g.fillRect(x, H * 0.48 - bh, bw, bh + H);
        for (var wy = H * 0.48 - bh + 6; wy < H * 0.48; wy += 7) for (var wx = x + 4; wx < x + bw - 4; wx += 6) {
          if (rnd() < 0.18) { g.fillStyle = rnd() < 0.5 ? rgba(corArena, 0.35) : rgba(corArena2, 0.3); g.fillRect(wx, wy, 2, 3); }
        }
        x += bw + 2;
      }
      var neb = g.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, W * 0.6);
      neb.addColorStop(0, rgba(corArena, 0.10)); neb.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = neb; g.fillRect(0, 0, W, H);
    }

    // O piso é pré-desenhado só na área da arena, em resolução alta para aguentar o zoom da câmera
    var PB = null, ZMAX = 1.8, cam = null, TOPO = 0, BASE = 0;
    function prepararPiso() {
      var a0 = iso(0, 0), a1 = iso(ar.w, 0), a2 = iso(ar.w, ar.h), a3 = iso(0, ar.h);
      PB = { x: a3[0] - 4, y: a0[1] - 4, w: a1[0] - a3[0] + 8, h: a2[1] - a0[1] + TH + 8 };
      var S = dpr * ZMAX;
      piso = document.createElement('canvas');
      piso.width = Math.ceil(PB.w * S); piso.height = Math.ceil(PB.h * S);
      var g = piso.getContext('2d'); g.setTransform(S, 0, 0, S, -PB.x * S, -PB.y * S);
      var rnd = semente(ar.w * 31 + ar.h * 7 + ar.id.length);
      // borda / plataforma
      var c0 = iso(0, 0), c1 = iso(ar.w, 0), c2 = iso(ar.w, ar.h), c3 = iso(0, ar.h);
      var esp = TH * 0.9;
      g.fillStyle = '#060914';
      g.beginPath(); g.moveTo(c3[0], c3[1]); g.lineTo(c2[0], c2[1]); g.lineTo(c1[0], c1[1]);
      g.lineTo(c1[0], c1[1] + esp); g.lineTo(c2[0], c2[1] + esp); g.lineTo(c3[0], c3[1] + esp); g.closePath(); g.fill();
      g.strokeStyle = rgba(corArena, 0.7); g.lineWidth = 2;
      g.beginPath(); g.moveTo(c3[0], c3[1] + esp); g.lineTo(c2[0], c2[1] + esp); g.lineTo(c1[0], c1[1] + esp); g.stroke();
      for (var y = 0; y < ar.h; y++) for (var x = 0; x < ar.w; x++) {
        var p = [iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)];
        var claro = (x + y) % 2 === 0;
        g.fillStyle = claro ? '#0d1530' : '#0b1229';
        g.beginPath(); g.moveTo(p[0][0], p[0][1]); for (var k = 1; k < 4; k++) g.lineTo(p[k][0], p[k][1]); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(80,120,200,0.10)'; g.lineWidth = 1; g.stroke();
      }
      // trilhas de circuito
      g.lineWidth = Math.max(1.5, TW * 0.04); g.lineCap = 'round'; g.lineJoin = 'round';
      for (var t = 0; t < 14; t++) {
        var px = Math.floor(rnd() * ar.w), py = Math.floor(rnd() * ar.h), cor = rnd() < 0.6 ? corArena : corArena2;
        g.strokeStyle = rgba(cor, 0.55); g.shadowColor = cor; g.shadowBlur = 8;
        g.beginPath(); var s = iso(px, py); g.moveTo(s[0], s[1]);
        for (var k2 = 0; k2 < 5; k2++) {
          if (rnd() < 0.5) px = Math.max(0, Math.min(ar.w, px + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 3))));
          else py = Math.max(0, Math.min(ar.h, py + (rnd() < 0.5 ? -1 : 1) * (1 + Math.floor(rnd() * 3))));
          var q = iso(px, py); g.lineTo(q[0], q[1]);
        }
        g.stroke();
        var f = iso(px, py); g.fillStyle = cor; g.beginPath(); g.arc(f[0], f[1], g.lineWidth * 1.4, 0, 7); g.fill();
      }
      g.shadowBlur = 0;
      // fossos de dados: buraco no piso com fluxo de bits ao fundo (bloqueiam o passo, não os tiros)
      for (var fy = 0; fy < ar.h; fy++) for (var fx = 0; fx < ar.w; fx++) {
        if (ar.solido[fy * ar.w + fx] !== 2) continue;
        var fp = [iso(fx, fy), iso(fx + 1, fy), iso(fx + 1, fy + 1), iso(fx, fy + 1)], fd = TH * 0.55;
        g.fillStyle = '#02040b';
        g.beginPath(); g.moveTo(fp[0][0], fp[0][1]); for (var fk = 1; fk < 4; fk++) g.lineTo(fp[fk][0], fp[fk][1]); g.closePath(); g.fill();
        // paredes internas do fosso
        g.fillStyle = rgba(corArena2, 0.18);
        g.beginPath(); g.moveTo(fp[0][0], fp[0][1]); g.lineTo(fp[1][0], fp[1][1]); g.lineTo(fp[1][0], fp[1][1] + fd * 0.5); g.lineTo(fp[0][0], fp[0][1] + fd); g.closePath(); g.fill();
        g.fillStyle = rgba(corArena, 0.12);
        g.beginPath(); g.moveTo(fp[0][0], fp[0][1]); g.lineTo(fp[3][0], fp[3][1]); g.lineTo(fp[3][0], fp[3][1] + fd * 0.5); g.lineTo(fp[0][0], fp[0][1] + fd); g.closePath(); g.fill();
        for (var b = 0; b < 4; b++) { var bp = iso(fx + 0.2 + rnd() * 0.6, fy + 0.2 + rnd() * 0.6); g.fillStyle = rgba(rnd() < 0.5 ? corArena : corArena2, 0.55); g.fillRect(bp[0] - 1, bp[1] + fd * 0.3, 2, 4); }
        g.strokeStyle = rgba(corArena2, 0.7); g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(fp[0][0], fp[0][1]); for (var fk2 = 1; fk2 < 4; fk2++) g.lineTo(fp[fk2][0], fp[fk2][1]); g.closePath(); g.stroke();
      }
      g.strokeStyle = rgba(corArena, 0.9); g.lineWidth = 2; g.shadowColor = corArena; g.shadowBlur = 12;
      g.beginPath(); g.moveTo(c0[0], c0[1]); g.lineTo(c1[0], c1[1]); g.lineTo(c2[0], c2[1]); g.lineTo(c3[0], c3[1]); g.closePath(); g.stroke();
      g.shadowBlur = 0;
    }

    // ---------- blocos ----------
    function bloco(x, y, altura, topo, lado1, lado2, borda, alpha) {
      var a = iso(x, y), b = iso(x + 1, y), c = iso(x + 1, y + 1), d = iso(x, y + 1), h = altura;
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.fillStyle = lado1; // face esquerda (frente-esquerda)
      ctx.beginPath(); ctx.moveTo(d[0], d[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(c[0], c[1] - h); ctx.lineTo(d[0], d[1] - h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = lado2; // face direita
      ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(b[0], b[1] - h); ctx.lineTo(c[0], c[1] - h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = topo;
      ctx.beginPath(); ctx.moveTo(a[0], a[1] - h); ctx.lineTo(b[0], b[1] - h); ctx.lineTo(c[0], c[1] - h); ctx.lineTo(d[0], d[1] - h); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = borda; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(d[0], d[1] - h); ctx.lineTo(c[0], c[1] - h); ctx.lineTo(b[0], b[1] - h); ctx.moveTo(c[0], c[1] - h); ctx.lineTo(c[0], c[1]); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    function desenharObstaculo(i, j) {
      var tipo = (i * 7 + j * 3) % 3, h = ALT * (tipo === 0 ? 1.0 : 0.72);
      bloco(i, j, h, '#1a2347', '#121a38', '#0d142c', rgba(tipo === 1 ? corArena2 : corArena, 0.9));
      // faixa de luz na face
      var c = iso(i + 1, j + 1), d = iso(i, j + 1);
      ctx.strokeStyle = rgba(tipo === 1 ? corArena2 : corArena, 0.8); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(d[0] + 4, d[1] - h * 0.45); ctx.lineTo(c[0] - 4, c[1] - h * 0.45); ctx.stroke();
    }

    function desenharBarreira(i, j, bar) {
      var h = ALT * 1.15, frac = bar.vida / bar.max;
      var cor = estiloHab(bar.dono, bar.slot).cor;
      bloco(i, j, h, rgba(cor, 0.35 + 0.2 * frac), rgba(cor, 0.25), rgba(cor, 0.18), rgba('#ffffff', 0.8), 0.95);
      var t = iso(i + 0.5, j + 0.5);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.3 + 0.3 * Math.sin(relogio * 6 + i)) + ')';
      ctx.beginPath(); ctx.moveTo(t[0] - TW * 0.2, t[1] - h * 0.2); ctx.lineTo(t[0] + TW * 0.1, t[1] - h * 0.8); ctx.stroke();
    }

    // ---------- guerreiros: avatar articulado (avatar.js) ou folha 6x9 importada ----------
    var animEst = [NexoAvatar.novoAnim(), NexoAvatar.novoAnim()], dtQuadro = 0.016;

    function linhaFolha(l) {
      var a = l.acao, prog = l.dur ? Math.min(0.999, l.t / l.dur) : 0, q6 = Math.floor(relogio * 10) % 6, q3 = Math.floor(relogio * 8) % 3;
      if (l.estado === 'derrotado') return [8, 3 + Math.min(2, Math.floor(l.t * 6))];
      if (l.estado === 'vitoria') return [8, q3];
      if (l.estado === 'atordoado' || l.anim.dano > 0) return [7, q3];
      if (l.escudo) return [5, Math.min(5, 2 + q3)];
      if (l.estado === 'esquiva') return [6, Math.floor(prog * 6)];
      if (l.estado === 'preparo' || l.estado === 'ativo' || l.estado === 'canal' || l.estado === 'reflexo') {
        if (a && (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo'))) return [3, l.estado === 'preparo' ? Math.floor(prog * 3) : 3 + Math.floor(prog * 3)];
        if (a && (a.tipo === 'canhao' || a.tipo === 'carregado')) return [4, Math.floor(prog * 4)];
        return [7, 3 + q3];
      }
      if (l.estado === 'recuperacao' && a && (a.tipo === 'canhao' || a.tipo === 'carregado')) return [4, 4 + Math.floor(prog * 2)];
      var fase = Math.floor((((l.anim.passo % 1) + 1) % 1) * 6);
      if (l.anim.vel > 2.4) return [2, fase];
      if (l.anim.vel > 0.2) return [1, fase];
      return [0, q6];
    }

    function desenharLutador(l, alpha) {
      var vis = visuais[l.lado];
      var s = iso(l.x, l.y);
      var fx = Math.cos(l.face), fy = Math.sin(l.face);
      var sdx = fx - fy, sdy = (fx + fy) / 2;
      var espelho = sdx < 0, costas = sdy < -0.25;
      // sombra
      if (alpha === 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.beginPath(); ctx.ellipse(s[0], s[1], TW * 0.32, TH * 0.32, 0, 0, 7); ctx.fill();
        ctx.strokeStyle = rgba(vis.cores[0], 0.5); ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(s[0], s[1], TW * 0.36, TH * 0.36, 0, 0, 7); ctx.stroke();
        // recompensas cosméticas (só visual): aura no chão e rastro de dados ao correr
        var cos = vis.cosmetico;
        if (cos && cos.aura) {
          var pul = 0.5 + 0.5 * Math.sin(relogio * 4 + l.lado);
          ctx.strokeStyle = rgba(cos.aura, 0.35 + 0.35 * pul); ctx.lineWidth = 2.5; ctx.shadowColor = cos.aura; ctx.shadowBlur = 12;
          ctx.beginPath(); ctx.ellipse(s[0], s[1], TW * (0.42 + 0.04 * pul), TH * (0.42 + 0.04 * pul), 0, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
        }
        if (cos && cos.rastro && l.anim.vel > 1.5 && Math.random() < 0.5 && !l.fantasma)
          faiscas(l.x - Math.cos(l.face) * 0.3, l.y - Math.sin(l.face) * 0.3, cos.aura || vis.cores[0], 1, 25, TW * (0.2 + Math.random() * 0.5), 'pixels');
      }
      var voo = l.estado === 'esquiva' ? TW * 0.06 : 0;
      var an = animEst[l.lado], principal = alpha === 1 && !l.fantasma;
      if (vis.pacote) {
        // animação importada: estado universal -> clipe, sincronizado com o motor
        if (principal) an.vira += ((espelho ? -1 : 1) - an.vira) * Math.min(1, dtQuadro * 11);
        if (!an.animador || an.animador.pacote !== vis.pacote) an.animador = NexoAnimacao.criarAnimador(vis.pacote);
        var res = principal ? an.animador.atualizar(l, dtQuadro) : an.ultimo;
        if (principal) an.ultimo = res;
        if (res) {
          var P = vis.pacote, alt = TW * 1.6 * ({ baixa: 0.9, media: 1, alta: 1.1 }[vis.ap && vis.ap.altura] || 1);
          var esc = alt / P.altura, lado = P.tamanho * esc;
          ctx.save(); ctx.translate(s[0], s[1] - voo);
          ctx.scale(Math.max(0.2, Math.abs(an.vira)) * (an.vira < 0 ? -1 : 1), 1);
          ctx.imageSmoothingEnabled = esc < 1;
          if (res.anterior && alpha === 1) { ctx.globalAlpha = res.fade; ctx.drawImage(res.anterior.quadro, -lado / 2, -lado * P.base, lado, lado); }
          ctx.globalAlpha = alpha; ctx.drawImage(res.atual.quadro, -lado / 2, -lado * P.base, lado, lado);
          ctx.restore();
          if (principal) an.caixaTela = res.atual.caixa ? { x: s[0] + ((res.atual.caixa.x - P.tamanho / 2) * esc) * (an.vira < 0 ? -1 : 1), y: s[1] - voo + (res.atual.caixa.y - P.tamanho * P.base) * esc, w: res.atual.caixa.w * esc, h: res.atual.caixa.h * esc, flip: an.vira < 0 } : null;
        }
      } else if (principal) {
        NexoAvatar.desenhar(ctx, l, s[0], s[1] - voo, TW, vis, { espelho: espelho, costas: costas, alpha: 1, dt: dtQuadro, relogio: relogio, anim: an });
      } else {
        // fantasmas e silhuetas reaproveitam a pose atual sem avançar a animação
        var copia = JSON.parse(JSON.stringify(an)); copia.px = null;
        NexoAvatar.desenhar(ctx, l, s[0], s[1] - voo, TW, vis, { espelho: espelho, costas: costas, alpha: alpha, dt: 0, relogio: relogio, anim: copia });
      }
      // clarão de dano
      if (l.anim.flash > 0 && alpha === 1) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,255,255,' + (l.anim.flash * 3) + ')';
        ctx.beginPath(); ctx.ellipse(s[0], s[1] - TW * 0.75, TW * 0.36, TW * 0.82, 0, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      // escudo hexagonal
      if (l.escudo && alpha === 1) {
        var cx = s[0] + sdx * TW * 0.36, cy = s[1] - TW * 0.75 + sdy * TW * 0.18;
        var r = TW * 0.68, ativo = luta.t - l.escudoDesde >= B.escudo.ergue;
        ctx.strokeStyle = rgba('#7fe8ff', ativo ? 0.95 : 0.4); ctx.fillStyle = rgba('#39c8ff', ativo ? 0.22 : 0.08);
        ctx.lineWidth = 2; ctx.shadowColor = '#39e6ff'; ctx.shadowBlur = 16;
        ctx.beginPath();
        for (var k = 0; k <= 6; k++) { var a = k / 6 * Math.PI * 2 + Math.PI / 6; ctx[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r * 0.75, cy + Math.sin(a) * r); }
        ctx.fill(); ctx.stroke(); ctx.shadowBlur = 0;
        ctx.strokeStyle = rgba('#bff6ff', 0.25); ctx.lineWidth = 1;
        for (var m = -1; m <= 1; m++) { ctx.beginPath(); ctx.moveTo(cx - r * 0.6, cy + m * r * 0.35); ctx.lineTo(cx + r * 0.6, cy + m * r * 0.35); ctx.stroke(); }
      }
      // reflexo
      if (l.estado === 'reflexo' && alpha === 1) {
        ctx.strokeStyle = 'rgba(160,220,255,' + (0.5 + 0.4 * Math.sin(relogio * 30)) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(s[0], s[1] - TW * 0.6, TW * 0.5, TW * 0.8, 0, 0, 7); ctx.stroke();
      }
      // lento
      if (luta.t < l.lentoAte && alpha === 1) {
        ctx.fillStyle = 'rgba(155,232,255,0.5)';
        for (var q = 0; q < 3; q++) ctx.fillRect(s[0] - TW * 0.25 + q * TW * 0.22, s[1] - TW * (0.2 + ((relogio * 0.8 + q * 0.3) % 1) * 1.1), 3, 3);
      }
      // estrelas de atordoado
      if (l.estado === 'atordoado' && alpha === 1) {
        ctx.fillStyle = '#ffe14d';
        for (var e = 0; e < 3; e++) { var ang = relogio * 6 + e * 2.1; ctx.fillRect(s[0] + Math.cos(ang) * TW * 0.25 - 2, s[1] - TW * 1.45 + Math.sin(ang) * TW * 0.08, 4, 4); }
      }
    }

    // ---------- avisos (telegraph) ----------
    function avisos() {
      luta.lutadores.forEach(function (l) {
        var a = l.acao, cor = visuais[l.lado].cores[0];
        if (!a || (l.estado !== 'preparo' && l.estado !== 'canal')) return;
        var prog = l.dur ? Math.min(1, l.t / l.dur) : 1;
        var s = iso(l.x, l.y);
        if (a.tipo === 'canhao' || a.tipo === 'carregado' || (a.tipo === 'hab' && a.hab.tipo === 'projetil')) {
          // laser de mira até o primeiro obstáculo
          var alcance = 9, x = l.x, y = l.y, fx = Math.cos(l.face), fy = Math.sin(l.face);
          for (var d = 0; d < alcance; d += 0.1) { x = l.x + fx * d; y = l.y + fy * d; if (NexoArena.ehSolido(ar, Math.floor(x), Math.floor(y))) break; }
          var e = iso(x, y), z = TW * 0.62;
          ctx.strokeStyle = rgba(a.tipo === 'carregado' ? '#ff4f6a' : cor, 0.25 + prog * 0.55);
          ctx.lineWidth = a.tipo === 'carregado' ? 1 + prog * 3 : 1.2;
          ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(s[0], s[1] - z); ctx.lineTo(e[0], e[1] - z); ctx.stroke(); ctx.setLineDash([]);
        } else if (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo')) {
          var alc = a.tipo === 'espada' ? B.espada.alcance : a.hab.alcance + a.hab.avanco * 0.6;
          setorChao(l.x, l.y, l.face, alc + B.raio, 55, rgba('#ff4f6a', 0.12 + 0.25 * prog));
        } else if (a.tipo === 'hab' && a.hab.tipo === 'cone') {
          setorChao(l.x, l.y, l.face, a.hab.alcance + B.raio, a.hab.meioAngulo, rgba('#ff7a2f', l.estado === 'canal' ? 0.28 : 0.1 + 0.2 * prog));
        } else if (a.tipo === 'hab' && a.hab.tipo === 'area') {
          circuloChao(l.x, l.y, a.hab.alcance * prog, rgba('#3d8bff', 0.25), '#3d8bff');
        } else if (a.tipo === 'hab' && a.hab.tipo === 'raio') {
          var travado = l.dur - l.t <= a.hab.travaAntes;
          var rr = a.hab.raioAcerto * (1.6 - prog * 0.6);
          circuloChao(a.marca.x, a.marca.y, rr, rgba('#ffe14d', travado ? 0.35 : 0.12), travado ? '#ffffff' : '#ffe14d');
          var mk = iso(a.marca.x, a.marca.y);
          ctx.strokeStyle = rgba('#ffe14d', 0.6); ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(mk[0], mk[1]); ctx.lineTo(mk[0], mk[1] - H); ctx.stroke();
        }
      });
    }
    function setorChao(x, y, ang, raio, meioGraus, cor) {
      var mg = meioGraus * Math.PI / 180;
      ctx.fillStyle = cor; ctx.beginPath();
      var c = iso(x, y); ctx.moveTo(c[0], c[1]);
      for (var k = 0; k <= 12; k++) { var a = ang - mg + 2 * mg * k / 12, p = iso(x + Math.cos(a) * raio, y + Math.sin(a) * raio); ctx.lineTo(p[0], p[1]); }
      ctx.closePath(); ctx.fill();
    }
    function circuloChao(x, y, raio, cor, borda) {
      var c = iso(x, y);
      ctx.fillStyle = cor; ctx.strokeStyle = borda; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(c[0], c[1], raio * TW / Math.SQRT2, raio * TH / Math.SQRT2, 0, 0, 7); ctx.fill(); ctx.stroke();
    }

    // ---------- projéteis ----------
    function desenharProjetil(p) {
      var s = iso(p.x, p.y), z = TW * 0.62;
      var esP = p.info.tipo === 'hab' ? estiloHab(p.info.dono0 === undefined ? p.dono : p.info.dono0, p.info.slot) : null;
      var cor = esP ? esP.cor : visuais[p.dono].cores[0];
      if (esP && Math.random() < 0.6) faiscas(p.x, p.y, esP.cor, 1, 30, TW * 0.62, esP.forma, esP.cor2);
      var forte = p.info.tipo === 'carregado';
      p.rastro.push([s[0], s[1] - z]); if (p.rastro.length > (forte ? 10 : 7)) p.rastro.shift();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 1; i < p.rastro.length; i++) {
        ctx.strokeStyle = rgba(cor, i / p.rastro.length * 0.7); ctx.lineWidth = (forte ? 7 : 3) * i / p.rastro.length;
        ctx.beginPath(); ctx.moveTo(p.rastro[i - 1][0], p.rastro[i - 1][1]); ctx.lineTo(p.rastro[i][0], p.rastro[i][1]); ctx.stroke();
      }
      var r = p.raio * TW * (forte ? 1.1 : 0.9);
      var g = ctx.createRadialGradient(s[0], s[1] - z, 0, s[0], s[1] - z, r * 2);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, cor); g.addColorStop(1, rgba(cor, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s[0], s[1] - z, r * 2, 0, 7); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(s[0], s[1], r, r / 2, 0, 0, 7); ctx.fill();
      if (p.info.hab === 'estaca_cristal') {
        var a = Math.atan2((p.vx + p.vy) / 2, p.vx - p.vy);
        ctx.save(); ctx.translate(s[0], s[1] - z); ctx.rotate(a);
        ctx.fillStyle = esP ? esP.cor2 : '#e6fbff'; ctx.beginPath(); ctx.moveTo(r * 2.4, 0); ctx.lineTo(0, r * 0.6); ctx.lineTo(-r * 1.4, 0); ctx.lineTo(0, -r * 0.6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }

    // ---------- efeitos a partir de eventos ----------
    // estilo visual de uma habilidade (definido pelo criador): forma e cores do efeito
    function estiloHab(lado, slot) {
      var h = slot !== undefined && slot !== null && visuais[lado].habs ? visuais[lado].habs[slot] : null;
      var el = h && h.elemento ? R.elemento(h.elemento) : null;
      var ef = (h && h.efeito) || {};
      return { forma: ef.forma || 'energia', cor: ef.cor || (el ? el.cor : visuais[lado].cores[0]), cor2: ef.cor2 || '#ffffff' };
    }
    var GRAV = { chamas: -120, sombras: -40, bolhas: -90, petalas: 40, penas: 30, estrelas: 60, runas: -30 };
    function faiscas(x, y, cor, n, vel, z, forma, cor2) {
      var s = iso(x, y);
      for (var i = 0; i < n && particulas.length < LIM_PART[qualidade]; i++) {
        var a = Math.random() * Math.PI * 2, v = vel * (0.3 + Math.random());
        var f = forma || 'faisca';
        particulas.push({ x: s[0], y: s[1] - (z === undefined ? TW * 0.62 : z), vx: Math.cos(a) * v, vy: Math.sin(a) * v - vel * 0.3,
          vida: 0.3 + Math.random() * (f === 'faisca' ? 0.35 : 0.55), max: f === 'faisca' ? 0.65 : 0.85, cor: cor2 && Math.random() < 0.35 ? cor2 : cor,
          tam: (f === 'faisca' ? 1.5 : 3) + Math.random() * (f === 'faisca' ? 2.5 : 4), forma: f, rot: Math.random() * 6, g: GRAV[f] === undefined ? 260 : GRAV[f] });
      }
    }
    function desenharParticula(p, a) {
      var t = p.tam, x = p.x, y = p.y;
      ctx.fillStyle = rgba(p.cor, a); ctx.strokeStyle = rgba(p.cor, a);
      switch (p.forma) {
        case 'chamas': case 'energia': case 'sombras':
          ctx.globalAlpha = p.forma === 'sombras' ? a * 0.5 : 1;
          ctx.beginPath(); ctx.arc(x, y, t * (p.forma === 'sombras' ? 1.6 : 0.8) * (0.5 + p.vida / p.max), 0, 7); ctx.fill(); ctx.globalAlpha = 1; break;
        case 'cristais': ctx.beginPath(); ctx.moveTo(x, y - t); ctx.lineTo(x + t * 0.5, y); ctx.lineTo(x, y + t); ctx.lineTo(x - t * 0.5, y); ctx.closePath(); ctx.fill(); break;
        case 'raios': ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - t, y - t); ctx.lineTo(x, y - t * 0.2); ctx.lineTo(x - t * 0.3, y + t * 0.2); ctx.lineTo(x + t, y + t); ctx.stroke(); break;
        case 'agua': ctx.beginPath(); ctx.arc(x, y, t * 0.55, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - t * 0.5, y); ctx.lineTo(x, y - t * 1.2); ctx.lineTo(x + t * 0.5, y); ctx.fill(); break;
        case 'petalas': case 'penas':
          ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + p.vida * 6); ctx.beginPath(); ctx.ellipse(0, 0, t * (p.forma === 'penas' ? 1.4 : 1), t * 0.45, 0, 0, 7); ctx.fill(); ctx.restore(); break;
        case 'estrelas': ctx.beginPath(); for (var k = 0; k < 8; k++) { var r = k % 2 ? t * 0.35 : t, ang = k * Math.PI / 4 + p.rot; ctx[k ? 'lineTo' : 'moveTo'](x + Math.cos(ang) * r, y + Math.sin(ang) * r); } ctx.closePath(); ctx.fill(); break;
        case 'pixels': ctx.fillRect(Math.round(x - t / 2), Math.round(y - t / 2), t, t); break;
        case 'runas': ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - t * 0.6, y - t); ctx.lineTo(x + t * 0.6, y - t); ctx.lineTo(x - t * 0.3, y + t); ctx.moveTo(x - t * 0.6, y); ctx.lineTo(x + t * 0.4, y); ctx.stroke(); break;
        case 'bolhas': ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, t * 0.8, 0, 7); ctx.stroke(); break;
        default: ctx.fillRect(x - t / 2, y - t / 2, t, t);
      }
    }
    function texto(x, y, txt, cor, tam, sobe) {
      var s = iso(x, y), ty = s[1] - TW * 1.6, alt = Math.max(16, tam * 1.05);
      // empilha: sobe até não sobrepor nenhum rótulo ainda visível (mesma faixa horizontal)
      for (var tent = 0; tent < 8; tent++) {
        var bate = textos.some(function (t) {
          var dy = t.y - (t.max - t.vida) / t.max * t.sobe;
          return Math.abs(t.x - s[0]) < (t.txt.length + txt.length) * tam * 0.33 && Math.abs(dy - ty) < alt;
        });
        if (!bate) break;
        ty -= alt;
      }
      textos.push({ x: s[0], y: ty, txt: txt, cor: cor, tam: tam, vida: 0.9, max: 0.9, sobe: sobe || 40 });
    }

    function processarEventos() {
      var ev = luta.eventos;
      for (; idxEvento < ev.length; idxEvento++) {
        var e = ev[idxEvento], l;
        switch (e.tipo) {
          case 'golpe':
            var atkLado = 1 - e.lado, esG = e.fonte === 'hab' ? null : null;
            var corEl = e.elemento ? R.elemento(e.elemento).cor : visuais[atkLado].cores[0];
            faiscas(e.x, e.y, corEl, e.forte ? 22 : 12, e.forte ? 260 : 170);
            faiscas(e.x, e.y, '#ffffff', e.forte ? 8 : 4, 200);
            texto(e.x, e.y, String(e.dano), e.forte ? '#ffcf4d' : '#ffffff', e.forte ? 26 : 19);
            if (e.rotulo) texto(e.x, e.y, e.rotulo, e.rotulo === 'RESISTIU' ? '#8ea3c7' : '#ff5d7a', 13, 60);
            tremor = Math.max(tremor, Math.min(12, e.dano / 12));
            if (root.NexoSom) NexoSom.tocar(e.forte ? 'impacto_forte' : 'impacto');
            break;
          case 'bloqueio':
            faiscas(e.x, e.y, '#7fe8ff', e.perfeito ? 22 : 10, 150);
            texto(e.x, e.y, e.perfeito ? 'DEFESA PERFEITA' : 'BLOQUEIO', '#7fe8ff', 13, 50);
            if (root.NexoSom) NexoSom.tocar('bloqueio');
            break;
          case 'esquiva':
            l = luta.lutadores[e.lado]; fantasmas.push({ lado: e.lado, vida: 0.35, x: l.x, y: l.y });
            if (root.NexoSom) NexoSom.tocar('esquiva');
            break;
          case 'disparo':
            if (e.slot !== undefined && e.slot !== null) { var ed = estiloHab(e.lado, e.slot); faiscas(e.x, e.y, ed.cor, 12, 140, undefined, ed.forma, ed.cor2); }
            else faiscas(e.x, e.y, visuais[e.lado].cores[0], e.forte ? 14 : 6, 120);
            if (root.NexoSom) NexoSom.tocar(e.forte ? 'tiro_forte' : 'tiro');
            break;
          case 'impacto': faiscas(e.x, e.y, '#ffffff', e.forte ? 16 : 7, 130); if (e.forte) tremor = Math.max(tremor, 5); break;
          case 'impacto_barreira': faiscas(e.x, e.y, '#9be8ff', 10, 120); break;
          case 'corte':
            var ec = e.slot !== undefined ? estiloHab(e.lado, e.slot) : null;
            cortes.push({ lado: e.lado, x: e.x, y: e.y, face: e.face, alcance: e.alcance, cor: ec ? ec.cor : visuais[e.lado].cores[0], vida: 0.16, n: e.n || 0, larga: visuais[e.lado].ap && visuais[e.lado].ap.arma.lamina === 'larga' });
            if (ec) { var pc = 0.9; faiscas(e.x + Math.cos(e.face) * pc, e.y + Math.sin(e.face) * pc, ec.cor, 10, 120, undefined, ec.forma, ec.cor2); }
            if (root.NexoSom) NexoSom.tocar('corte');
            break;
          case 'habilidade':
            l = luta.lutadores[e.lado];
            var eh = estiloHab(e.lado, e.slot);
            texto(l.x, l.y, e.nome.toUpperCase(), eh.cor, 15, 30);
            faiscas(l.x, l.y, eh.cor, 14, 90, TW * 0.9, eh.forma, eh.cor2);
            if (root.NexoSom) { var hv = visuais[e.lado].habs && visuais[e.lado].habs[e.slot]; NexoSom.tocar(hv && hv.som ? 'hab_' + hv.som : 'habilidade'); }
            break;
          case 'raio':
            var er = estiloHab(e.lado, e.slot);
            raios.push({ x: e.x, y: e.y, vida: 0.3, acertou: e.acertou, cor: er.cor });
            tremor = Math.max(tremor, e.acertou ? 9 : 4); faiscas(e.x, e.y, er.cor, 22, 220, 0, er.forma, er.cor2);
            if (root.NexoSom) NexoSom.tocar('raio');
            break;
          case 'teleporte':
            var et = estiloHab(e.lado, e.slot);
            faiscas(e.de.x, e.de.y, et.cor, 20, 150, undefined, et.forma, et.cor2); faiscas(e.para.x, e.para.y, et.cor, 20, 150, undefined, et.forma, et.cor2);
            fantasmas.push({ lado: e.lado, vida: 0.3, x: e.de.x, y: e.de.y });
            if (root.NexoSom) NexoSom.tocar('teleporte');
            break;
          case 'onda': var eo = estiloHab(e.lado, e.slot); aneis.push({ x: e.x, y: e.y, raio: e.raio, vida: 0.4, max: 0.4, cor: eo.cor });
            for (var ko = 0; ko < 16; ko++) { var ao = ko / 16 * Math.PI * 2; faiscas(e.x + Math.cos(ao) * e.raio * 0.7, e.y + Math.sin(ao) * e.raio * 0.7, eo.cor, 1, 60, TW * 0.2, eo.forma, eo.cor2); } tremor = Math.max(tremor, 6); if (root.NexoSom) NexoSom.tocar('onda'); break;
          case 'reflexo': l = luta.lutadores[e.lado]; faiscas(l.x, l.y, '#bfe6ff', 20, 200); texto(l.x, l.y, 'REFLETIDO', '#bfe6ff', 14, 50); if (root.NexoSom) NexoSom.tocar('bloqueio'); break;
          case 'barreira': if (root.NexoSom) NexoSom.tocar('barreira'); var eb = estiloHab(e.lado, e.slot); e.casas.forEach(function (i) { faiscas(i % ar.w + 0.5, Math.floor(i / ar.w) + 0.5, eb.cor, 8, 120, TW * 0.3, eb.forma, eb.cor2); }); break;
          case 'barreira_quebrou': e.casas.forEach(function (i) { faiscas(i % ar.w + 0.5, Math.floor(i / ar.w) + 0.5, '#e6fbff', 14, 200, TW * 0.4); }); if (root.NexoSom) NexoSom.tocar('impacto_forte'); break;
          case 'rotulo': texto(e.x, e.y, e.texto, e.texto === 'ESQUIVA' || e.texto === 'ESCAPOU' ? '#4dffa6' : '#ffe14d', 13, 55); break;
          case 'cone_inicio': if (root.NexoSom) NexoSom.tocar('fogo'); break;
          case 'queda': faiscas(e.x, e.y, '#c7d3ef', 18, 140, 3, 'sombras'); tremor = Math.max(tremor, 8); texto(e.x, e.y, 'DERRUBADO', '#ffffff', 13, 50); if (root.NexoSom) NexoSom.tocar('impacto_forte'); break;
          case 'fim': tremor = 10; if (root.NexoSom) NexoSom.tocar('fim'); break;
        }
      }
      if (ev.length > 600) { ev.splice(0, ev.length - 100); idxEvento = 100; }
    }

    function desenharEfeitos(dt) {
      // cortes (arco de energia)
      cortes = cortes.filter(function (c) {
        c.vida -= dt; if (c.vida <= 0) return false;
        var s = iso(c.x, c.y), z = TW * 0.6, r = (c.alcance + 0.3);
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = rgba(c.cor, c.vida / 0.16); ctx.lineWidth = TW * (c.larga ? 0.22 : 0.14) * (c.vida / 0.16); ctx.lineCap = 'round';
        ctx.beginPath();
        var ini = c.face - 0.9 + (c.n % 2) * 0.3, fim = c.face + 0.9 - (c.n % 2) * 0.3;
        for (var k = 0; k <= 10; k++) { var a = ini + (fim - ini) * k / 10, p = iso(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r); ctx[k ? 'lineTo' : 'moveTo'](p[0], p[1] - z); }
        ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
        return true;
      });
      // rajada térmica (partículas contínuas)
      luta.lutadores.forEach(function (l) {
        if (l.estado !== 'canal') return;
        for (var i = 0; i < 4; i++) {
          var a = l.face + (Math.random() - 0.5) * 0.9, d = Math.random() * l.acao.hab.alcance;
          var s = iso(l.x + Math.cos(a) * d, l.y + Math.sin(a) * d), es = estiloHab(l.lado, l.acao.slot);
          particulas.push({ x: s[0], y: s[1] - TW * 0.55, vx: (Math.random() - 0.5) * 40, vy: -40 - Math.random() * 40, vida: 0.35, max: 0.35, cor: Math.random() < 0.5 ? es.cor : es.cor2, tam: 3 + Math.random() * 4, forma: es.forma, rot: Math.random() * 6, g: -60 });
        }
      });
      // anéis
      aneis = aneis.filter(function (a) {
        a.vida -= dt; if (a.vida <= 0) return false;
        var f = 1 - a.vida / a.max, c = iso(a.x, a.y), r = a.raio * (0.3 + f * 0.9);
        ctx.strokeStyle = rgba(a.cor, 1 - f); ctx.lineWidth = 6 * (1 - f) + 1;
        ctx.beginPath(); ctx.ellipse(c[0], c[1], r * TW / Math.SQRT2, r * TH / Math.SQRT2, 0, 0, 7); ctx.stroke();
        return true;
      });
      // raios
      raios = raios.filter(function (r) {
        r.vida -= dt; if (r.vida <= 0) return false;
        var s = iso(r.x, r.y), x = s[0], y = s[1] - H;
        ctx.strokeStyle = rgba(r.cor || '#fff096', r.vida / 0.3); ctx.lineWidth = r.acertou ? 5 : 3; ctx.shadowColor = r.cor || '#ffe14d'; ctx.shadowBlur = 20;
        ctx.beginPath(); ctx.moveTo(x, y);
        for (var k = 1; k <= 10; k++) ctx.lineTo(s[0] + (Math.random() - 0.5) * TW * 0.5 * (1 - k / 10), y + (s[1] - y) * k / 10);
        ctx.stroke(); ctx.shadowBlur = 0;
        return true;
      });
      // partículas
      ctx.globalCompositeOperation = 'lighter';
      particulas = particulas.filter(function (p) {
        p.vida -= dt; if (p.vida <= 0) return false;
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g === undefined ? 260 : p.g) * dt;
        if (p.g !== undefined && p.g < 100) { p.vx *= 0.96; p.vy *= 0.96; }
        desenharParticula(p, Math.min(1, p.vida / p.max * 1.5));
        return true;
      });
      ctx.globalCompositeOperation = 'source-over';
      // textos
      textos = textos.filter(function (t) {
        t.vida -= dt; if (t.vida <= 0) return false;
        var f = 1 - t.vida / t.max;
        ctx.font = '800 ' + t.tam + 'px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.globalAlpha = Math.min(1, t.vida / t.max * 2);
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.strokeText(t.txt, t.x, t.y - f * t.sobe);
        ctx.fillStyle = t.cor; ctx.fillText(t.txt, t.x, t.y - f * t.sobe);
        ctx.globalAlpha = 1;
        return true;
      });
    }

    // ---------- depuração: hurtbox, hitbox e limites do quadro ----------
    function depurar() {
      ctx.lineWidth = 1.5;
      luta.lutadores.forEach(function (l) {
        var invul = luta.t < l.invulAte;
        circuloChao(l.x, l.y, B.raio, invul ? 'rgba(77,255,166,0.15)' : 'rgba(255,255,255,0.08)', invul ? '#4dffa6' : '#ffffff');
        var a = l.acao;
        var golpeAtivo = (l.estado === 'ativo' && a) ;
        if (golpeAtivo) {
          var alc = a.tipo === 'espada' ? B.espada.alcance : a.hab.alcance, arco = a.tipo === 'espada' ? B.espada.arco / 2 : 60;
          setorChao(l.x, l.y, l.face, alc + B.raio, arco, 'rgba(255,60,90,0.45)');
        }
        var an = animEst[l.lado];
        if (an.caixaTela) { ctx.strokeStyle = 'rgba(255,225,77,0.8)'; ctx.setLineDash([4, 3]); ctx.strokeRect(an.caixaTela.flip ? an.caixaTela.x - an.caixaTela.w : an.caixaTela.x, an.caixaTela.y, an.caixaTela.w, an.caixaTela.h); ctx.setLineDash([]); }
        var s0 = iso(l.x, l.y);
        ctx.font = '600 11px system-ui'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
        ctx.fillText(l.estado + (an.ultimo && an.ultimo.atual ? ' · ' + an.ultimo.atual.estado + '#' + an.ultimo.atual.i : ''), s0[0], s0[1] + 16);
      });
      luta.projeteis.forEach(function (p) { circuloChao(p.x, p.y, p.raio, 'rgba(255,60,90,0.25)', '#ff3c5a'); });
    }

    // ---------- quadro ----------
    function desenhar() {
      var agora = performance.now(), dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora; relogio += dt; dtQuadro = dt;
      processarEventos();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.drawImage(fundo, 0, 0, W, H);
      var tx = 0, ty = 0;
      if (tremor > 0.1) { tx = (Math.random() - 0.5) * tremor; ty = (Math.random() - 0.5) * tremor; tremor *= 0.86; }
      // câmera: aproxima quando os dois lutadores estão perto, sem sair da arena
      var A0 = iso(luta.lutadores[0].x, luta.lutadores[0].y), A1 = iso(luta.lutadores[1].x, luta.lutadores[1].y);
      var areaH = H - TOPO - BASE * 0.5, centroY = TOPO + areaH / 2;
      var zAlvo = Math.max(1, Math.min(ZMAX, (W * 0.9) / (Math.abs(A0[0] - A1[0]) + TW * 5), areaH / (Math.abs(A0[1] - A1[1]) + TW * 3.4)));
      var cxAlvo = (A0[0] + A1[0]) / 2, cyAlvo = (A0[1] + A1[1]) / 2 - TW * 0.7;
      if (luta.fim && luta.fim.vencedor >= 0) { var V = iso(luta.lutadores[luta.fim.vencedor].x, luta.lutadores[luta.fim.vencedor].y); cxAlvo = V[0]; cyAlvo = V[1] - TW * 0.8; zAlvo = ZMAX; }
      if (!cam) cam = { z: 1, x: W / 2, y: centroY };
      var k = Math.min(1, dt * 2.2);
      cam.z += (zAlvo - cam.z) * k; cam.x += (cxAlvo - cam.x) * k; cam.y += (cyAlvo - cam.y) * k;
      var meiaL = W / 2 / cam.z, meiaA = areaH / 2 / cam.z;
      var cx = PB.w > meiaL * 2 ? Math.max(PB.x + meiaL, Math.min(PB.x + PB.w - meiaL, cam.x)) : PB.x + PB.w / 2;
      var cy = PB.h + ALT > meiaA * 2 ? Math.max(PB.y - ALT + meiaA, Math.min(PB.y + PB.h - meiaA, cam.y)) : PB.y + PB.h / 2 - ALT / 2;
      ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.z * cx + tx), dpr * (centroY - cam.z * cy + ty));
      ctx.drawImage(piso, PB.x, PB.y, PB.w, PB.h);
      avisos();
      // fantasmas de esquiva
      fantasmas = fantasmas.filter(function (f) {
        f.vida -= dt; if (f.vida <= 0) return false;
        var l = luta.lutadores[f.lado], ox = l.x, oy = l.y;
        l.x = f.x; l.y = f.y; l.fantasma = true; desenharLutador(l, f.vida); l.fantasma = false; l.x = ox; l.y = oy;
        return true;
      });
      // lista ordenada por profundidade
      var lista = [];
      for (var j = 0; j < ar.h; j++) for (var i = 0; i < ar.w; i++) {
        var idx = j * ar.w + i;
        if (ar.solido[idx] === 1) lista.push({ d: i + j + 1, f: desenharObstaculo.bind(null, i, j) });
        else if (ar.temp[idx]) lista.push({ d: i + j + 1, f: desenharBarreira.bind(null, i, j, ar.temp[idx]) });
      }
      luta.lutadores.forEach(function (l) { lista.push({ d: l.x + l.y + 0.05, f: desenharLutador.bind(null, l, 1) }); });
      luta.projeteis.forEach(function (p) { lista.push({ d: p.x + p.y, f: desenharProjetil.bind(null, p) }); });
      lista.sort(function (a, b) { return a.d - b.d; });
      lista.forEach(function (o) { o.f(); });
      // silhueta de quem está atrás de obstáculo
      luta.lutadores.forEach(function (l) {
        var atras = false;
        for (var k = 1; k <= 2 && !atras; k++) {
          var ix = Math.floor(l.x + k * 0.7), iy = Math.floor(l.y + k * 0.7);
          if (NexoArena.ehSolido(ar, ix, iy) && ix < ar.w && iy < ar.h) atras = true;
        }
        if (atras) desenharLutador(l, 0.35);
      });
      // poeira nos passos: cada meia passada com o pé no chão solta um pouco de poeira
      luta.lutadores.forEach(function (l) {
        var an = animEst[l.lado], meio = Math.floor((l.anim.passo || 0) * 2);
        if (an.ultimoPasso !== undefined && meio !== an.ultimoPasso && l.anim.vel > 1.2) faiscas(l.x, l.y, '#8ea3c7', l.anim.vel > 2.5 ? 4 : 2, 40, 2, 'sombras');
        an.ultimoPasso = meio;
      });
      desenharEfeitos(dt);
      if (op.depurar) depurar();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    if (op.previa) {
      // Prévia de um guerreiro sozinho (Meu parceiro, cartões de rivais)
      redimensionar = function () {
        var r = canvas.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height;
        canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
        TW = H / 2.45; TH = TW / 2; OX = W / 2; OY = H * 0.94;
      };
      desenhar = function () {
        var agora = performance.now(), dt = Math.min(0.05, (agora - ultimo) / 1000); ultimo = agora; relogio += dt;
        var l = luta.lutadores[0];
        l.t += dt;
        if (l.t >= l.dur) {
          var ciclo = ['livre', 'preparo', 'ativo', 'recuperacao', 'livre', 'escudo', 'livre', 'canhao'];
          l.passoPrevia = ((l.passoPrevia || 0) + 1) % ciclo.length;
          var e = ciclo[l.passoPrevia];
          l.escudo = e === 'escudo'; l.t = 0;
          if (e === 'preparo') { l.estado = 'preparo'; l.dur = 0.35; l.acao = { tipo: 'espada' }; }
          else if (e === 'ativo') { l.estado = 'ativo'; l.dur = 0.15; }
          else if (e === 'recuperacao') { l.estado = 'recuperacao'; l.dur = 0.3; }
          else if (e === 'canhao') { l.estado = 'preparo'; l.dur = 0.8; l.acao = { tipo: 'carregado' }; }
          else { l.estado = 'livre'; l.dur = e === 'escudo' ? 0.9 : 1.4; l.acao = null; }
          if (e === 'escudo') { l.estado = 'livre'; l.escudoDesde = -1; }
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        desenharLutador(l, 1);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      };
    }
    redimensionar();
    return { desenhar: desenhar, redimensionar: redimensionar, iso: iso, animEst: animEst, op: op, contar: function () { return particulas.length; },
      qualidade: function (q) { if (q === undefined) return qualidade; q = Math.max(0, Math.min(2, q)); if (q !== qualidade) { qualidade = q; redimensionar(); } return qualidade; } };
  }

  // Prévia animada de um guerreiro. Devolve { parar() }.
  function criarPrevia(canvas, visual) {
    var l = { lado: 0, x: 0, y: 0, face: 0.785, estado: 'livre', t: 0, dur: 1, acao: null, escudo: false, escudoDesde: -1,
      anim: { vel: 0, passo: 0, flash: 0, dano: 0 }, lentoAte: 0 };
    var falsa = { t: 999, lutadores: [l], arena: { w: 1, h: 1, cor: '#39e6ff', cor2: '#ff4fd8', id: 'p', solido: [], temp: {} }, eventos: [] };
    var r = criarRender(canvas, falsa, { visuais: [visual], previa: true });
    var ativo = true;
    (function loop() { if (!ativo) return; if (canvas.isConnected) r.desenhar(); requestAnimationFrame(loop); })();
    return { parar: function () { ativo = false; } };
  }

  root.NexoRender = { criarRender: criarRender, criarPrevia: criarPrevia };
})(typeof window !== 'undefined' ? window : globalThis);
