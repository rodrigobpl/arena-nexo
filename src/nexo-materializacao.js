/*
 * NEXO — Animação de materialização digital (canvas 2D)
 *
 *   materializar(canvas, { retrato: canvas512, cor: '#rrggbb' }, aoTerminar) -> { parar() }
 *   previaMovimentos(canvas, quadros, colunas, linha, fps) -> { trocarLinha(n), parar() }
 *
 * O retrato é montado bloco a bloco, de baixo para cima, sobre um piso
 * isométrico de circuitos. Respeita "reduzir movimento" do sistema.
 */
(function (root) {
  'use strict';

  function hexParaRgb(h) {
    var m = /^#?([0-9a-f]{6})$/i.exec(h || '');
    var n = m ? parseInt(m[1], 16) : 0x39e6ff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function suave(x) { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); }

  function ajustarDpr(canvas) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var r = canvas.getBoundingClientRect();
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: r.width, h: r.height };
  }

  function blocosDoRetrato(retrato, grade) {
    var p = document.createElement('canvas');
    p.width = p.height = grade;
    var ctx = p.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(retrato, 0, 0, grade, grade);
    var d = ctx.getImageData(0, 0, grade, grade).data, blocos = [];
    for (var y = 0; y < grade; y++) for (var x = 0; x < grade; x++) {
      var i = (y * grade + x) * 4;
      if (d[i + 3] < 90) continue;
      blocos.push({
        gx: x, gy: y,
        cor: 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')',
        atraso: (1 - y / grade) * 1.15 + Math.random() * 0.35,
        ox: (Math.random() - 0.5) * 2.4,
        oy: -0.4 - Math.random() * 0.9
      });
    }
    return blocos;
  }

  function desenharPiso(ctx, w, h, cor, t, brilho) {
    var cx = w / 2, cy = h * 0.86, tw = Math.min(w, 520) / 7, th = tw / 2;
    ctx.save();
    ctx.lineWidth = 1;
    for (var i = -6; i <= 6; i++) for (var j = -6; j <= 6; j++) {
      var x = cx + (i - j) * tw / 2, y = cy + (i + j) * th / 2 - th * 2;
      var dist = Math.sqrt(i * i + j * j);
      var a = Math.max(0, 0.28 - dist * 0.035) * brilho;
      if (a <= 0.01) continue;
      ctx.strokeStyle = rgba(cor, a);
      ctx.beginPath();
      ctx.moveTo(x, y - th / 2); ctx.lineTo(x + tw / 2, y); ctx.lineTo(x, y + th / 2); ctx.lineTo(x - tw / 2, y); ctx.closePath();
      ctx.stroke();
      // trilhas de circuito
      if ((i * 7 + j * 13) % 5 === 0) {
        var pulso = (Math.sin(t * 3 + i + j) + 1) / 2;
        ctx.fillStyle = rgba(cor, a * (0.6 + pulso));
        ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    ctx.restore();
  }

  function desenharPortal(ctx, w, h, cor, raio, alpha) {
    var cx = w / 2, cy = h * 0.86;
    ctx.save();
    ctx.shadowColor = rgba(cor, 1); ctx.shadowBlur = 18;
    ctx.strokeStyle = rgba(cor, alpha); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy, raio, raio * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.5; ctx.strokeStyle = rgba(cor, alpha * 0.5);
    ctx.beginPath(); ctx.ellipse(cx, cy, raio * 0.7, raio * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function somMaterializar() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ac = new AC(), agora = ac.currentTime;
      var o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, agora);
      o.frequency.exponentialRampToValueAtTime(880, agora + 2.4);
      g.gain.setValueAtTime(0.0001, agora);
      g.gain.exponentialRampToValueAtTime(0.06, agora + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, agora + 2.7);
      var f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      o.connect(f); f.connect(g); g.connect(ac.destination);
      o.start(agora); o.stop(agora + 2.8);
      var o2 = ac.createOscillator(), g2 = ac.createGain();
      o2.type = 'triangle'; o2.frequency.value = 1320;
      g2.gain.setValueAtTime(0.0001, agora + 2.6);
      g2.gain.exponentialRampToValueAtTime(0.08, agora + 2.65);
      g2.gain.exponentialRampToValueAtTime(0.0001, agora + 3.4);
      o2.connect(g2); g2.connect(ac.destination);
      o2.start(agora + 2.6); o2.stop(agora + 3.5);
      setTimeout(function () { ac.close(); }, 4000);
    } catch (e) { /* som é opcional */ }
  }

  function materializar(canvas, op, aoTerminar) {
    var cor = hexParaRgb(op.cor);
    var reduzir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var GRADE = 56;
    var blocos = blocosDoRetrato(op.retrato, GRADE);
    var particulas = [];
    for (var i = 0; i < 70; i++) particulas.push({ x: Math.random(), v: 0.25 + Math.random() * 0.6, f: Math.random(), l: 6 + Math.random() * 18 });
    var t0 = performance.now() - (reduzir ? 4000 : 0), ativo = true, terminou = false, quadro = null;
    var FIM = 3.1;
    if (!reduzir && op.som !== false) somMaterializar();

    function passo(agora) {
      if (!ativo) return;
      var m = ajustarDpr(canvas), ctx = m.ctx, w = m.w, h = m.h;
      var t = (agora - t0) / 1000;
      ctx.clearRect(0, 0, w, h);

      var lado = Math.min(w * 0.82, h * 0.8);
      var base = h * 0.86, x0 = (w - lado) / 2, y0 = base - lado;
      var cel = lado / GRADE;

      desenharPiso(ctx, w, h, cor, t, suave(t / 0.8));
      var raio = lado * 0.42 * suave(t / 0.7);
      desenharPortal(ctx, w, h, cor, raio, t < FIM ? 0.9 : 0.55 + Math.sin(t * 2.4) * 0.15);

      // feixe e partículas de dados
      if (t < FIM + 0.4) {
        var fe = Math.min(1, t / 0.5) * (t > FIM ? Math.max(0, 1 - (t - FIM) / 0.4) : 1);
        var gr = ctx.createLinearGradient(0, y0 - 40, 0, base);
        gr.addColorStop(0, rgba(cor, 0)); gr.addColorStop(1, rgba(cor, 0.22 * fe));
        ctx.fillStyle = gr;
        ctx.fillRect(w / 2 - raio * 0.9, y0 - 40, raio * 1.8, base - y0 + 40);
        ctx.fillStyle = rgba(cor, 0.8 * fe);
        particulas.forEach(function (p) {
          var y = base - ((p.f + t * p.v) % 1) * (lado + 60);
          ctx.fillRect(w / 2 + (p.x - 0.5) * raio * 1.7, y, 2, p.l);
        });
      }

      if (t < FIM) {
        // montagem bloco a bloco
        for (var k = 0; k < blocos.length; k++) {
          var b = blocos[k];
          var p = (t - 0.55 - b.atraso) / 0.55;
          if (p <= 0) continue;
          var e = suave(p);
          var bx = x0 + b.gx * cel + b.ox * lado * (1 - e);
          var by = y0 + b.gy * cel + b.oy * lado * (1 - e);
          ctx.globalAlpha = Math.min(1, p * 2);
          ctx.fillStyle = p < 1 ? rgba(cor, 0.95) : b.cor;
          ctx.fillRect(bx, by, cel + 0.6, cel + 0.6);
          if (p >= 1) { ctx.fillStyle = b.cor; ctx.fillRect(bx, by, cel + 0.6, cel + 0.6); }
        }
        ctx.globalAlpha = 1;
        // linha de varredura
        var varre = suave((t - 0.55) / 2.1);
        if (varre > 0 && varre < 1) {
          var vy = base - varre * lado;
          ctx.fillStyle = rgba(cor, 0.9);
          ctx.shadowColor = rgba(cor, 1); ctx.shadowBlur = 16;
          ctx.fillRect(x0, vy, lado, 2);
          ctx.shadowBlur = 0;
        }
      } else {
        // personagem completo, respirando
        var bob = Math.sin(t * 2.2) * lado * 0.006;
        ctx.save();
        ctx.shadowColor = rgba(cor, 0.55); ctx.shadowBlur = 22;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(op.retrato, x0, y0 + bob, lado, lado);
        ctx.restore();
        // clarão
        var fl = 1 - (t - FIM) / 0.45;
        if (fl > 0) {
          ctx.fillStyle = 'rgba(255,255,255,' + (fl * 0.85) + ')';
          ctx.fillRect(0, 0, w, h);
        }
        if (!terminou) { terminou = true; if (aoTerminar) aoTerminar(); }
      }
      quadro = requestAnimationFrame(passo);
    }
    quadro = requestAnimationFrame(passo);
    return { parar: function () { ativo = false; if (quadro) cancelAnimationFrame(quadro); } };
  }

  function previaMovimentos(canvas, quadros, colunas, linha, fps) {
    var ativo = true, lin = linha || 0, t0 = performance.now(), q = null;
    function passo(agora) {
      if (!ativo) return;
      var m = ajustarDpr(canvas), ctx = m.ctx;
      ctx.clearRect(0, 0, m.w, m.h);
      var i = Math.floor((agora - t0) / 1000 * (fps || 8)) % colunas;
      var img = quadros[lin * colunas + i];
      if (img) {
        var lado = Math.min(m.w, m.h);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, (m.w - lado) / 2, (m.h - lado) / 2, lado, lado);
      }
      q = requestAnimationFrame(passo);
    }
    q = requestAnimationFrame(passo);
    return {
      trocarLinha: function (n) { lin = n; t0 = performance.now(); },
      parar: function () { ativo = false; if (q) cancelAnimationFrame(q); }
    };
  }

  var api = { materializar: materializar, previaMovimentos: previaMovimentos };
  root.NexoMaterializacao = api;
})(typeof window !== 'undefined' ? window : globalThis);
