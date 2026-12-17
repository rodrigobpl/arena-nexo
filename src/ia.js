/*
 * NEXO INDEPENDENTE — Inteligência de combate
 *
 * decidir(luta, l) -> { acao?, mover?:{x,y}, escudo?:bool }
 *
 * A IA percebe o adversário com um atraso de reação (depende do estilo),
 * pontua as opções permitidas pelo motor e escolhe a melhor. A estratégia do
 * jogador (estilo, distância, reações "quando → fazer") muda os pesos, nunca as
 * leis. Pedidos de cartucho do jogador entram com prioridade quando possíveis.
 */
(function (root) {
  'use strict';

  var R = root.NexoRegras || require('./regras.js');
  var A = root.NexoArena || require('./arena.js');
  var B = R.BASE;

  function classificar(acao) {
    if (!acao) return null;
    if (acao.tipo === 'espada') return 'corpo';
    if (acao.tipo === 'canhao' || acao.tipo === 'carregado') return 'tiro';
    if (acao.tipo === 'hab') {
      var t = acao.hab.tipo;
      if (t === 'combo') return 'corpo';
      if (t === 'projetil') return 'tiro';
      if (t === 'raio') return 'marca';
      if (t === 'cone') return 'cone';
      if (t === 'area') return 'area';
    }
    return null;
  }

  function perceber(luta, l, o, d, los) {
    var M = luta.M, r = l.est.reacao, p = {};
    // ameaça de ação em preparo/canal
    if ((o.estado === 'preparo' || o.estado === 'canal') && o.t >= r) {
      var tipo = classificar(o.acao);
      var resta = o.estado === 'canal' ? 0 : Math.max(0, o.dur - o.t);
      var ok = false;
      if (tipo === 'corpo') ok = d <= (o.acao.tipo === 'espada' ? B.espada.alcance + 1.0 : o.acao.hab.alcance + o.acao.hab.avanco + 0.6);
      else if (tipo === 'tiro') ok = los;
      else if (tipo === 'marca') ok = M.dist(l, o.acao.marca) < 1.6;
      else if (tipo === 'cone') ok = d <= o.acao.hab.alcance + 0.6;
      else if (tipo === 'area') ok = d <= o.acao.hab.alcance + 0.7;
      if (ok) p.ameaca = { tipo: tipo, resta: resta, id: 'a' + Math.round((luta.t - o.t) * 60), carregado: o.acao.tipo === 'carregado' };
    }
    // projétil vindo
    for (var i = 0; i < luta.projeteis.length; i++) {
      var pr = luta.projeteis[i];
      if (pr.dono === l.lado || pr.idade < r * 0.6) continue;
      var rx = l.x - pr.x, ry = l.y - pr.y, v2 = pr.vx * pr.vx + pr.vy * pr.vy;
      var tc = (rx * pr.vx + ry * pr.vy) / v2;
      if (tc < 0 || tc > 0.75) continue;
      var mx = rx - pr.vx * tc, my = ry - pr.vy * tc;
      if (mx * mx + my * my > Math.pow(B.raio + pr.raio + 0.15, 2)) continue;
      if (!p.proj || tc < p.proj.tc) p.proj = { tc: tc, p: pr, id: pr };
    }
    p.aberto = M.aberto(o) && o.t >= r * 0.5 && (o.dur - o.t) > 0.12 && !(l.est.hesita && luta.rng() < l.est.hesita);
    return p;
  }

  function condicoes(luta, l, o, d, los, p) {
    var oa = o.acao;
    return {
      inimigo_preparando: !!p.ameaca, projetil_chegando: !!p.proj, inimigo_vulneravel: !!p.aberto,
      inimigo_defendendo: o.escudo, inimigo_longe: d > 5, inimigo_perto: d < 2,
      sem_linha_de_visao: !los, energia_baixa: l.energia < 30, vida_baixa: l.vida < B.vida * 0.35,
      energia_alta: l.energia > 70,
      inimigo_carregando_tiro: o.estado === 'preparo' && !!oa && (oa.tipo === 'carregado' || oa.tipo === 'canhao' || (oa.tipo === 'hab' && (oa.hab.tipo === 'projetil' || oa.hab.tipo === 'raio'))),
      inimigo_canalizando: o.estado === 'canal',
      inimigo_caido: o.estado === 'caido' || o.estado === 'levantando',
      inimigo_sem_energia: o.energia < 20,
      apos_bloquear: luta.t - (l.ia.bloqueou || -9) < 0.8,
      apos_esquivar: luta.t - (l.ia.esquivou || -9) < 0.8,
      ganhando: l.vida > o.vida + 80, perdendo: l.vida < o.vida - 80
    };
  }

  // Estilo + traços de personalidade + prioridades -> pesos de decisão deste lutador (sem mexer em atributos)
  function personalizar(estilo, estr) {
    var e = {}; for (var k in estilo) e[k] = estilo[k];
    e.limiarDelta = 0; e.reservaDelta = 0;
    var t = (estr && estr.tracos) || {};
    function f(x) { return x === undefined ? 0 : (x - 50) / 50; } // -1..1
    var imp = f(t.impulsividade), pac = f(t.paciencia), mob = f(t.mobilidade), ris = f(t.risco);
    e.limiarDelta -= imp * 0.08; e.reacao += imp * 0.02; e.defesa *= 1 - imp * 0.12;
    e.punir *= 1 + pac * 0.15; e.ataque *= 1 - pac * 0.08; e.limiarDelta += pac * 0.04;
    e.esquiva *= 1 + mob * 0.25; if (mob > 0.4) e.ritmo = 'correr'; e.trocaLado = 1 - mob * 0.4;
    e.escudo *= 1 - ris * 0.2; e.reservaDelta -= ris * 8; e.ataque *= 1 + ris * 0.06;
    var pr = (estr && estr.prioridades) || [];
    var fat = [1.2, 1.1, 1.0, 0.95, 0.9];
    pr.forEach(function (nome, i) {
      var m = fat[i] || 0.9;
      if (nome === 'sobreviver') e.defesa *= m;
      else if (nome === 'punir') e.punir *= m;
      else if (nome === 'pressionar') e.ataque *= m;
      else if (nome === 'posicionar') e.cobertura *= m;
      else if (nome === 'economizar') e.reservaDelta += (m - 1) * 60;
    });
    e.reacao = Math.max(0.12, Math.min(0.26, e.reacao));
    return e;
  }

  function sairDaLinha(luta, l, o) {
    // passo lateral perpendicular à linha de tiro, para o lado livre
    // lado preferido: o que quebra a linha de visão (atrás de algo); senão o lado do último passo, para não hesitar
    var base = Math.atan2(l.y - o.y, l.x - o.x), opcoes = [];
    var pref = l.ia.ladoLinha || 1;
    [pref, -pref].forEach(function (lado) {
      var a = base + lado * Math.PI / 2, x = l.x + Math.cos(a) * 1.7, y = l.y + Math.sin(a) * 1.7;
      if (A.dentro(luta.arena, x, y, B.raio + 0.05) && A.linhaDeVisao(luta.arena, l.x, l.y, x, y, A.bloqueiaPasso))
        opcoes.push({ x: x, y: y, lado: lado, esconde: !A.linhaDeVisao(luta.arena, o.x, o.y, x, y) });
    });
    if (!opcoes.length) return null;
    var m = opcoes.filter(function (q) { return q.esconde; })[0] || opcoes[0];
    l.ia.ladoLinha = m.lado;
    return { x: m.x, y: m.y };
  }

  function direcaoEsquiva(luta, l, origem) {
    var base = Math.atan2(l.y - origem.y, l.x - origem.x);
    var opcoes = [base + Math.PI / 2, base - Math.PI / 2, base + Math.PI / 3, base - Math.PI / 3, base];
    // agressivo esquiva para a frente na diagonal: desvia e encurta a distância
    if (l.estiloId === 'agressivo') opcoes = [base + Math.PI * 0.7, base - Math.PI * 0.7].concat(opcoes);
    if (l.ia.lado < 0) opcoes = [opcoes[1], opcoes[0], opcoes[3], opcoes[2], opcoes[4]];
    for (var i = 0; i < opcoes.length; i++) {
      var x = l.x + Math.cos(opcoes[i]) * B.esquiva.distancia, y = l.y + Math.sin(opcoes[i]) * B.esquiva.distancia;
      if (A.dentro(luta.arena, x, y, B.raio) && A.linhaDeVisao(luta.arena, l.x, l.y, x, y, A.bloqueiaPasso)) return opcoes[i];
    }
    return base + Math.PI;
  }

  function slotDe(l, tipo) {
    for (var i = 0; i < l.habs.length; i++) if (l.habs[i] && l.habs[i].tipo === tipo) return i;
    return -1;
  }
  function habPronta(l, i, poupar) {
    var h = l.habs[i];
    return h && l.cds['h' + i] <= 0 && l.energia >= h.energia && (!poupar || h.energia <= 20);
  }

  // ---------- defesa ----------

  function defender(luta, l, o, d, los, p, bonus) {
    var ameaca = p.ameaca, proj = p.proj;
    if (!ameaca && !proj) return null;
    // decide uma vez por ameaça se vai "falhar" a leitura (erro humano)
    var id = ameaca ? ameaca.id : proj.id;
    if (l.ia.visto !== id) {
      l.ia.visto = id;
      var chanceErro = 0.12 + (l.est.reacao - 0.16) * 0.8 + (l.est.hesita || 0);
      l.ia.ignora = luta.rng() < chanceErro;
    }
    if (l.ia.ignora) return null;

    var D = l.est.defesa, opcoes = [];
    function add(score, dec) { if (score > 0) opcoes.push({ s: score, d: dec }); }
    var podeEsq = l.cds.esquiva <= 0 && l.energia >= B.esquiva.energia;
    var podeEsc = l.energia > (l.escudo ? 10 : 20);
    var sR = slotDe(l, 'reflexo'), sT = slotDe(l, 'teleporte'), sB = slotDe(l, 'barreira'), sO = slotDe(l, 'area');
    var origem = { x: o.x, y: o.y };
    var esq = function () { return { acao: { tipo: 'esquiva', dir: direcaoEsquiva(luta, l, proj ? proj.p : origem) } }; };
    var bEsq = (bonus.esquivar || 0), bDef = (bonus.defender || 0);
    // o estilo pesa a preferência: evasivo esquiva, defensivo ergue o escudo
    var add0 = add;
    add = function (score, dec) {
      if (dec && dec.acao && dec.acao.tipo === 'esquiva') score *= l.est.esquiva;
      else if (dec && dec.escudo) score *= l.est.escudo;
      add0(score, dec);
    };

    if (proj) {
      // tiros fracos valem menos a pena defender: às vezes é melhor aguentar e revidar
      var peso = 0.3 + 0.7 * Math.min(1, proj.p.info.dano / 80);
      if (proj.tc < 0.3) add((1.0 + bEsq) * D * peso, podeEsq && esq());
      add((1.0 + bDef) * D * (podeEsc ? 1 : 0) * peso, { escudo: true });
      if (sR >= 0 && habPronta(l, sR)) add((1.2 + (bonus['usar_habilidade_' + (sR + 1)] || 0)) * D, { acao: { tipo: 'hab', slot: sR } });
      if (sT >= 0 && habPronta(l, sT) && proj.tc > 0.12) add((1.05 + (bonus['usar_habilidade_' + (sT + 1)] || 0)) * D, { acao: { tipo: 'hab', slot: sT, destino: luta.M.destinoTeleporte(luta, l, o, l.est.ataque >= 1.2) } });
    }
    if (ameaca) {
      var t = ameaca.tipo, resta = ameaca.resta;
      if (t === 'corpo') {
        if (resta < 0.2) add((1.0 + bEsq) * D, podeEsq && esq());
        add((1.05 + bDef) * D * (podeEsc ? 1 : 0), { escudo: true });
        if (sR >= 0 && habPronta(l, sR)) add(1.2 * D, { acao: { tipo: 'hab', slot: sR } });
        if (sO >= 0 && habPronta(l, sO) && resta > l.habs[sO].preparo + 0.03) add(1.15 * l.est.ataque, { acao: { tipo: 'hab', slot: sO } });
        if (resta > 0.15) add(0.8 * D, { mover: fugir(luta, l, o, 2.5) });
        if (sT >= 0 && habPronta(l, sT)) add(0.85 * D, { acao: { tipo: 'hab', slot: sT, destino: luta.M.destinoTeleporte(luta, l, o, l.est.ataque > 1.2) } });
      } else if (t === 'tiro') {
        // longe da hora do disparo: cobertura, barreira ou interromper com espada
        if (resta > 0.3) {
          var cob = cobertura(luta, l, o);
          if (cob && luta.M.dist(l, cob) / B.velocidade < resta + 0.25) add((1.0 + (bonus.buscar_cobertura || 0)) * l.est.cobertura, { mover: cob, cobertura: true });
          if (sB >= 0 && habPronta(l, sB)) add(1.05 * l.est.cobertura, { acao: { tipo: 'hab', slot: sB } });
          if (d <= B.espada.alcance + B.raio && l.cds.espada <= 0 && resta > B.espada.preparo + 0.02) add(1.2 * l.est.ataque, { acao: { tipo: 'espada' } });
        }
        // abandona a linha de fogo com um passo lateral no instante do disparo (a mira trava ao disparar), sem gastar energia
        if (resta < 0.1 && d > 2.5) {
          var sl = sairDaLinha(luta, l, o);
          if (sl) add((0.95 + (bonus.sair_da_linha || 0) * 1.4) * D * (0.7 + 0.3 * l.est.esquiva) * (ameaca.carregado ? 1.2 : 0.85), { mover: sl });
        }
        if (resta < 0.35) add((0.95 + bDef) * D * (podeEsc ? 1 : 0), { escudo: true });
        if (resta < 0.12) add((0.9 + bEsq) * D, podeEsq && esq());
        if (sR >= 0 && habPronta(l, sR) && resta < 0.25) add(1.35 * D, { acao: { tipo: 'hab', slot: sR } });
      } else if (t === 'marca') {
        var h = o.acao.hab;
        if (resta < h.travaAntes + 0.12 && resta > 0.02) add((1.25 + bEsq) * D, podeEsq && esq());
        add(1.0 * D, { mover: fugir(luta, l, o.acao.marca, 2.2) });
        if (sT >= 0 && habPronta(l, sT)) add(1.0 * D, { acao: { tipo: 'hab', slot: sT, destino: luta.M.destinoTeleporte(luta, l, o, false) } });
        if (sB >= 0 && habPronta(l, sB)) add(0.75 * D, { acao: { tipo: 'hab', slot: sB } });
      } else if (t === 'cone') {
        add((0.95 + bDef) * D * (podeEsc ? 1 : 0), { escudo: true });
        add(1.0 * D, { mover: fugir(luta, l, o, 4) });
        if (resta < 0.2) add((0.9 + bEsq) * D, podeEsq && esq());
      } else if (t === 'area') {
        if (resta > 0.15) add(1.05 * D, { mover: fugir(luta, l, o, 3) });
        if (resta < 0.2) add((0.95 + bEsq) * D, podeEsq && esq());
        add(0.8 * D * (podeEsc ? 1 : 0), { escudo: true });
      }
    }
    if (!opcoes.length) return null;
    opcoes.sort(function (a, b) { return b.s - a.s; });
    for (var i = 0; i < opcoes.length; i++) if (opcoes[i].d) return opcoes[i].s >= 0.75 ? opcoes[i].d : null;
    return null;
  }

  // ---------- ataque ----------

  function avaliarHab(luta, l, o, d, los, p, i, forcado) {
    var h = l.habs[i]; if (!h) return null;
    var Aq = l.est.ataque, P = l.est.punir, s = 0, acao = { tipo: 'hab', slot: i };
    var reflexo = o.estado === 'reflexo';
    switch (h.tipo) {
      case 'combo':
        if (los && d <= h.alcance + h.avanco * 0.7 && !reflexo) s = 0.9 * Aq * (p.aberto ? 1.6 * P : 1) * (o.escudo ? 0.45 : 1);
        break;
      case 'cone':
        if (los && d <= h.alcance - 0.2) s = 0.95 * Aq * (p.aberto ? 1.4 * P : 1) * (o.escudo ? 0.4 : 1);
        break;
      case 'projetil':
        if (los && d > 2 && d <= h.alcance && !reflexo) s = 0.85 * Aq * (p.aberto ? 1.4 * P : 1) * (o.escudo ? 0.5 : 1);
        break;
      case 'raio':
        if (los && d <= h.alcance) {
          var parado = o.estado !== 'livre' || Math.sqrt(o.vx * o.vx + o.vy * o.vy) < 0.5;
          s = 0.75 * Aq * (parado ? 1.8 * P / 1.2 : 0.75);
        }
        break;
      case 'area':
        if (d <= h.alcance - 0.1) s = 0.95 * Aq * (p.aberto ? 1.2 * P : 1);
        break;
      case 'teleporte':
        if (!los && d > 3.5) { s = 0.55 * Aq; acao.destino = luta.M.destinoTeleporte(luta, l, o, true); }
        else if (p.aberto && d > 2 && d < 5) { s = 0.8 * P; acao.destino = luta.M.destinoTeleporte(luta, l, o, true); }
        else if (l.vida < 350 && d < 2) { s = 0.6 * l.est.defesa; acao.destino = luta.M.destinoTeleporte(luta, l, o, false); }
        else if (forcado) acao.destino = luta.M.destinoTeleporte(luta, l, o, l.est.ataque >= 1);
        if (acao.destino === null) s = 0;
        break;
      case 'barreira':
        if (los && d > 3 && !cobertura(luta, l, o) && o.energia > 40) s = 0.45 * l.est.cobertura;
        break;
      case 'reflexo':
        // só por reação (defesa) ou por pedido
        break;
    }
    if (forcado) {
      // pedido do jogador: aceita sempre que a ação faz sentido mínimo
      var minimo = { combo: los && d <= h.alcance + h.avanco, cone: los && d <= h.alcance, projetil: los && d <= h.alcance,
        raio: los && d <= h.alcance, area: d <= h.alcance + 0.3, teleporte: !!acao.destino, barreira: true, reflexo: true }[h.tipo];
      return minimo ? { s: 99, acao: acao } : null;
    }
    return s > 0 ? { s: s, acao: acao } : null;
  }

  function atacar(luta, l, o, d, los, p, bonus, poupar) {
    var Aq = l.est.ataque, P = l.est.punir, c = [];
    var e = l.estiloId, desde = luta.t - (l.ia.bloqueou || -9);
    if (e === 'equilibrado') Aq *= l.vida >= o.vida ? 0.95 : 1.15;   // adapta-se ao placar: atrás, pressiona; na frente, administra
    var limiar = (e === 'agressivo' ? 0.46 : 0.5) + (l.est.limiarDelta || 0);
    var reflexo = o.estado === 'reflexo';
    var reserva = Math.max(0, (l.estiloId === 'defensivo' || l.estiloId === 'agressivo' ? 10 : (l.est.defesa > 1 ? 20 : 12)) + (l.est.reservaDelta || 0));
    function add(s, acao, custo) {
      if (s <= 0) return;
      if (l.energia - custo < reserva) s *= 0.6;
      c.push({ s: s + (luta.rng() - 0.5) * 0.15, acao: acao });
    }
    if (!reflexo) {
      if (los && d - B.raio <= B.espada.alcance + 0.45 && l.cds.espada <= 0 && l.energia >= B.espada.energia)
        add((1.0 * Aq * (p.aberto ? 1.5 * P : 1) * (o.escudo ? 0.35 : 1)) + (bonus.espada || 0), { tipo: 'espada' }, B.espada.energia);
      if (!poupar && los && d <= B.canhao.alcance && l.cds.canhao <= 0 && l.energia >= B.canhao.energia)
        add((0.55 * Aq * (d > 2 ? 1 : 0.4) * (o.escudo ? 0.3 : 1) * (p.aberto ? 1.3 : 1)) + (bonus.disparar || 0), { tipo: 'canhao' }, B.canhao.energia);
      if (!poupar && los && d >= 3.2 && l.cds.carregado <= 0 && l.energia >= B.carregado.energia) {
        var calmo = o.estado === 'livre' && !p.ameaca;
        add((0.5 * Aq * (d > 5 ? 1.25 : 1) * (calmo ? 1.15 : 0.7) * (o.escudo ? 0.6 : 1)) + (bonus.disparo_carregado || 0), { tipo: 'carregado' }, B.carregado.energia);
      }
    }
    for (var i = 0; i < l.habs.length; i++) {
      if (!habPronta(l, i, poupar)) continue;
      var r = avaliarHab(luta, l, o, d, los, p, i, false);
      if (r) add(r.s + (bonus['usar_habilidade_' + (i + 1)] || 0), r.acao, l.habs[i].energia);
    }
    // qualquer estilo: esquiva do adversário em recarga = janela para atacar (pesa mais em quem pune mais)
    if (los && o.cds.esquiva > 0.25 && o.estado === 'livre') c.forEach(function (x) { x.s *= 1 + 0.12 * P; });
    // leitura de esquiva (todos): se o adversário já escapou de muitos golpes, não gasta golpe forte com a esquiva dele pronta;
    // provoca com tiro barato e guarda o golpe para a recarga/cansaço. Quem pune mais (punir alto) lê melhor; o equilibrado é o melhor leitor.
    var meusAtq = l.est2.tentativas.espada + l.est2.habUsos.reduce(function (a, b) { return a + b; }, 0);
    if (luta.t > 5 && meusAtq >= 3 && o.estado === 'livre') {
      var taxaFuga = o.est2.esquivasOk / meusAtq;
      if (taxaFuga > 0.25) {
        var leitura = Math.min(1, 0.4 + 0.6 * Math.max(0, (P - 0.9) / 0.7)) * (e === 'equilibrado' ? 1.2 : 1) * (e === 'agressivo' ? 0.6 : 1);
        var pronta = o.cds.esquiva <= 0 && o.energia >= B.esquiva.energia;
        c.forEach(function (x) {
          var forte = x.acao.tipo === 'espada' || x.acao.tipo === 'hab' || x.acao.tipo === 'carregado';
          if (forte && pronta) x.s *= 1 - 0.55 * leitura;
          else if (forte && !pronta) x.s *= 1 + 0.3 * leitura;
          else if (x.acao.tipo === 'canhao' && pronta) x.s *= 1 + 0.5 * leitura;
        });
      }
    }
    // defensivo e equilibrado: logo depois de bloquear, devolvem com a espada
    if ((e === 'defensivo' || e === 'equilibrado') && desde < (e === 'defensivo' ? 1.0 : 0.8) && los) {
      if (d - B.raio <= B.espada.alcance + 0.45 && l.cds.espada <= 0) c.push({ s: 2.0, acao: { tipo: 'espada' } });
      else if (l.cds.canhao <= 0 && l.energia >= B.canhao.energia) c.push({ s: 1.6, acao: { tipo: 'canhao' } });
    }
    // cauteloso: prefere tiro carregado de longe
    if (e === 'cauteloso') c.forEach(function (x) { if (x.acao.tipo === 'carregado' && d > 4) x.s *= 1.1; });
    // agressivo: espada e combos valem mais
    if (e === 'agressivo') c.forEach(function (x) {
      if (x.acao.tipo === 'espada' || (x.acao.tipo === 'hab' && /combo|cone|area/.test(l.habs[x.acao.slot].tipo))) x.s *= 1.2;
      else if ((x.acao.tipo === 'canhao' || x.acao.tipo === 'carregado') && d > 2.5) x.s *= 0.45; // prefere fechar a distância a trocar tiros
    });
    if (!c.length) return null;
    c.sort(function (a, b) { return b.s - a.s; });
    return c[0].s >= limiar ? c[0].acao : null;
  }

  // ---------- posicionamento ----------

  function fugir(luta, l, de, quanto) {
    var base = Math.atan2(l.y - de.y, l.x - de.x), melhor = null, nota = -1e9;
    [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5].forEach(function (off) {
      var x = l.x + Math.cos(base + off) * quanto, y = l.y + Math.sin(base + off) * quanto;
      if (!A.dentro(luta.arena, x, y, B.raio + 0.05)) return;
      var n = Math.sqrt((x - de.x) * (x - de.x) + (y - de.y) * (y - de.y)) - Math.abs(off) * 0.3;
      if (n > nota) { nota = n; melhor = { x: x, y: y }; }
    });
    return melhor || { x: l.x, y: l.y };
  }

  function cobertura(luta, l, o) {
    if (l.ia.cob && luta.t - l.ia.cob.t < 0.6) return l.ia.cob.p;
    var ar = luta.arena, melhor = null, nota = -1e9;
    for (var y = 0; y < ar.h; y++) for (var x = 0; x < ar.w; x++) {
      if (A.bloqueiaPasso(ar, x, y)) continue;
      var cx = x + 0.5, cy = y + 0.5;
      var dl = Math.sqrt((cx - l.x) * (cx - l.x) + (cy - l.y) * (cy - l.y));
      if (dl > 5) continue;
      var dobj = Math.sqrt((cx - o.x) * (cx - o.x) + (cy - o.y) * (cy - o.y));
      if (dobj < 2.5) continue;
      if (A.linhaDeVisao(ar, o.x, o.y, cx, cy)) continue;
      var junto = A.ehSolido(ar, x + 1, y) || A.ehSolido(ar, x - 1, y) || A.ehSolido(ar, x, y + 1) || A.ehSolido(ar, x, y - 1);
      var n = -dl + Math.min(dobj, 6) * 0.25 + (junto ? 0.6 : 0);
      if (n > nota) { nota = n; melhor = { x: cx, y: cy }; }
    }
    l.ia.cob = { t: luta.t, p: melhor };
    return melhor;
  }

  function flanco(luta, l, o, raio) {
    var ar = luta.arena, melhor = null, nota = -1e9;
    for (var k = 0; k < 16; k++) {
      var ang = k / 16 * Math.PI * 2, x = o.x + Math.cos(ang) * raio, y = o.y + Math.sin(ang) * raio;
      if (!A.dentro(ar, x, y, B.raio + 0.05)) continue;
      if (!A.linhaDeVisao(ar, x, y, o.x, o.y)) continue;
      var n = -Math.sqrt((x - l.x) * (x - l.x) + (y - l.y) * (y - l.y));
      if (n > nota) { nota = n; melhor = { x: x, y: y }; }
    }
    return melhor;
  }

  function orbitar(luta, l, o, raio) {
    if (luta.t >= l.ia.trocaLado) {
      l.ia.lado = luta.rng() < 0.5 ? 1 : -1;
      l.ia.trocaLado = luta.t + (l.estiloId === 'evasivo' ? 0.5 + luta.rng() * 0.7 : 1.0 + luta.rng() * 1.6) * (l.est.trocaLado || 1);
    }
    var ang = Math.atan2(l.y - o.y, l.x - o.x);
    for (var tent = 0; tent < 2; tent++) {
      var a2 = ang + l.ia.lado * 0.55;
      var x = o.x + Math.cos(a2) * raio, y = o.y + Math.sin(a2) * raio;
      if (A.dentro(luta.arena, x, y, B.raio + 0.05)) return { x: x, y: y };
      l.ia.lado *= -1;
    }
    return null;
  }

  function seguir(luta, l, alvo) {
    if (!alvo) return null;
    var ia = l.ia;
    var mudou = !ia.alvo || Math.abs(ia.alvo.x - alvo.x) + Math.abs(ia.alvo.y - alvo.y) > 0.6;
    if (mudou || luta.t >= ia.recalc || !ia.caminho || !ia.caminho.length) {
      ia.caminho = A.caminho(luta.arena, l.x, l.y, alvo.x, alvo.y);
      ia.alvo = { x: alvo.x, y: alvo.y }; ia.recalc = luta.t + 0.4;
    }
    var c = ia.caminho;
    while (c && c.length > 1 && Math.abs(c[0][0] - l.x) + Math.abs(c[0][1] - l.y) < 0.2) c.shift();
    if (!c || !c.length) return null;
    return { x: c[0][0], y: c[0][1] };
  }

  function posicionar(luta, l, o, d, los, p, bonus) {
    var pref = l.distPref, alvo = null, e = l.estiloId, ia = l.ia;
    // equilibrado: se o adversário vive longe (atirador), encurta; se vive colado, abre para média
    if (e === 'equilibrado' && luta.t > 6 && o.est2.amostrasDist > 60) {
      var dm = o.est2.distanciaMedia / o.est2.amostrasDist;
      if (dm > 4.2) pref = 3.0; else if (dm < 2.4) pref = 3.6;
    }
    // --- comportamentos próprios de cada estilo ---
    if (e === 'evasivo' && luta.t < (ia.baterSairAte || 0)) {
      // bate e sai: depois de atacar, corre para o lado e para longe
      return { mover: seguir(luta, l, orbitar(luta, l, o, Math.max(pref + 1.2, 3.5)) || fugir(luta, l, o, 2.5)), ritmo: 'correr' };
    }
    if (e === 'cauteloso') {
      if (d < 2.0 && o.estado === 'livre') return { mover: seguir(luta, l, fugir(luta, l, o, 2.2)), ritmo: 'andar' };
      if (l.energia < 15 && l.vida < o.vida) {
        var cb = cobertura(luta, l, o);
        if (cb) {
          if (!los) l.est2.tempoCobertura += luta.M.DT;
          if (luta.M.dist(l, cb) < 0.3) { if (l.energia > 60) ia.espiarAte = 0; else ia.espiarAte = luta.t + 0.5; return { mover: null }; }
          return { mover: seguir(luta, l, cb), ritmo: 'correr' };
        }
      }
    }
    if (e === 'estrategico' && los && d > 1.6 && d < 4.2 && o.estado === 'livre' && l.energia > 45) {
      // finta: avança meio passo para provocar um ataque e recua para punir
      if (!ia.finta || luta.t > ia.finta.fim + 4) ia.finta = { ini: luta.t, fim: luta.t + 0.9 };
      if (luta.t < ia.finta.ini + 0.45) return { mover: seguir(luta, l, { x: o.x, y: o.y }), ritmo: 'correr' };
      if (luta.t < ia.finta.fim) return { mover: seguir(luta, l, fugir(luta, l, o, 1.6)), ritmo: 'andar' };
    }
    // segura posição só enquanto o adversário vem; se ele fica longe atirando, avança devagar (não vira alvo parado)
    if (e === 'defensivo' && los && d > pref - 0.8 && d < pref + 0.6 && luta.t - (ia.ultimoAvanco || 0) > 0.8) {
      // segura posição: passos curtos de lado, sem perseguir, esperando o adversário errar
      return { mover: seguir(luta, l, orbitar(luta, l, o, d)), ritmo: 'andar' };
    }
    if (e === 'defensivo' && d >= pref + 0.6) ia.ultimoAvanco = luta.t;
    // sem ver o adversário por muito tempo, sai para procurar ângulo (evita lutas paradas)
    if (los) l.ia.semVisaoDesde = luta.t;
    var parado = luta.t - (l.ia.semVisaoDesde || 0) > 2.5;
    var querCobertura = !parado && (bonus.buscar_cobertura || (l.vida < B.vida * 0.35 && l.est.cobertura >= 1) ||
      (l.energia < 25 && l.est.cobertura > 1));
    if (querCobertura) {
      alvo = cobertura(luta, l, o);
      if (alvo && !los) l.est2.tempoCobertura += luta.M.DT;
      // parado na cobertura, espera a energia voltar
      if (alvo && luta.M.dist(l, alvo) < 0.3 && l.energia < 60) return { mover: null };
    }
    if (!alvo && (bonus.flanquear || parado || (!los && (l.est.ataque >= 1 || d > pref + 1)))) alvo = flanco(luta, l, o, Math.max(pref, 2.2));
    var ritmo = null;
    if (!alvo && (bonus.avancar || d > pref + 0.7 || (p.aberto && d < 4.5 && l.est.punir >= 1.2))) {
      alvo = { x: o.x, y: o.y };
      if (d < 1.0) return { mover: null };
      ritmo = (d > pref + 2.5 || p.aberto || l.est.ritmo === 'correr') ? 'correr' : 'andar';
    }
    if (!alvo && (bonus.recuar || d < pref - 1.2)) alvo = fugir(luta, l, o, Math.max(1.5, pref - d + 0.5));
    if (!alvo) alvo = orbitar(luta, l, o, pref) || flanco(luta, l, o, Math.max(pref, 2.2)) || fugir(luta, l, o, 1.5);
    return { mover: seguir(luta, l, alvo), ritmo: ritmo };
  }

  // ---------- decisão ----------

  function decidir(luta, l) {
    var M = luta.M, o = M.oponente(luta, l);
    var d = M.dist(l, o), los = A.linhaDeVisao(luta.arena, l.x, l.y, o.x, o.y);
    var p = perceber(luta, l, o, d, los);
    var cond = condicoes(luta, l, o, d, los, p);
    var bonus = {};
    l.reacoes.forEach(function (r, i) {
      var vale = Array.isArray(r.quando) ? r.quando.every(function (c) { return cond[c]; }) : cond[r.quando];
      if (vale) bonus[r.fazer] = Math.max(bonus[r.fazer] || 0, 0.9 - i * 0.08);
    });
    if (bonus.poupar_energia) l.pouparAte = luta.t + 1.5;
    var poupar = luta.t < l.pouparAte;

    // 1) defesa
    var def = defender(luta, l, o, d, los, p, bonus);
    if (def) {
      // com o escudo erguido continua avançando/recuando devagar atrás dele
      if (def.escudo) { l.ia.escudoAte = luta.t + 0.25; return { escudo: true, mover: def.cobertura ? seguir(luta, l, def.mover) : posicionar(luta, l, o, d, los, p, bonus).mover, ritmo: 'andar' }; }
      if (def.mover) return { mover: seguir(luta, l, def.mover), ritmo: 'correr' };
      return def;
    }
    if (l.escudo && luta.t < l.ia.escudoAte) return { escudo: true, mover: posicionar(luta, l, o, d, los, p, bonus).mover, ritmo: 'andar' };

    // 2) pedido do jogador
    if (l.pedido) {
      var s = l.pedido.slot;
      if (habPronta(l, s)) {
        var r = avaliarHab(luta, l, o, d, los, p, s, true);
        if (r) return { acao: r.acao };
      }
      // aproxima-se para tornar o pedido possível
      var h = l.habs[s];
      if (h && h.alcance && (d > h.alcance || !los)) return { mover: seguir(luta, l, los ? { x: o.x, y: o.y } : flanco(luta, l, o, Math.min(h.alcance, 4))), ritmo: 'correr' };
    }

    // ações de regra que não são ataques
    if (bonus.sair_da_linha && los) {
      var restaO = o.estado === 'preparo' ? o.dur - o.t : 0;
      var alvoSL = restaO < 0.1 ? sairDaLinha(luta, l, o) : (restaO < 0.35 ? null : cobertura(luta, l, o));
      if (!alvoSL && restaO < 0.35) return { mover: null };
      if (alvoSL) return { mover: seguir(luta, l, alvoSL), ritmo: 'correr' };
    }
    if (bonus.esperar && !p.ameaca) return { mover: null };
    if (bonus.contra_atacar) { bonus.espada = Math.max(bonus.espada || 0, bonus.contra_atacar); if (d > B.espada.alcance + 0.8 && los) return { mover: seguir(luta, l, { x: o.x, y: o.y }), ritmo: 'correr' }; }

    // 3) ataque
    var atk = atacar(luta, l, o, d, los, p, bonus, poupar);
    if (atk) {
      if (l.estiloId === 'evasivo' && (atk.tipo === 'espada' || atk.tipo === 'hab')) l.ia.baterSairAte = luta.t + 1.3;
      return { acao: atk };
    }

    // 4) posição
    return posicionar(luta, l, o, d, los, p, bonus);
  }

  var api = { decidir: decidir, personalizar: personalizar };
  root.NexoIA = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
