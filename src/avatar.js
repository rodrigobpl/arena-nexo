/*
 * NEXO INDEPENDENTE — Avatar articulado e animação
 *
 *   NexoAvatar.desenhar(ctx, l, sx, sy, TW, vis, op)
 *     l   = lutador (estado do motor) ou um objeto parecido (prévias)
 *     vis = { ap: aparência (aparencia.js), habs: [...] }
 *     op  = { espelho, costas, alpha, dt, relogio, anim: estado de animação deste lutador }
 *   NexoAvatar.novoAnim() -> estado de animação (pose atual, molas de cabelo/capa, virada)
 *   NexoAvatar.retrato(vis, lado) -> canvas com o personagem parado (para quem não tem retrato)
 *
 * O padrão artístico é o mesmo para todos (proporções, contorno, luz neon),
 * mas cada peça (cabeça, rosto, cabelo, roupa, ombros, capa, pernas, braços,
 * acessórios, armas, cores e altura) vem da aparência do próprio personagem.
 */
(function (root) {
  'use strict';

  var PI = Math.PI;
  function rgb(h) { var n = parseInt((h || '#888888').slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function mix(h, alvo, f) { var a = rgb(h), b = rgb(alvo); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * f); }).join(',') + ')'; }
  function claro(h, f) { return mix(h, '#ffffff', f); }
  function escuro(h, f) { return mix(h, '#000000', f); }
  function rgba(h, a) { var c = rgb(h); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  var CHAVES = ['tronco', 'cab', 'cf', 'jf', 'ct', 'jt', 'bf', 'af', 'bt', 'at', 'quadril', 'raizY', 'raizX'];

  function novoAnim() {
    var p = {}; CHAVES.forEach(function (k) { p[k] = 0; });
    return { pose: p, vira: 1, cabelo: 0, cabeloV: 0, capa: 0, capaV: 0, px: null, py: null, vel: 0, giro: 0 };
  }

  // ---------------- pose alvo ----------------
  function poseAlvo(l, t, ap, hab) {
    var p = { tronco: 0.04, cab: 0, cf: 0.28, jf: -0.3, ct: -0.22, jt: -0.18, bf: 0.55, af: 1.05, bt: -0.15, at: 0.9,
      quadril: 0.035, raizY: 0, raizX: 0, arma: 'espada', brilho: 0, rapido: false, giro: false, maoT: false };
    var a = l.acao, prog = l.dur ? clamp(l.t / l.dur, 0, 1) : 0;
    var v = l.anim.vel || 0;
    // respiração na guarda
    p.tronco += Math.sin(t * 2.3 + l.lado) * 0.018; p.quadril += Math.sin(t * 2.3 + l.lado) * 0.006;

    // ---- marcha: passada sincronizada com o deslocamento ----
    if (v > 0.15 && (l.estado === 'livre' || l.estado === 'recuperacao')) {
      var corre = clamp((v - 1.9) / 1.2, 0, 1), anda = clamp(v / 1.9, 0, 1);
      var fi = (l.anim.passo || 0) * PI * 2, frente = l.anim.frente === undefined ? 1 : l.anim.frente;
      var lateral = 1 - Math.abs(frente);           // passo cruzado quando anda de lado
      var A = lerp(0.42, 0.85, corre) * anda * (1 - lateral * 0.4);
      var K = lerp(0.6, 1.45, corre) * anda;
      p.cf = A * Math.sin(fi); p.ct = -A * Math.sin(fi);
      p.jf = -K * Math.max(0, Math.cos(fi)) - 0.08; p.jt = -K * Math.max(0, -Math.cos(fi)) - 0.08;
      var bob = lerp(0.012, 0.035, corre) * anda;
      p.quadril = 0.02 + bob * Math.cos(2 * fi) + corre * 0.025;
      p.tronco = (frente < -0.3 ? -0.08 : lerp(0.06, 0.26, corre)) * anda;
      // braços balançam ao contrário das pernas; o da arma fica meio em guarda
      var Ab = lerp(0.3, 0.85, corre) * anda;
      p.bt = -Ab * Math.sin(fi) * 1.0 - 0.05; p.at = lerp(0.35, 1.45, corre);
      p.bf = lerp(0.55, 0.3, corre) + Ab * Math.sin(fi) * 0.5; p.af = lerp(1.05, 1.5, corre);
      p.cab = -p.tronco * 0.5;
    }

    // ---- ações ----
    var gesto = hab ? hab.ativacao : null;
    switch (l.estado) {
      case 'preparo':
        if (!a) break;
        if (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo')) {
          // antecipação: recua o braço, gira o tronco, abaixa
          p.bf = -2.3 * Math.min(1, prog * 1.4); p.af = -0.5; p.tronco = -0.18; p.quadril = 0.07;
          p.cf = 0.55; p.jf = -0.55; p.ct = -0.45; p.jt = -0.25; p.bt = 0.4; p.at = 0.6; p.rapido = true;
        } else if (a.tipo === 'canhao' || a.tipo === 'carregado') {
          p.bf = 1.5; p.af = 0.05; p.arma = 'canhao'; p.brilho = prog * (a.tipo === 'carregado' ? 1.7 : 1);
          p.tronco = -0.06 - (a.tipo === 'carregado' ? prog * 0.08 : 0); p.bt = 1.1; p.at = 0.6; // segura o braço com a outra mão
          p.cf = 0.4; p.jf = -0.25; p.ct = -0.4; p.jt = -0.2; p.quadril = 0.05;
        } else if (a.tipo === 'hab') {
          gestoAtivacao(p, gesto, prog, t);
          p.brilho = prog;
        }
        break;
      case 'ativo':
        if (a && a.tipo === 'hab') { // combo: três cortes alternando altura
          var c = (l.t / 0.15) % 1, n = Math.floor(l.t / 0.15);
          p.bf = (n % 2 ? 2.0 - c * 3.2 : -2.0 + c * 3.6); p.af = 0.1; p.tronco = 0.32; p.cf = 0.8; p.jf = -0.4; p.ct = -0.7; p.jt = -0.2; p.rapido = true; p.quadril = 0.06;
        } else { // golpe de espada: puxa para frente e passa do ponto
          p.bf = 1.0 + prog * 1.1; p.af = 0.05; p.tronco = 0.34; p.cf = 0.75; p.jf = -0.35; p.ct = -0.6; p.jt = -0.15; p.bt = -0.6; p.rapido = true; p.quadril = 0.06;
        }
        break;
      case 'canal':
        gestoAtivacao(p, gesto || 'maos_juntas', 1, t); p.brilho = 1; p.tronco -= 0.08;
        break;
      case 'reflexo':
        gestoAtivacao(p, gesto === 'cruzar_bracos' || !gesto ? 'cruzar_bracos' : gesto, 1, t); p.brilho = 1;
        break;
      case 'recuperacao':
        // follow-through: o corpo ainda inclinado, voltando devagar para a guarda
        if (a && (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo'))) { p.bf = 1.6 - prog * 1.0; p.af = 0.4; p.tronco = 0.2 * (1 - prog); p.quadril = 0.05; }
        else if (a && (a.tipo === 'canhao' || a.tipo === 'carregado')) { p.bf = 1.4 - prog * 0.6; p.af = -0.2 * (1 - prog); p.tronco = -0.12 * (1 - prog); p.arma = 'canhao'; }
        break;
      case 'esquiva':
        p.tronco = 0.55; p.cf = 1.0; p.jf = -1.3; p.ct = -0.8; p.jt = -1.0; p.bf = -0.4; p.af = 1.6; p.bt = -0.8; p.at = 1.4; p.quadril = 0.12; p.rapido = true;
        break;
      case 'atordoado':
        p.tronco = -0.35 + Math.sin(t * 28) * 0.05; p.cab = -0.35; p.bf = -0.5; p.af = 0.4; p.bt = -1.1; p.at = 0.3;
        p.cf = -0.15; p.jf = -0.5; p.ct = 0.2; p.jt = -0.4; p.quadril = 0.07; p.rapido = true;
        break;
      case 'caido': case 'levantando':
      case 'derrotado':
        var q = l.estado === 'caido' ? Math.min(1, l.t * 3) : l.estado === 'levantando' ? 1 - prog : Math.min(1, l.t * 2.4);
        p.cf = 1.2 * q; p.jf = -2.0 * q; p.ct = 0.9 * q; p.jt = -2.0 * q; p.quadril = 0.2 * q; p.tronco = 0.5 * q; p.cab = 0.6 * q; p.bf = 0.4; p.af = 0.2; p.bt = -0.2; p.at = 0.2;
        break;
      case 'vitoria':
        p.bf = -2.85; p.af = -0.25; p.bt = -0.5; p.at = 1.6; p.tronco = -0.1; p.cab = -0.2; p.brilho = 0.5 + 0.5 * Math.sin(t * 4);
        p.raizY = -Math.abs(Math.sin(t * 3.2)) * 0.03;
        break;
    }
    if (l.escudo) { p.bf = 1.3; p.af = -0.6; p.arma = 'escudo'; p.tronco = Math.min(p.tronco, 0.0); }
    // reação ao impacto: vira o corpo para longe de onde veio o golpe
    if (l.anim.dano > 0 && l.estado !== 'derrotado') {
      var f = l.anim.dano / 0.3, deFrente = Math.cos((l.anim.danoDe || 0) - l.face) > 0;
      var forca = (l.anim.danoForte ? 1.6 : 1) * f;
      p.tronco += (deFrente ? -0.45 : 0.4) * forca; p.cab += (deFrente ? -0.35 : 0.3) * forca;
      p.bt -= 0.6 * forca; p.raizX += (deFrente ? -0.04 : 0.04) * forca; p.rapido = true;
    }
    return p;
  }

  function gestoAtivacao(p, gesto, prog, t) {
    switch (gesto) {
      case 'braco_erguido': p.bf = -2.9; p.af = 0.05; p.bt = -0.3; p.at = 0.5; p.tronco = -0.1; p.cab = -0.25; p.arma = 'nada'; break;
      case 'apontar': p.bf = 1.55; p.af = 0; p.bt = -0.4; p.at = 0.4; p.tronco = 0.05; p.arma = 'nada'; break;
      case 'maos_juntas': p.bf = 1.15; p.af = 0.55; p.bt = 1.2; p.at = 0.55; p.tronco = -0.05; p.arma = 'nada'; p.maoT = true; break;
      case 'giro': p.giro = true; p.bf = 1.6; p.af = 0; p.bt = -1.6; p.at = 0; p.tronco = 0.1; break;
      case 'agachar': p.quadril = 0.17; p.cf = 1.2; p.jf = -1.9; p.ct = 0.2; p.jt = -1.7; p.bf = 0.6 + prog * 0.4; p.af = 0.6; p.tronco = 0.5; p.arma = 'nada'; break;
      case 'cruzar_bracos': p.bf = 0.95; p.af = 1.85; p.bt = 0.95; p.at = 1.85; p.tronco = -0.08; p.arma = 'nada'; p.maoT = true; break;
      case 'investida': p.tronco = 0.5; p.cf = 0.85; p.jf = -0.6; p.ct = -0.75; p.jt = -0.1; p.bf = -0.7; p.af = 0.4; p.bt = 0.6; p.at = 0.5; p.quadril = 0.08; break;
      case 'salto': p.raizY = -Math.sin(prog * PI) * 0.22; p.cf = 0.9; p.jf = -1.6; p.ct = 0.4; p.jt = -1.5; p.bf = -2.4; p.af = 0.2; p.bt = -2.2; p.at = 0.2; break;
      default: p.bf = 1.2; p.af = 0.2; p.arma = 'nada';
    }
  }

  // ---------------- desenho ----------------
  function membro(ctx, x, y, a1, l1, a2, l2, w1, w2, cor, borda) {
    var kx = x + Math.sin(a1) * l1, ky = y + Math.cos(a1) * l1;
    var ex = kx + Math.sin(a1 + a2) * l2, ey = ky + Math.cos(a1 + a2) * l2;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = borda; ctx.lineWidth = w1 + 3;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.lineWidth = w2 + 3; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = cor; ctx.lineWidth = w1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.stroke();
    ctx.lineWidth = w2; ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(ex, ey); ctx.stroke();
    return { kx: kx, ky: ky, ex: ex, ey: ey, ang: a1 + a2 };
  }
  function poli(ctx, pts, fill, stroke, lw) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function circ(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(0.5, r), 0, PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }

  function desenhar(ctx, l, sx, sy, TW, vis, op) {
    var ap = vis.ap, an = op.anim, dt = op.dt || 0.016, t = op.relogio || 0;
    var habAtiva = l.acao && l.acao.tipo === 'hab' && vis.habs ? vis.habs[l.acao.slot] : null;
    var alvo = poseAlvo(l, t, ap, habAtiva);
    // mistura: golpes e reações são rápidos, a volta para a guarda é suave
    var taxa = alvo.rapido ? 30 : (l.estado === 'recuperacao' ? 9 : 15);
    var k = 1 - Math.exp(-taxa * dt), P = an.pose;
    CHAVES.forEach(function (c) { P[c] += ((alvo[c] || 0) - P[c]) * k; });
    // virada: o corpo "gira" estreitando antes de inverter o lado
    var alvoVira = op.espelho ? -1 : 1;
    an.vira += (alvoVira - an.vira) * Math.min(1, dt * 11);
    if (alvo.giro) an.giro += dt * 22; else an.giro = 0;
    // molas de cabelo e capa (inércia ao andar/parar)
    var vx = an.px === null ? 0 : (sx - an.px) / Math.max(dt, 1e-3);
    an.px = sx; an.py = sy;
    var velLocal = clamp(vx * (an.vira >= 0 ? 1 : -1) / (TW * 4), -1.5, 1.5);
    var alvoCabelo = -velLocal * 0.6 - P.tronco * 0.5, alvoCapa = -velLocal * 0.9 - (l.anim.vel || 0) * 0.12 + Math.sin(t * 3.1 + l.lado) * 0.05;
    an.cabeloV += (alvoCabelo - an.cabelo) * 90 * dt; an.cabeloV *= Math.exp(-9 * dt); an.cabelo += an.cabeloV * dt;
    an.capaV += (alvoCapa - an.capa) * 60 * dt; an.capaV *= Math.exp(-7 * dt); an.capa += an.capaV * dt;

    var escAlt = { baixa: 0.88, media: 1, alta: 1.12 }[ap.altura] || 1;
    var larg = { leve: 0.88, medio: 1.05, pesado: 1.45 }[ap.porte] || 1;
    var h = TW * 1.6 * escAlt;
    var C = ap.cores, prim = C.primaria, sec = C.secundaria, det = C.detalhe, bri = C.brilho, pele = ap.pele;
    var contorno = 'rgba(4,6,14,0.85)';
    var lw = h * 0.105 * larg;

    ctx.save();
    ctx.globalAlpha = op.alpha === undefined ? 1 : op.alpha;
    ctx.translate(sx, sy);
    var sxv = an.vira;
    if (an.giro) sxv = Math.cos(an.giro);
    var mag = Math.max(0.18, Math.abs(sxv)) * (sxv < 0 ? -1 : 1);
    if (l.estado === 'derrotado' || l.estado === 'caido' || l.estado === 'levantando') {
      var q = l.estado === 'caido' ? Math.min(1, l.t * 3) : l.estado === 'levantando' ? 1 - Math.min(1, l.t / (l.dur || 1)) : Math.min(1, l.t * 2.4);
      ctx.rotate((mag < 0 ? -1 : 1) * q * 1.35); ctx.translate(0, q * h * 0.15);
    }
    ctx.scale(mag, 1);
    ctx.translate(P.raizX * h, P.raizY * h);

    var quadrilY = -h * (0.47 - P.quadril);
    var coxa = h * 0.22, canela = h * 0.23;
    var ombroY = quadrilY - h * 0.29;
    var tw = h * 0.25 * larg; // largura do tronco
    var capa = ap.capa, temCapa = capa === 'curta' || capa === 'longa';
    var acc = ap.acessorios || [];

    // ---- atrás do corpo ----
    ctx.save(); ctx.translate(0, quadrilY); ctx.rotate(P.tronco); ctx.translate(0, -quadrilY);
    if (acc.indexOf('asas') >= 0) {
      var ab = Math.sin(t * 4) * 0.08;
      poli(ctx, [[-tw * 0.2, ombroY + h * 0.05], [-tw * 2.2, ombroY - h * (0.25 + ab)], [-tw * 1.9, ombroY + h * 0.05], [-tw * 1.6, ombroY + h * 0.25]], rgba(bri, 0.55), claro(bri, 0.3), 2);
    }
    if (temCapa) {
      var comp = capa === 'longa' ? h * 0.62 : h * 0.34, ang = an.capa;
      var bx = -tw * 0.45 + Math.sin(ang) * comp * 0.9, by = ombroY + Math.cos(ang) * comp;
      poli(ctx, [[-tw * 0.1, ombroY], [-tw * 0.55, ombroY + h * 0.02], [bx - tw * 0.4, by], [bx + tw * 0.3, by + h * 0.02]], escuro(sec, 0.15), contorno, 2);
      ctx.strokeStyle = rgba(det, 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(bx - tw * 0.4, by); ctx.lineTo(bx + tw * 0.3, by + h * 0.02); ctx.stroke();
    }
    if (acc.indexOf('mochila') >= 0) poli(ctx, [[-tw * 0.45, ombroY + h * 0.02], [-tw * 0.95, ombroY + h * 0.04], [-tw * 0.95, ombroY + h * 0.2], [-tw * 0.45, ombroY + h * 0.2]], escuro(sec, 0.2), contorno, 2);
    ctx.restore();
    if (acc.indexOf('cauda') >= 0) {
      var ca = an.capa * 0.6 + Math.sin(t * 3) * 0.15;
      ctx.strokeStyle = contorno; ctx.lineWidth = lw * 0.9 + 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-tw * 0.4, quadrilY); ctx.quadraticCurveTo(-tw * 1.4, quadrilY + h * 0.05, -tw * 1.7 + ca * h * 0.2, quadrilY - h * 0.15); ctx.stroke();
      ctx.strokeStyle = sec; ctx.lineWidth = lw * 0.9; ctx.stroke();
    }

    // ---- braço e perna de trás (mais escuros) ----
    ctx.save(); ctx.translate(0, quadrilY); ctx.rotate(P.tronco); ctx.translate(0, -quadrilY);
    var bT = membro(ctx, -tw * 0.2, ombroY + h * 0.03, P.bt, h * 0.16, P.at, h * 0.15, lw * 0.85, lw * 0.75, escuro(sec, 0.35), contorno);
    mao(ctx, bT.ex, bT.ey, lw * 0.75, ap.bracos, escuro(prim, 0.2), contorno, bT.ang);
    if (ap.arma.lamina === 'dupla' && (alvo.arma === 'espada')) lamina(ctx, bT.ex, bT.ey, bT.ang, h * 0.8, 'reta', det, bri, lw);
    ctx.restore();
    var pT = membro(ctx, -tw * 0.18, quadrilY, P.ct, coxa, P.jt, canela, lw * 1.15, lw * 0.95, escuro(prim, 0.35), contorno);
    pe(ctx, pT, ap.pernas, escuro(sec, 0.3), contorno, lw, h);

    // ---- tronco ----
    ctx.save(); ctx.translate(0, quadrilY); ctx.rotate(P.tronco); ctx.translate(0, -quadrilY);
    tronco(ctx, ap, tw, quadrilY, ombroY, h, lw, prim, sec, det, bri, contorno, alvo.brilho, t, an);
    ctx.restore();

    // ---- perna da frente ----
    var pF = membro(ctx, tw * 0.15, quadrilY, P.cf, coxa, P.jf, canela, lw * 1.2, lw, prim, contorno);
    pe(ctx, pF, ap.pernas, sec, contorno, lw, h);
    if (ap.pernas === 'grevas') { ctx.strokeStyle = det; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pF.kx, pF.ky); ctx.lineTo(lerp(pF.kx, pF.ex, 0.6), lerp(pF.ky, pF.ey, 0.6)); ctx.stroke(); }
    // saia por cima da coxa
    if (ap.cintura === 'saia' || ap.torso === 'manto') {
      ctx.save(); ctx.translate(0, quadrilY); ctx.rotate(P.tronco * 0.5);
      var abre = Math.max(Math.abs(P.cf - P.ct) * 0.5, 0.25), sl = ap.torso === 'manto' ? h * 0.3 : h * 0.17;
      poli(ctx, [[-tw * 0.5, -h * 0.02], [tw * 0.5, -h * 0.02], [tw * 0.5 + Math.sin(abre) * sl, sl], [-tw * 0.5 - Math.sin(abre) * sl * 0.7 + an.capa * h * 0.05, sl]], ap.torso === 'manto' ? sec : escuro(sec, 0.1), contorno, 2);
      ctx.strokeStyle = rgba(det, 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-tw * 0.5 - Math.sin(abre) * sl * 0.7, sl); ctx.lineTo(tw * 0.5 + Math.sin(abre) * sl, sl); ctx.stroke();
      ctx.restore();
    }

    // ---- cabeça ----
    ctx.save(); ctx.translate(0, quadrilY); ctx.rotate(P.tronco); ctx.translate(0, -quadrilY);
    var hx = tw * 0.08, hy = ombroY - h * 0.11;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(P.cab - P.tronco * 0.4);
    cabeca(ctx, ap, h, op.costas, an, t, contorno, l);
    ctx.restore();
    // cachecol
    if (capa === 'cachecol') {
      poli(ctx, [[-tw * 0.4, ombroY - h * 0.02], [tw * 0.45, ombroY - h * 0.02], [tw * 0.45, ombroY + h * 0.04], [-tw * 0.4, ombroY + h * 0.04]], det, contorno, 2);
      var ang2 = an.capa * 1.2 - 0.2;
      ctx.strokeStyle = det; ctx.lineWidth = h * 0.045; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(-tw * 0.35, ombroY + h * 0.01); ctx.quadraticCurveTo(-tw * 0.9, ombroY + h * 0.02, -tw * 0.5 + Math.sin(ang2) * h * 0.35, ombroY + Math.cos(ang2) * h * 0.2); ctx.stroke();
    }
    // ombreira da frente
    ombreira(ctx, ap.ombros, tw * 0.42, ombroY + h * 0.02, lw, h, sec, det, contorno);
    // braço da frente + arma
    var bF = membro(ctx, tw * 0.3, ombroY + h * 0.035, P.bf, h * 0.16, P.af, h * 0.15, lw * 0.95, lw * 0.85, claro(sec, 0.1), contorno);
    if (ap.bracos === 'manoplas') { ctx.strokeStyle = prim; ctx.lineWidth = lw * 1.25; ctx.beginPath(); ctx.moveTo(lerp(bF.kx, bF.ex, 0.25), lerp(bF.ky, bF.ey, 0.25)); ctx.lineTo(lerp(bF.kx, bF.ex, 0.85), lerp(bF.ky, bF.ey, 0.85)); ctx.stroke(); }
    if (alvo.arma === 'espada') lamina(ctx, bF.ex, bF.ey, bF.ang, h * 0.95, ap.arma.lamina, det, bri, lw);
    else if (alvo.arma === 'canhao') canhao(ctx, bF.ex, bF.ey, bF.ang, h, ap.arma.canhao, prim, sec, det, bri, alvo.brilho, contorno, lw);
    mao(ctx, bF.ex, bF.ey, lw * 0.85, ap.bracos, prim, contorno, bF.ang);
    if (alvo.brilho > 0 && (alvo.arma === 'nada' || alvo.arma === 'espada' && l.estado !== 'preparo')) {
      var cor = habAtiva && habAtiva.efeito && habAtiva.efeito.cor ? habAtiva.efeito.cor : bri;
      var g = ctx.createRadialGradient(bF.ex, bF.ey, 0, bF.ex, bF.ey, lw * 2.6);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, cor); g.addColorStop(1, rgba(cor, 0));
      ctx.fillStyle = g; ctx.globalAlpha *= 0.5 + 0.5 * alvo.brilho; ctx.beginPath(); ctx.arc(bF.ex, bF.ey, lw * 2.6, 0, PI * 2); ctx.fill();
      if (alvo.maoT) { ctx.beginPath(); ctx.arc(bT.ex, bT.ey, lw * 2, 0, PI * 2); ctx.fill(); }
    }
    ctx.restore();
    ctx.restore();
  }

  function pe(ctx, p, tipo, cor, contorno, lw, h) {
    var a = p.ang + PI / 2; // direção do pé (para frente)
    var len = h * (tipo === 'digitigradas' ? 0.08 : 0.075);
    var fx = p.ex + Math.sin(a) * len, fy = p.ey + Math.cos(a) * len * 0.3;
    ctx.lineCap = 'round';
    ctx.strokeStyle = contorno; ctx.lineWidth = lw * (tipo === 'botas' ? 1.25 : 1.05) + 3;
    ctx.beginPath(); ctx.moveTo(p.ex - Math.sin(a) * len * 0.25, p.ey); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = cor; ctx.lineWidth = lw * (tipo === 'botas' ? 1.25 : 1.05);
    ctx.stroke();
    if (tipo === 'digitigradas') { ctx.strokeStyle = cor; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + 4, fy + 2); ctx.stroke(); }
  }

  function mao(ctx, x, y, r, tipo, cor, contorno, ang) {
    if (tipo === 'manoplas') { circ(ctx, x, y, r * 0.95, cor, contorno, 2); return; }
    circ(ctx, x, y, r * 0.6, cor, contorno, 2);
    if (tipo === 'garras') {
      ctx.strokeStyle = '#f2f2f2'; ctx.lineWidth = 1.5;
      for (var i = -1; i <= 1; i++) { var a = ang + i * 0.35; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.sin(a) * r * 1.6, y + Math.cos(a) * r * 1.6); ctx.stroke(); }
    }
  }

  function lamina(ctx, x, y, ang, h, tipo, det, bri, lw) {
    var dx = Math.sin(ang), dy = Math.cos(ang), px = -dy, py = dx;
    var L = h * (tipo === 'lanca' ? 0.62 : tipo === 'larga' ? 0.4 : 0.44);
    ctx.save();
    ctx.shadowColor = bri; ctx.shadowBlur = 12;
    if (tipo === 'larga') {
      poli(ctx, [[x + px * lw * 0.15, y + py * lw * 0.15], [x + dx * L + px * lw * 0.55, y + dy * L + py * lw * 0.55], [x + dx * L * 1.1, y + dy * L * 1.1], [x + dx * L - px * lw * 0.35, y + dy * L - py * lw * 0.35], [x - px * lw * 0.15, y - py * lw * 0.15]], rgba(bri, 0.85), claro(bri, 0.6), 1.5);
    } else if (tipo === 'curva') {
      ctx.strokeStyle = claro(bri, 0.5); ctx.lineWidth = lw * 0.42; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + dx * L * 0.6 + px * L * 0.18, y + dy * L * 0.6 + py * L * 0.18, x + dx * L + px * L * 0.08, y + dy * L + py * L * 0.08); ctx.stroke();
    } else if (tipo === 'lanca') {
      ctx.strokeStyle = det; ctx.lineWidth = lw * 0.25; ctx.beginPath(); ctx.moveTo(x - dx * L * 0.35, y - dy * L * 0.35); ctx.lineTo(x + dx * L, y + dy * L); ctx.stroke();
      poli(ctx, [[x + dx * L + px * lw * 0.3, y + dy * L + py * lw * 0.3], [x + dx * (L + h * 0.12), y + dy * (L + h * 0.12)], [x + dx * L - px * lw * 0.3, y + dy * L - py * lw * 0.3]], claro(bri, 0.4), null);
    } else {
      ctx.strokeStyle = claro(bri, 0.5); ctx.lineWidth = lw * 0.36; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx * L, y + dy * L); ctx.stroke();
    }
    ctx.restore();
    // guarda
    ctx.strokeStyle = det; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + px * lw * 0.5, y + py * lw * 0.5); ctx.lineTo(x - px * lw * 0.5, y - py * lw * 0.5); ctx.stroke();
  }

  function canhao(ctx, x, y, ang, h, tipo, prim, sec, det, bri, brilho, contorno, lw) {
    var dx = Math.sin(ang), dy = Math.cos(ang), L = h * (tipo === 'longo' ? 0.24 : tipo === 'compacto' ? 0.12 : 0.08);
    var bx = x + dx * L, by = y + dy * L;
    if (tipo === 'orbe') { bx = x + dx * h * 0.12; by = y + dy * h * 0.12 - h * 0.04; circ(ctx, bx, by, lw * 0.7, rgba(bri, 0.6), claro(bri, 0.5), 2); }
    else if (tipo === 'luva') { circ(ctx, x, y, lw * 0.9, sec, det, 2.5); }
    else {
      ctx.strokeStyle = contorno; ctx.lineWidth = lw * 1.25 + 3; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x - dx * h * 0.05, y - dy * h * 0.05); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = sec; ctx.lineWidth = lw * 1.25; ctx.stroke();
      ctx.strokeStyle = det; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.stroke();
    }
    if (brilho > 0) {
      var r = lw * (0.5 + brilho * 1.0);
      var g = ctx.createRadialGradient(bx, by, 0, bx, by, r * 2.4);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, bri); g.addColorStop(1, rgba(bri, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, r * 2.4, 0, PI * 2); ctx.fill();
    }
  }

  function ombreira(ctx, tipo, x, y, lw, h, sec, det, contorno) {
    if (tipo === 'nenhum') return;
    if (tipo === 'leves') { ctx.beginPath(); ctx.ellipse(x, y, lw * 0.75, lw * 0.5, -0.2, 0, PI * 2); ctx.fillStyle = sec; ctx.fill(); ctx.strokeStyle = contorno; ctx.lineWidth = 2; ctx.stroke(); return; }
    if (tipo === 'pesados') {
      ctx.beginPath(); ctx.ellipse(x, y - lw * 0.1, lw * 1.35, lw * 0.95, -0.25, 0, PI * 2); ctx.fillStyle = sec; ctx.fill(); ctx.strokeStyle = contorno; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = det; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y - lw * 0.1, lw * 1.0, lw * 0.6, -0.25, PI * 1.1, PI * 1.9); ctx.stroke(); return;
    }
    // espinhos
    poli(ctx, [[x - lw, y + lw * 0.3], [x - lw * 0.6, y - lw * 1.3], [x - lw * 0.1, y - lw * 0.4], [x + lw * 0.4, y - lw * 1.5], [x + lw * 0.7, y - lw * 0.2], [x + lw * 1.4, y - lw * 0.8], [x + lw, y + lw * 0.4]], sec, contorno, 2);
    ctx.strokeStyle = det; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - lw * 0.8, y + lw * 0.2); ctx.lineTo(x + lw * 0.9, y + lw * 0.3); ctx.stroke();
  }

  function tronco(ctx, ap, tw, qy, oy, h, lw, prim, sec, det, bri, contorno, brilho, t, an) {
    var tipo = ap.torso;
    var topo = oy + h * 0.005, larguraOmbro = tw * (tipo === 'armadura' ? 0.62 : 0.55), larguraCint = tw * (tipo === 'armadura' ? 0.48 : 0.42);
    var corpo = tipo === 'jaqueta' ? sec : prim;
    poli(ctx, [[-larguraCint, qy], [larguraCint, qy], [larguraOmbro, topo + h * 0.03], [tw * 0.1, topo - h * 0.01], [-larguraOmbro * 0.9, topo + h * 0.03]], corpo, contorno, 2.5);
    switch (tipo) {
      case 'armadura':
        poli(ctx, [[-tw * 0.32, topo + h * 0.05], [tw * 0.52, topo + h * 0.05], [tw * 0.3, topo + h * 0.17], [-tw * 0.2, topo + h * 0.17]], claro(prim, 0.18), contorno, 1.5);
        ctx.strokeStyle = escuro(prim, 0.3); ctx.lineWidth = 2;
        for (var i = 0; i < 3; i++) { var y = topo + h * (0.2 + i * 0.03); ctx.beginPath(); ctx.moveTo(-tw * 0.35, y); ctx.lineTo(tw * 0.4, y); ctx.stroke(); }
        break;
      case 'jaqueta':
        poli(ctx, [[-tw * 0.05, topo + h * 0.01], [tw * 0.25, topo + h * 0.01], [tw * 0.12, topo + h * 0.25], [-tw * 0.02, topo + h * 0.25]], prim, null); // camisa por baixo
        ctx.strokeStyle = claro(sec, 0.3); ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(-tw * 0.05, topo); ctx.lineTo(tw * 0.02, topo + h * 0.09); ctx.moveTo(tw * 0.25, topo); ctx.lineTo(tw * 0.16, topo + h * 0.09); ctx.stroke();
        break;
      case 'manto':
        ctx.strokeStyle = det; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-tw * 0.3, topo + h * 0.02); ctx.lineTo(tw * 0.2, qy); ctx.stroke();
        break;
      case 'colete':
        poli(ctx, [[-tw * 0.3, topo + h * 0.02], [tw * 0.5, topo + h * 0.02], [tw * 0.42, qy - h * 0.04], [-tw * 0.28, qy - h * 0.04]], sec, contorno, 1.5);
        circ(ctx, tw * 0.1, topo + h * 0.12, 2, det); circ(ctx, tw * 0.1, topo + h * 0.18, 2, det);
        break;
      case 'traje':
        ctx.strokeStyle = det; ctx.lineWidth = 2; ctx.shadowColor = bri; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.moveTo(-tw * 0.25, topo + h * 0.03); ctx.lineTo(tw * 0.05, topo + h * 0.12); ctx.lineTo(tw * 0.05, qy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(tw * 0.45, topo + h * 0.04); ctx.lineTo(tw * 0.15, topo + h * 0.14); ctx.stroke(); ctx.shadowBlur = 0;
        break;
    }
    // núcleo de energia (marca do padrão NEXO)
    ctx.save(); ctx.shadowColor = bri; ctx.shadowBlur = 8 + brilho * 14;
    circ(ctx, tw * 0.15, topo + h * 0.09, lw * 0.28 + brilho * 2, bri); ctx.restore();
    // cintura
    if (ap.cintura === 'cinto' || ap.cintura === 'faixa') {
      poli(ctx, [[-larguraCint * 1.02, qy - h * 0.035], [larguraCint * 1.02, qy - h * 0.035], [larguraCint * 1.02, qy], [-larguraCint * 1.02, qy]], ap.cintura === 'faixa' ? det : escuro(sec, 0.2), contorno, 1.5);
      if (ap.cintura === 'faixa') {
        var a = an.capa * 0.8 - 0.1;
        ctx.strokeStyle = det; ctx.lineWidth = h * 0.03; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(-larguraCint, qy - h * 0.015); ctx.lineTo(-larguraCint + Math.sin(a) * h * 0.18, qy + Math.cos(a) * h * 0.14); ctx.stroke();
      } else circ(ctx, tw * 0.05, qy - h * 0.018, h * 0.016, det);
    }
  }

  function cabeca(ctx, ap, h, costas, an, t, contorno, l) {
    var r = h * 0.1 * ({ pesado: 1.05 }[ap.porte] || 1);
    var tipo = ap.cabeca, pele = ap.pele, C = ap.cores, acc = ap.acessorios || [];
    var cabeloAng = an.cabelo, corCab = ap.cor_cabelo;
    var temCabelo = (tipo === 'humana' || tipo === 'animal') && ap.cabelo !== 'nenhum';
    // cabelo que cai atrás da cabeça
    if (temCabelo && (ap.cabelo === 'longo' || ap.cabelo === 'trancas' || ap.cabelo === 'rabo')) {
      ctx.save(); ctx.rotate(cabeloAng * 0.8);
      if (ap.cabelo === 'longo') poli(ctx, [[-r * 0.9, -r * 0.5], [r * 0.2, -r * 0.9], [-r * 0.2, r * 2.6], [-r * 1.3, r * 2.3]], corCab, contorno, 2);
      else if (ap.cabelo === 'rabo') { ctx.strokeStyle = contorno; ctx.lineWidth = r * 0.75 + 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.6); ctx.quadraticCurveTo(-r * 2.0, -r * 0.4, -r * 1.9, r * 1.6); ctx.stroke(); ctx.strokeStyle = corCab; ctx.lineWidth = r * 0.75; ctx.stroke(); }
      else { [-0.6, 0.1].forEach(function (o) { ctx.strokeStyle = contorno; ctx.lineWidth = r * 0.45 + 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-r * 0.6 + o * r, 0); ctx.lineTo(-r * 0.9 + o * r, r * 2.2); ctx.stroke(); ctx.strokeStyle = corCab; ctx.lineWidth = r * 0.45; ctx.stroke(); }); }
      ctx.restore();
    }
    if (acc.indexOf('aureola') >= 0) { ctx.save(); ctx.shadowColor = C.brilho; ctx.shadowBlur = 12; ctx.strokeStyle = claro(C.brilho, 0.4); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, -r * 1.75 + Math.sin(t * 2) * 1.5, r * 0.85, r * 0.28, 0, 0, PI * 2); ctx.stroke(); ctx.restore(); }
    if (acc.indexOf('orelhas') >= 0 || tipo === 'animal') {
      poli(ctx, [[-r * 0.7, -r * 0.6], [-r * 0.5, -r * 1.75], [-r * 0.05, -r * 0.85]], tipo === 'animal' ? pele : C.secundaria, contorno, 2);
      poli(ctx, [[r * 0.1, -r * 0.85], [r * 0.45, -r * 1.75], [r * 0.7, -r * 0.55]], tipo === 'animal' ? pele : C.secundaria, contorno, 2);
    }
    // crânio / capacete
    if (tipo === 'robotica') {
      poli(ctx, [[-r * 0.9, -r * 0.95], [r * 0.95, -r * 0.95], [r * 1.05, r * 0.6], [r * 0.4, r * 1.05], [-r * 0.9, r * 0.9]], C.primaria, contorno, 2.5);
      ctx.strokeStyle = C.secundaria; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.2); ctx.lineTo(r * 0.2, -r * 0.2); ctx.stroke();
    } else if (tipo === 'capacete') {
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.02, r * 1.08, 0, 0, PI * 2); ctx.fillStyle = C.primaria; ctx.fill(); ctx.strokeStyle = contorno; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = C.secundaria; ctx.fillRect(-r * 1.02, -r * 0.35, r * 0.6, r * 0.55);
    } else {
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.92, r * 1.02, 0, 0, PI * 2); ctx.fillStyle = pele; ctx.fill(); ctx.strokeStyle = contorno; ctx.lineWidth = 2.5; ctx.stroke();
      if (tipo === 'animal') { poli(ctx, [[r * 0.35, -r * 0.05], [r * 1.45, r * 0.25], [r * 0.4, r * 0.65]], pele, contorno, 2); circ(ctx, r * 1.38, r * 0.25, r * 0.12, '#1b1b24'); }
    }
    // rosto
    if (!costas) {
      var olho = ap.olhos;
      ctx.save(); ctx.shadowColor = olho; ctx.shadowBlur = 6;
      if (ap.rosto === 'visor') { ctx.fillStyle = claro(olho, 0.2); ctx.fillRect(-r * 0.15, -r * 0.35, r * 1.1, r * 0.32); }
      else if (ap.rosto === 'monocular') { circ(ctx, r * 0.4, -r * 0.1, r * 0.36, '#0b1024', contorno, 2); circ(ctx, r * 0.45, -r * 0.1, r * 0.2, claro(olho, 0.3)); }
      else if (ap.rosto === 'mascara') {
        ctx.shadowBlur = 0; poli(ctx, [[-r * 0.1, r * 0.05], [r * 0.95, r * 0.0], [r * 0.85, r * 0.75], [r * 0.1, r * 0.85]], C.secundaria, contorno, 2);
        ctx.shadowBlur = 6; ctx.fillStyle = olho; ctx.fillRect(r * 0.35, -r * 0.3, r * 0.4, r * 0.16);
      } else {
        ctx.fillStyle = olho; ctx.beginPath(); ctx.ellipse(r * 0.48, -r * 0.18, r * 0.14, r * 0.2, 0, 0, PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.strokeStyle = escuro(corCab || '#222222', 0.2); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(r * 0.28, -r * 0.48); ctx.lineTo(r * 0.75, -r * 0.42); ctx.stroke();
        if (tipo === 'humana') { ctx.strokeStyle = escuro(pele, 0.35); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(r * 0.55, r * 0.45); ctx.lineTo(r * 0.8, r * 0.42); ctx.stroke(); }
      }
      ctx.restore();
    }
    // cabelo por cima
    if (temCabelo) {
      ctx.save(); ctx.rotate(cabeloAng * 0.25);
      switch (ap.cabelo) {
        case 'curto': case 'longo': case 'trancas': case 'rabo': case 'coque':
          poli(ctx, [[-r * 1.0, r * 0.1], [-r * 0.95, -r * 0.8], [-r * 0.2, -r * 1.15], [r * 0.7, -r * 0.95], [r * 1.0, -r * 0.35], [r * 0.45, -r * 0.55], [-r * 0.2, -r * 0.45], [-r * 0.55, r * 0.15]], corCab, contorno, 2);
          if (ap.cabelo === 'coque') circ(ctx, -r * 0.55, -r * 1.15, r * 0.42, corCab, contorno, 2);
          break;
        case 'espetado':
          poli(ctx, [[-r * 1.0, r * 0.0], [-r * 1.5, -r * 0.6], [-r * 0.8, -r * 0.8], [-r * 1.0, -r * 1.6], [-r * 0.2, -r * 1.05], [r * 0.1, -r * 1.8], [r * 0.5, -r * 1.0], [r * 1.25, -r * 1.2], [r * 0.9, -r * 0.4], [r * 0.3, -r * 0.55], [-r * 0.5, -r * 0.3]], corCab, contorno, 2);
          break;
        case 'moicano':
          poli(ctx, [[-r * 0.8, -r * 0.5], [-r * 0.9, -r * 1.5], [-r * 0.3, -r * 1.25], [-r * 0.1, -r * 1.9], [r * 0.3, -r * 1.2], [r * 0.7, -r * 1.55], [r * 0.6, -r * 0.8]], corCab, contorno, 2);
          break;
      }
      ctx.restore();
    }
    // acessórios da cabeça
    ctx.lineCap = 'round';
    if (acc.indexOf('chifres') >= 0) {
      ctx.strokeStyle = contorno; ctx.lineWidth = r * 0.32 + 3;
      ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.8); ctx.quadraticCurveTo(-r * 1.4, -r * 1.3, -r * 0.9, -r * 2.0); ctx.moveTo(r * 0.3, -r * 0.85); ctx.quadraticCurveTo(r * 1.1, -r * 1.4, r * 0.8, -r * 2.05); ctx.stroke();
      ctx.strokeStyle = '#efe6d2'; ctx.lineWidth = r * 0.32; ctx.stroke();
    }
    if (acc.indexOf('antenas') >= 0) {
      ctx.strokeStyle = C.detalhe; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-r * 0.2, -r * 0.9); ctx.lineTo(-r * 0.6 + Math.sin(t * 5) * 2, -r * 2.0); ctx.moveTo(r * 0.3, -r * 0.9); ctx.lineTo(r * 0.6 + Math.sin(t * 5 + 1) * 2, -r * 1.9); ctx.stroke();
      circ(ctx, -r * 0.6 + Math.sin(t * 5) * 2, -r * 2.0, 2.5, C.brilho); circ(ctx, r * 0.6 + Math.sin(t * 5 + 1) * 2, -r * 1.9, 2.5, C.brilho);
    }
    if (acc.indexOf('crista') >= 0) poli(ctx, [[-r * 0.9, -r * 0.55], [-r * 0.4, -r * 1.7], [r * 0.0, -r * 0.95], [r * 0.4, -r * 1.35], [r * 0.45, -r * 0.75]], C.detalhe, contorno, 2);
    if (acc.indexOf('coroa') >= 0) poli(ctx, [[-r * 0.7, -r * 0.85], [-r * 0.7, -r * 1.35], [-r * 0.35, -r * 1.05], [0, -r * 1.45], [r * 0.35, -r * 1.05], [r * 0.7, -r * 1.35], [r * 0.7, -r * 0.85]], '#ffd24d', contorno, 2);
    if (acc.indexOf('oculos') >= 0) { ctx.fillStyle = C.secundaria; ctx.fillRect(-r * 1.0, -r * 0.42, r * 1.9, r * 0.2); circ(ctx, r * 0.55, -r * 0.3, r * 0.26, rgba(C.brilho, 0.8), contorno, 2); }
    if (acc.indexOf('bandana') >= 0) {
      ctx.fillStyle = C.detalhe; ctx.fillRect(-r * 1.0, -r * 0.7, r * 1.95, r * 0.24);
      var a = an.capa - 0.3; ctx.strokeStyle = C.detalhe; ctx.lineWidth = r * 0.2;
      ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.58); ctx.lineTo(-r * 0.95 + Math.sin(a) * r * 1.6, -r * 0.58 + Math.cos(a) * r * 0.9); ctx.stroke();
    }
  }

  // Retrato do personagem parado, para quem não enviou imagem
  function retrato(vis, tamanho) {
    var c = document.createElement('canvas'); c.width = c.height = tamanho || 512;
    var ctx = c.getContext('2d'), T = c.width / 2.1;
    var l = { lado: 0, face: 0, estado: 'livre', t: 0, dur: 1, acao: null, escudo: false, anim: { vel: 0, passo: 0, dano: 0 } };
    var an = novoAnim();
    for (var i = 0; i < 40; i++) desenhar(document.createElement('canvas').getContext('2d'), l, 0, 0, T, vis, { anim: an, dt: 0.05, relogio: 0 });
    desenhar(ctx, l, c.width / 2, c.height * 0.95, T, vis, { anim: an, dt: 0.05, relogio: 0 });
    return c;
  }

  // Ícone de habilidade gerado a partir da forma do efeito (quando o criador não enviou imagem)
  function icone(forma, cor, cor2, tipo) {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'); g.translate(128, 128);
    var fundo = g.createRadialGradient(0, 0, 10, 0, 0, 120); fundo.addColorStop(0, rgba(cor, 0.35)); fundo.addColorStop(1, rgba(cor, 0));
    g.fillStyle = fundo; g.fillRect(-128, -128, 256, 256);
    g.shadowColor = cor; g.shadowBlur = 22; g.fillStyle = cor; g.strokeStyle = cor2; g.lineWidth = 8; g.lineJoin = 'round'; g.lineCap = 'round';
    function forma1(x, y, s, r) {
      g.save(); g.translate(x, y); g.rotate(r || 0);
      switch (forma) {
        case 'petalas': case 'penas': g.beginPath(); g.ellipse(0, 0, s * (forma === 'penas' ? 1.5 : 1), s * 0.45, 0, 0, PI * 2); g.fill(); break;
        case 'estrelas': g.beginPath(); for (var k = 0; k < 10; k++) { var rr = k % 2 ? s * 0.42 : s, a = k * PI / 5 - PI / 2; g[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); break;
        case 'cristais': g.beginPath(); g.moveTo(0, -s * 1.2); g.lineTo(s * 0.5, 0); g.lineTo(0, s * 1.2); g.lineTo(-s * 0.5, 0); g.closePath(); g.fill(); break;
        case 'raios': g.beginPath(); g.moveTo(-s * 0.3, -s); g.lineTo(s * 0.4, -s * 0.1); g.lineTo(-s * 0.1, 0); g.lineTo(s * 0.3, s); g.stroke(); break;
        case 'chamas': g.beginPath(); g.moveTo(0, -s * 1.2); g.quadraticCurveTo(s, 0, 0, s); g.quadraticCurveTo(-s, 0, 0, -s * 1.2); g.fill(); break;
        case 'agua': g.beginPath(); g.moveTo(0, -s * 1.1); g.quadraticCurveTo(s * 0.9, s * 0.2, 0, s); g.quadraticCurveTo(-s * 0.9, s * 0.2, 0, -s * 1.1); g.fill(); break;
        case 'bolhas': g.beginPath(); g.arc(0, 0, s * 0.8, 0, PI * 2); g.stroke(); break;
        case 'pixels': g.fillRect(-s * 0.5, -s * 0.5, s, s); break;
        case 'runas': g.beginPath(); g.moveTo(-s * 0.6, -s); g.lineTo(s * 0.6, -s); g.lineTo(-s * 0.4, s); g.moveTo(-s * 0.7, 0); g.lineTo(s * 0.5, 0); g.stroke(); break;
        case 'sombras': g.globalAlpha = 0.7; g.beginPath(); g.arc(0, 0, s, 0, PI * 2); g.fill(); g.globalAlpha = 1; break;
        default: g.beginPath(); g.arc(0, 0, s * 0.7, 0, PI * 2); g.fill();
      }
      g.restore();
    }
    // composição do ícone conforme o tipo do efeito base
    if (tipo === 'area' || tipo === 'reflexo') { for (var i = 0; i < 6; i++) { var a = i / 6 * PI * 2; forma1(Math.cos(a) * 70, Math.sin(a) * 70, 22, a); } forma1(0, 0, 30, 0); }
    else if (tipo === 'barreira') { for (var j = -1; j <= 1; j++) forma1(j * 58, 10, 34, 0); g.fillRect(-100, 58, 200, 10); }
    else if (tipo === 'teleporte') { forma1(-50, 30, 26, 0.4); forma1(10, -10, 32, 0.8); forma1(60, -55, 22, 1.2); }
    else if (tipo === 'cone') { for (var k2 = 0; k2 < 5; k2++) forma1(-60 + k2 * 32, (k2 - 2) * (k2 % 2 ? 18 : -18), 20 + k2 * 5, k2); }
    else if (tipo === 'combo') { g.lineWidth = 14; g.strokeStyle = cor; for (var m = 0; m < 3; m++) { g.beginPath(); g.arc(0, 0, 50 + m * 22, -2.4 + m * 0.3, -0.6 + m * 0.3); g.stroke(); } forma1(60, -60, 22, 0); }
    else if (tipo === 'raio') { g.strokeStyle = cor; g.lineWidth = 14; g.beginPath(); g.moveTo(-20, -110); g.lineTo(20, -30); g.lineTo(-15, -10); g.lineTo(25, 70); g.stroke(); forma1(25, 80, 26, 0); }
    else { forma1(-35, 35, 26, -0.8); forma1(5, -5, 34, -0.8); forma1(55, -55, 42, -0.8); }
    return c;
  }

  root.NexoAvatar = { desenhar: desenhar, novoAnim: novoAnim, retrato: retrato, poseAlvo: poseAlvo, icone: icone };
})(typeof window !== 'undefined' ? window : globalThis);
