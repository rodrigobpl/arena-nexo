/*
 * NEXO INDEPENDENTE — Motor de combate semiautônomo (determinístico, sem DOM)
 *
 *   criarLuta({ parceiros:[A,B], arena, semente, roteiro? }) -> luta
 *   passo(luta)                 avança 1/60 s
 *   pedirCartucho(luta, lado, slot)   pedido do jogador (0..2)
 *
 * O motor aplica as leis (regras.js). A decisão de cada lutador vem de ia.js,
 * que só escolhe entre ações permitidas. Toda aleatoriedade usa luta.rng,
 * então a mesma semente + o mesmo roteiro de pedidos reproduzem a luta (replay).
 */
(function (root) {
  'use strict';

  var R = root.NexoRegras || (typeof require !== 'undefined' ? require('./regras.js') : null);
  var A = root.NexoArena || (typeof require !== 'undefined' ? require('./arena.js') : null);
  var B = R.BASE;
  var DT = 1 / 60;

  function rngDe(semente) {
    var s = semente >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function novasEstat() {
    return {
      danoCausado: 0, danoRecebido: 0, danoBloqueado: 0,
      tentativas: { espada: 0, canhao: 0, carregado: 0 }, acertos: { espada: 0, canhao: 0, carregado: 0 },
      habUsos: [0, 0, 0], habAcertos: [0, 0, 0], habDano: [0, 0, 0],
      esquivas: 0, esquivasOk: 0, bloqueios: 0, bloqueiosPerfeitos: 0, quebrasGuarda: 0,
      contraAtaques: 0, interrompido: 0, refletidos: 0, semEnergia: 0,
      tempoCobertura: 0, tempoSemVisao: 0, distanciaMedia: 0, amostrasDist: 0,
      tempoCorrendo: 0, tempoParado: 0, oportunidadesPerdidas: 0, oportunidadesAproveitadas: 0, quedas: 0, derrubou: 0, vidaMin: 1,
      pedidos: { feitos: 0, executados: 0, expirados: 0 }
    };
  }

  function criarLutador(p, lado, pos, luta) {
    var estiloId = p.estrategia && R.ESTILOS[p.estrategia.estilo] ? p.estrategia.estilo : 'equilibrado';
    var est = root.NexoIA.personalizar(R.ESTILOS[estiloId], p.estrategia);
    // Centro de treinamento: a dificuldade muda só a QUALIDADE da decisão (tempo de reação e leitura), nunca vida, dano ou energia
    var nivel = luta && luta.nivelIA ? luta.nivelIA[lado] : null;
    if (nivel === 1 || nivel === 2) {
      est.reacao += nivel === 1 ? 0.2 : 0.1;
      est.punir *= nivel === 1 ? 0.5 : 0.8;
      est.hesita = nivel === 1 ? 0.6 : 0.3; // chance de "não ler" uma ameaça ou abertura, além do erro normal
    }
    var habs = (p.habilidades || []).map(function (h) { return R.compor(R.habilidade(h.id), h.modificadores); });
    return {
      lado: lado, p: p, nome: p.identidade.nome, estiloId: estiloId, est: est,
      distPref: R.DISTANCIAS[(p.estrategia && p.estrategia.distancia) || est.distancia] || R.DISTANCIAS.media,
      reacoes: (p.estrategia && p.estrategia.reacoes) || [],
      habs: habs, elemento: R.elementoDoParceiro(p),
      x: pos[0], y: pos[1], vx: 0, vy: 0, face: lado === 0 ? 0 : Math.PI,
      vida: B.vida, energia: B.energia, pausaRegen: 0,
      estado: 'livre', t: 0, dur: 0, acao: null,
      cds: { espada: 0, canhao: 0, carregado: 0, esquiva: 0, h0: 0, h1: 0, h2: 0 },
      invulAte: 0, lentoAte: 0, lentoFator: 1,
      escudo: false, escudoDesde: 0, escudoSoltar: 0,
      dash: null, pedido: null, pouparAte: 0, mvx: 0, mvy: 0,
      ia: { caminho: null, alvo: null, recalc: 0, lado: 1, trocaLado: 0, cobertura: null },
      est2: novasEstat(), anim: { passo: 0, vel: 0, flash: 0, dano: 0, ritmo: 'andar', frente: 1 }
    };
  }

  function criarLuta(op) {
    var arena = A.criarArena(op.arena);
    var luta = {
      t: 0, quadro: 0, semente: op.semente >>> 0, rng: rngDe(op.semente || 1),
      arena: arena, projeteis: [], barreiras: [], eventos: [], momentos: [],
      pausa: 0, fim: null, tFim: 0, inicio: op.contagem === false ? 0 : 3,
      roteiro: (op.roteiro || []).slice(), registro: [], nivelIA: op.nivelIA || null,
      M: null
    };
    luta.lutadores = [
      criarLutador(op.parceiros[0], 0, arena.inicio[0], luta),
      criarLutador(op.parceiros[1], 1, arena.inicio[1], luta)
    ];
    luta.M = api;
    return luta;
  }

  // ---------- utilidades ----------

  function oponente(luta, l) { return luta.lutadores[1 - l.lado]; }
  function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
  function angulo(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
  function difAng(a, b) { var d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  function evento(luta, e) { e.t = luta.t; luta.eventos.push(e); }
  function momento(luta, texto, peso) { luta.momentos.push({ t: luta.t, texto: texto, peso: peso || 1 }); }

  function aberto(l) { return l.estado === 'recuperacao' || l.estado === 'atordoado'; }
  function pronto(l, chave) { return l.cds[chave] <= 0; }
  function temEnergia(l, n) { return l.energia >= n; }
  function gastar(l, n) { l.energia = Math.max(0, l.energia - n); if (n > 0) l.pausaRegen = B.pausaRegen; }

  function velocidade(luta, l, ritmo) {
    var v = B.marcha[ritmo] || B.velocidade;
    if (luta.t < l.lentoAte) v *= l.lentoFator;
    if (l.escudo) v *= B.escudo.lentidao;
    return v;
  }

  function mudarEstado(l, estado, dur) { l.estado = estado; l.t = 0; l.dur = dur || 0; }

  // ---------- ações ----------

  // Valida e inicia uma ação. Devolve true se começou.
  function iniciarAcao(luta, l, acao) {
    if (l.estado !== 'livre' || luta.fim) return false;
    var o = oponente(luta, l), cfg;
    l.escudo = false;
    if (acao.tipo === 'espada') {
      cfg = B.espada;
      if (!pronto(l, 'espada') || !temEnergia(l, cfg.energia)) return false;
      gastar(l, cfg.energia); l.cds.espada = cfg.recarga;
      l.est2.tentativas.espada++;
      l.acao = { tipo: 'espada', cfg: cfg }; mudarEstado(l, 'preparo', cfg.preparo);
    } else if (acao.tipo === 'canhao' || acao.tipo === 'carregado') {
      cfg = acao.tipo === 'canhao' ? B.canhao : B.carregado;
      if (!pronto(l, acao.tipo) || !temEnergia(l, cfg.energia)) { if (!temEnergia(l, cfg.energia)) l.est2.semEnergia++; return false; }
      gastar(l, cfg.energia); l.cds[acao.tipo] = cfg.recarga; l.cds.canhao = Math.max(l.cds.canhao, B.canhao.recarga);
      l.est2.tentativas[acao.tipo]++;
      l.acao = { tipo: acao.tipo, cfg: cfg }; mudarEstado(l, 'preparo', cfg.preparo);
      if (acao.tipo === 'carregado') evento(luta, { tipo: 'carregando', lado: l.lado });
    } else if (acao.tipo === 'esquiva') {
      cfg = B.esquiva;
      if (!pronto(l, 'esquiva') || !temEnergia(l, cfg.energia)) return false;
      gastar(l, cfg.energia); l.cds.esquiva = cfg.recarga; l.est2.esquivas++;
      // cansaço: esquivas seguidas (dentro de fadigaJanela) alongam a recuperação — vale igual para todos
      l.fadigaEsq = luta.t - (l.ultimaEsquiva || -9) < cfg.fadigaJanela ? Math.min(cfg.fadigaMax, (l.fadigaEsq || 0) + 1) : 0;
      l.ultimaEsquiva = luta.t;
      if (l.fadigaEsq >= 2) { l.est2.esquivasCansadas = (l.est2.esquivasCansadas || 0) + 1; evento(luta, { tipo: 'rotulo', x: l.x, y: l.y, texto: 'CANSADO' }); }
      var dir = acao.dir;
      l.dash = { dx: Math.cos(dir) * cfg.distancia / cfg.duracao, dy: Math.sin(dir) * cfg.distancia / cfg.duracao };
      l.invulAte = luta.t + cfg.invulneravel;
      mudarEstado(l, 'esquiva', cfg.duracao);
      evento(luta, { tipo: 'esquiva', lado: l.lado, x: l.x, y: l.y });
    } else if (acao.tipo === 'hab') {
      var h = l.habs[acao.slot], chave = 'h' + acao.slot;
      if (!h || !pronto(l, chave)) return false;
      if (!temEnergia(l, h.energia)) { l.est2.semEnergia++; return false; }
      gastar(l, h.energia); l.cds[chave] = h.recarga;
      l.est2.habUsos[acao.slot]++;
      l.acao = { tipo: 'hab', hab: h, slot: acao.slot, destino: acao.destino || null, acertou: false, danoAntes: l.est2.habDano[acao.slot] };
      if (h.tipo === 'raio') l.acao.marca = { x: o.x, y: o.y };
      mudarEstado(l, 'preparo', h.preparo);
      evento(luta, { tipo: 'habilidade', lado: l.lado, slot: acao.slot, hab: h.id, nome: l.p.habilidades[acao.slot].nome });
      if (l.pedido && l.pedido.slot === acao.slot) {
        l.est2.pedidos.executados++; l.pedido = null;
        evento(luta, { tipo: 'pedido_ok', lado: l.lado, slot: acao.slot });
      }
    } else return false;
    return true;
  }

  function executar(luta, l) {
    var a = l.acao, o = oponente(luta, l), cfg;
    if (a.tipo === 'espada') {
      cfg = a.cfg;
      golpeCorpoACorpo(luta, l, cfg.alcance, cfg.arco / 2, {
        dano: cfg.dano, tipo: 'espada', empurrao: cfg.empurrao, atordoa: cfg.atordoa, refletivel: true
      }, function () { l.est2.acertos.espada++; });
      evento(luta, { tipo: 'corte', lado: l.lado, x: l.x, y: l.y, face: l.face, alcance: cfg.alcance });
      mudarEstado(l, 'ativo', cfg.ativo);
    } else if (a.tipo === 'canhao' || a.tipo === 'carregado') {
      cfg = a.cfg;
      var mira = mirar(l, o, cfg.velocidade);
      l.face = mira;
      dispararProjetil(luta, l, mira, cfg.velocidade, cfg.raioProjetil, a.tipo === 'canhao' ? B.canhao.alcance : 9, {
        dano: cfg.dano, tipo: a.tipo, empurrao: cfg.empurrao, atordoa: cfg.atordoa, refletivel: true
      });
      mudarEstado(l, 'recuperacao', cfg.recuperacao);
    } else if (a.tipo === 'hab') {
      executarHabilidade(luta, l, o, a);
    }
  }

  function info(l, a, extra) {
    var r = { elemento: (l.p.habilidades[a.slot] && l.p.habilidades[a.slot].elemento) || a.hab.elemento, slot: a.slot, tipo: 'hab' };
    for (var k in extra) r[k] = extra[k];
    return r;
  }

  function executarHabilidade(luta, l, o, a) {
    var h = a.hab;
    switch (h.tipo) {
      case 'combo':
        a.golpe = 0; a.prox = 0;
        mudarEstado(l, 'ativo', 0.45);
        break;
      case 'cone':
        a.tick = 0;
        mudarEstado(l, 'canal', h.duracao);
        evento(luta, { tipo: 'cone_inicio', lado: l.lado, slot: a.slot });
        break;
      case 'projetil':
        var mira = mirar(l, o, h.velocidade); l.face = mira;
        dispararProjetil(luta, l, mira, h.velocidade, h.raioProjetil, h.alcance,
          info(l, a, { dano: h.dano, empurrao: 0.4, atordoa: 0.2, lento: h.lentidao, tempoLento: h.tempoLento, refletivel: true, hab: h.id }));
        mudarEstado(l, 'recuperacao', h.recuperacao);
        break;
      case 'barreira':
        criarBarreira(luta, l, o, h, a.slot);
        mudarEstado(l, 'recuperacao', h.recuperacao);
        break;
      case 'raio':
        var m = a.marca, acertou = false;
        if (dist(o, m) <= h.raioAcerto && A.linhaDeVisao(luta.arena, l.x, l.y, m.x, m.y) && dist(l, m) <= h.alcance + 0.5) {
          acertou = aplicarDano(luta, l, o, info(l, a, { dano: h.dano, atordoa: h.atordoa, empurrao: 0, origem: { x: o.x, y: o.y - 0.01 }, bloqueavel: false, refletivel: false }));
        } else if (dist(o, m) > h.raioAcerto) {
          o.est2.esquivasOk++;
          evento(luta, { tipo: 'rotulo', x: o.x, y: o.y, texto: 'ESCAPOU' });
        }
        evento(luta, { tipo: 'raio', lado: l.lado, slot: a.slot, x: m.x, y: m.y, acertou: acertou });
        mudarEstado(l, 'recuperacao', h.recuperacao);
        break;
      case 'teleporte':
        var d = a.destino || destinoTeleporte(luta, l, o, true);
        var x0 = l.x, y0 = l.y;
        if (d && A.dentro(luta.arena, d.x, d.y, B.raio)) { l.x = d.x; l.y = d.y; }
        l.invulAte = luta.t + h.invulneravel;
        l.emboscadaAte = luta.t + h.janelaEmboscada;
        l.face = angulo(l, o);
        evento(luta, { tipo: 'teleporte', lado: l.lado, slot: a.slot, de: { x: x0, y: y0 }, para: { x: l.x, y: l.y } });
        mudarEstado(l, 'recuperacao', h.recuperacao);
        break;
      case 'area':
        evento(luta, { tipo: 'onda', lado: l.lado, slot: a.slot, x: l.x, y: l.y, raio: h.alcance });
        if (dist(l, o) <= h.alcance + B.raio) {
          aplicarDano(luta, l, o, info(l, a, { dano: h.dano, empurrao: h.empurrao, atordoa: h.atordoa, origem: { x: l.x, y: l.y }, refletivel: false }));
        }
        mudarEstado(l, 'recuperacao', h.recuperacao);
        break;
      case 'reflexo':
        a.disparou = false;
        mudarEstado(l, 'reflexo', h.ativo);
        evento(luta, { tipo: 'reflexo_inicio', lado: l.lado, slot: a.slot });
        break;
    }
  }

  function mirar(l, o, vel) {
    var d = dist(l, o), tempo = d / vel;
    // antecipação parcial: movimentos laterais ainda conseguem desviar
    var px = o.x + o.vx * tempo * 0.55, py = o.y + o.vy * tempo * 0.55;
    return Math.atan2(py - l.y, px - l.x);
  }

  function dispararProjetil(luta, l, ang, vel, raio, alcance, inf) {
    inf.dono0 = l.lado;
    var sx = l.x + Math.cos(ang) * 0.45, sy = l.y + Math.sin(ang) * 0.45;
    luta.projeteis.push({ x: sx, y: sy, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, raio: raio,
      resta: alcance, alcance0: alcance, dono: l.lado, info: inf, idade: 0, rastro: [] });
    evento(luta, { tipo: 'disparo', lado: l.lado, x: sx, y: sy, ang: ang, forte: inf.tipo === 'carregado', hab: inf.hab || null, slot: inf.slot });
  }

  function golpeCorpoACorpo(luta, l, alcance, meioArcoGraus, inf, aoAcertar) {
    var o = oponente(luta, l);
    var d = dist(l, o) - B.raio;
    if (d > alcance) return false;
    if (Math.abs(difAng(l.face, angulo(l, o))) > meioArcoGraus * Math.PI / 180) return false;
    if (!A.linhaDeVisao(luta.arena, l.x, l.y, o.x, o.y)) return false;
    inf.origem = { x: l.x, y: l.y };
    var r = aplicarDano(luta, l, o, inf);
    if (r && aoAcertar) aoAcertar();
    return r;
  }

  function criarBarreira(luta, l, o, h, slot) {
    var ang = angulo(l, o);
    var cx = l.x + Math.cos(ang) * h.distancia, cy = l.y + Math.sin(ang) * h.distancia;
    var px = -Math.sin(ang), py = Math.cos(ang);
    var bar = { vida: h.vidaBarreira, max: h.vidaBarreira, fim: luta.t + h.duracao, dono: l.lado, slot: slot, casas: [] };
    var meia = (h.largura - 1) / 2;
    for (var k = -meia; k <= meia; k++) {
      var tx = Math.floor(cx + px * k), ty = Math.floor(cy + py * k);
      if (A.bloqueiaPasso(luta.arena, tx, ty)) continue;
      var idx = ty * luta.arena.w + tx;
      if (bar.casas.indexOf(idx) >= 0) continue;
      // não prende ninguém dentro
      var ocupado = luta.lutadores.some(function (f) {
        return f.x + B.raio > tx && f.x - B.raio < tx + 1 && f.y + B.raio > ty && f.y - B.raio < ty + 1;
      });
      if (ocupado) continue;
      bar.casas.push(idx); luta.arena.temp[idx] = bar;
    }
    if (bar.casas.length) {
      luta.barreiras.push(bar);
      evento(luta, { tipo: 'barreira', lado: l.lado, slot: slot, casas: bar.casas.slice() });
    }
  }

  function removerBarreira(luta, bar, quebrou) {
    bar.casas.forEach(function (i) { delete luta.arena.temp[i]; });
    luta.barreiras.splice(luta.barreiras.indexOf(bar), 1);
    evento(luta, { tipo: quebrou ? 'barreira_quebrou' : 'barreira_fim', casas: bar.casas, w: luta.arena.w });
  }

  function destinoTeleporte(luta, l, o, ofensivo) {
    var h = R.habilidade('teleporte_curto'), melhor = null, melhorNota = -1e9;
    for (var k = 0; k < 16; k++) {
      var ang = k / 16 * Math.PI * 2, x = l.x + Math.cos(ang) * h.alcance, y = l.y + Math.sin(ang) * h.alcance;
      if (!A.dentro(luta.arena, x, y, B.raio + 0.05)) continue;
      var d = Math.sqrt((x - o.x) * (x - o.x) + (y - o.y) * (y - o.y));
      if (d < 0.9) continue;
      var nota;
      if (ofensivo) {
        // ficar perto e de lado/atrás do adversário, com linha de visão
        var lateral = Math.abs(difAng(o.face, Math.atan2(y - o.y, x - o.x)));
        nota = -Math.abs(d - 1.2) * 2 + lateral + (A.linhaDeVisao(luta.arena, x, y, o.x, o.y) ? 1 : -3);
      } else {
        nota = d + (A.linhaDeVisao(luta.arena, x, y, o.x, o.y) ? 0 : 2.5);
      }
      if (nota > melhorNota) { melhorNota = nota; melhor = { x: x, y: y }; }
    }
    return melhor;
  }

  // ---------- dano ----------

  // Devolve true se causou dano (mesmo que parcialmente bloqueado)
  function aplicarDano(luta, atk, alvo, inf) {
    if (alvo.estado === 'derrotado' || luta.fim) return false;
    var origem = inf.origem || { x: atk.x, y: atk.y };
    if (luta.t < alvo.invulAte) {
      alvo.est2.esquivasOk++; alvo.ia.esquivou = luta.t;
      evento(luta, { tipo: 'rotulo', x: alvo.x, y: alvo.y, texto: 'ESQUIVA' });
      if (alvo.est2.esquivasOk === 1) momento(luta, alvo.nome + ' esquivou no último instante', 1);
      return false;
    }
    // Reflexo Espelhado
    if (alvo.estado === 'reflexo' && (inf.tipo === 'espada' || inf.corpo)) {
      var hr = alvo.acao.hab; alvo.acao.disparou = true; alvo.est2.refletidos++;
      evento(luta, { tipo: 'reflexo', lado: alvo.lado, x: alvo.x, y: alvo.y });
      aplicarDano(luta, alvo, atk, { dano: hr.dano, elemento: hr.elemento, tipo: 'hab', slot: alvo.acao.slot, atordoa: hr.atordoa, empurrao: 0.8, origem: { x: alvo.x, y: alvo.y }, refletivel: false });
      momento(luta, alvo.nome + ' refletiu o golpe de ' + atk.nome, 2);
      return false;
    }

    var dano = inf.dano;
    var mult = 1, rotulo = null;
    if (inf.elemento) {
      var me = R.multiplicadorElemental(inf.elemento, alvo.elemento);
      mult *= me;
      if (me > 1) rotulo = 'EFICAZ';
      else if (me < 1) rotulo = 'RESISTIU';
    }
    if (atk.emboscadaAte > luta.t && inf.tipo !== 'hab' || (atk.emboscadaAte > luta.t && inf.slot !== undefined && atk.habs[inf.slot].tipo !== 'teleporte')) {
      mult *= R.habilidade('teleporte_curto').emboscada; rotulo = 'EMBOSCADA'; atk.emboscadaAte = 0;
    }
    var foiContra = aberto(alvo);
    if (foiContra) { mult *= B.contraAtaque; rotulo = 'CONTRA-ATAQUE'; }
    dano *= mult;

    // escudo
    var angAtaque = Math.atan2(origem.y - alvo.y, origem.x - alvo.x);
    var deFrente = Math.abs(difAng(alvo.face, angAtaque)) <= B.escudo.meioAngulo * Math.PI / 180;
    if (alvo.escudo && deFrente && inf.bloqueavel !== false && luta.t - alvo.escudoDesde >= B.escudo.ergue) {
      var bloq = dano * B.escudo.reducao;
      var perfeito = luta.t - alvo.escudoDesde <= B.escudo.janelaPerfeita + B.escudo.ergue && (inf.tipo === 'espada' || inf.corpo);
      alvo.est2.bloqueios++; alvo.est2.danoBloqueado += bloq; alvo.ia.bloqueou = luta.t;
      gastar(alvo, bloq * B.escudo.custoPorDano);
      dano -= bloq;
      evento(luta, { tipo: 'bloqueio', lado: alvo.lado, x: alvo.x, y: alvo.y, ang: angAtaque, perfeito: perfeito });
      if (perfeito) {
        alvo.est2.bloqueiosPerfeitos++;
        cancelar(luta, atk); mudarEstado(atk, 'atordoado', B.escudo.atordoaPerfeito);
        evento(luta, { tipo: 'rotulo', x: atk.x, y: atk.y, texto: 'DEFESA PERFEITA' });
        momento(luta, alvo.nome + ' fez uma defesa perfeita e abriu ' + atk.nome, 2);
      }
      if (alvo.energia <= 0) {
        alvo.escudo = false; alvo.est2.quebrasGuarda++;
        cancelar(luta, alvo); mudarEstado(alvo, 'atordoado', B.escudo.quebra);
        evento(luta, { tipo: 'rotulo', x: alvo.x, y: alvo.y, texto: 'GUARDA QUEBRADA' });
        momento(luta, 'A guarda de ' + alvo.nome + ' quebrou sem energia', 2);
      }
      inf = Object.assign({}, inf, { empurrao: (inf.empurrao || 0) * 0.3, atordoa: 0 });
      rotulo = null;
    } else if (foiContra) {
      atk.est2.contraAtaques++;
      if (atk.est2.contraAtaques === 1) momento(luta, atk.nome + ' puniu uma abertura com um contra-ataque', 2);
    }

    dano = Math.min(Math.round(dano), Math.ceil(alvo.vida));
    alvo.vida = Math.max(0, alvo.vida - dano);
    atk.est2.danoCausado += dano; alvo.est2.danoRecebido += dano;
    if (inf.tipo === 'hab' && inf.slot !== undefined) { atk.est2.habDano[inf.slot] += dano; }
    alvo.anim.flash = 0.12; alvo.anim.dano = 0.3; alvo.anim.danoDe = angAtaque; alvo.anim.danoForte = dano >= 90;

    // empurrão
    if (inf.empurrao) {
      var ex = Math.cos(angAtaque + Math.PI), ey = Math.sin(angAtaque + Math.PI);
      A.mover(luta.arena, alvo, ex * inf.empurrao, ey * inf.empurrao, B.raio);
    }
    if (inf.lento) { alvo.lentoAte = luta.t + inf.tempoLento; alvo.lentoFator = 1 - inf.lento; }
    // golpe forte e limpo derruba: caído -> levantando (invulnerável), sem combos infinitos
    var bloqueou = alvo.escudo && deFrente && inf.bloqueavel !== false;
    if (!bloqueou && alvo.vida > 0 && (dano >= B.queda.limiar || (inf.empurrao || 0) >= B.queda.empurrao)) {
      if (alvo.estado === 'preparo' || alvo.estado === 'canal') alvo.est2.interrompido++;
      cancelar(luta, alvo); alvo.escudo = false;
      mudarEstado(alvo, 'caido', B.queda.caido); alvo.invulAte = luta.t + B.queda.caido + B.queda.levantar;
      alvo.est2.quedas = (alvo.est2.quedas || 0) + 1; atk.est2.derrubou = (atk.est2.derrubou || 0) + 1;
      evento(luta, { tipo: 'queda', lado: alvo.lado, x: alvo.x, y: alvo.y });
      inf = Object.assign({}, inf, { atordoa: 0 });
    }
    // atordoamento interrompe preparos
    if (inf.atordoa && alvo.vida > 0) {
      if (alvo.estado === 'preparo' || alvo.estado === 'canal') {
        alvo.est2.interrompido++;
        evento(luta, { tipo: 'rotulo', x: alvo.x, y: alvo.y, texto: 'INTERROMPIDO' });
      }
      cancelar(luta, alvo);
      alvo.escudo = false;
      mudarEstado(alvo, 'atordoado', inf.atordoa);
    }
    evento(luta, { tipo: 'golpe', lado: alvo.lado, x: alvo.x, y: alvo.y, dano: dano, rotulo: rotulo,
      elemento: inf.elemento || null, fonte: inf.tipo, forte: dano >= 100 });
    if (dano >= 60) luta.pausa = Math.min(0.09, 0.03 + dano / 3000);

    if (alvo.vida <= 0) {
      cancelar(luta, alvo); mudarEstado(alvo, 'derrotado', 99);
      encerrar(luta, atk.lado, 'nocaute');
      momento(luta, atk.nome + ' venceu com ' + nomeFonte(atk, inf), 3);
    }
    return true;
  }

  function nomeFonte(l, inf) {
    if (inf.tipo === 'espada') return 'um golpe de espada';
    if (inf.tipo === 'canhao') return 'um tiro do canhão';
    if (inf.tipo === 'carregado') return 'um tiro carregado';
    if (inf.tipo === 'hab' && inf.slot !== undefined) return l.p.habilidades[inf.slot].nome;
    return 'um golpe';
  }

  function cancelar(luta, l) {
    l.acao = null; l.dash = null;
    if (l.estado !== 'derrotado') { l.estado = 'livre'; l.t = 0; }
  }

  function encerrar(luta, vencedor, motivo) {
    if (luta.fim) return;
    luta.fim = { vencedor: vencedor, motivo: motivo, t: luta.t };
    var v = luta.lutadores[vencedor];
    if (vencedor >= 0 && v.estado !== 'derrotado') { cancelar(luta, v); mudarEstado(v, 'vitoria', 99); }
    evento(luta, { tipo: 'fim', vencedor: vencedor, motivo: motivo });
  }

  // ---------- passo ----------

  function pedirCartucho(luta, lado, slot) {
    var l = luta.lutadores[lado];
    if (luta.fim || !l.habs[slot]) return false;
    luta.registro.push({ t: Math.round(luta.t * 60), lado: lado, slot: slot });
    l.pedido = { slot: slot, desde: luta.t };
    l.est2.pedidos.feitos++;
    evento(luta, { tipo: 'pedido', lado: lado, slot: slot });
    return true;
  }

  function passo(luta) {
    luta.quadro++;
    // roteiro (replay)
    while (luta.roteiro.length && luta.roteiro[0].t <= Math.round(luta.t * 60)) {
      var r = luta.roteiro.shift();
      pedirCartucho(luta, r.lado, r.slot);
    }
    if (luta.inicio > 0) { luta.inicio -= DT; if (luta.inicio <= 0) evento(luta, { tipo: 'comecar' }); return; }
    if (luta.pausa > 0) { luta.pausa -= DT; return; }
    luta.t += DT;
    if (luta.fim) { luta.tFim += DT; luta.lutadores.forEach(function (l) { animar(l, 0, 0); l.t += DT; }); return; }

    luta.lutadores.forEach(function (l) { atualizar(luta, l); });
    separar(luta);
    atualizarProjeteis(luta);
    for (var i = luta.barreiras.length - 1; i >= 0; i--) if (luta.t >= luta.barreiras[i].fim) removerBarreira(luta, luta.barreiras[i], false);

    if (!luta.fim && luta.t >= B.tempoLimite) {
      var a = luta.lutadores[0], b = luta.lutadores[1];
      encerrar(luta, a.vida === b.vida ? -1 : (a.vida > b.vida ? 0 : 1), 'tempo');
      momento(luta, 'O tempo acabou', 2);
    }
  }

  function atualizar(luta, l) {
    var o = oponente(luta, l);
    for (var k in l.cds) if (l.cds[k] > 0) l.cds[k] -= DT;
    l.anim.flash = Math.max(0, l.anim.flash - DT); l.anim.dano = Math.max(0, l.anim.dano - DT);
    // energia
    if (l.escudo) gastar(l, B.escudo.consumo * DT);
    else if (l.pausaRegen > 0) l.pausaRegen -= DT;
    // correr (acima do passo de andar) regenera menos energia: fugir o tempo todo tem custo — igual para todos
    else l.energia = Math.min(B.energia, l.energia + B.regenEnergia * (l.anim.vel > B.marcha.andar + 0.3 ? B.regenCorrendo : 1) * DT);
    if (l.escudo && l.energia <= 0) { l.escudo = false; }

    // pedido expira
    if (l.pedido && luta.t - l.pedido.desde > 5) {
      l.est2.pedidos.expirados++;
      evento(luta, { tipo: 'pedido_expirou', lado: l.lado, slot: l.pedido.slot });
      l.pedido = null;
    }
    // estatísticas de posição
    var d = dist(l, o);
    l.est2.distanciaMedia += d; l.est2.amostrasDist++;
    if (l.vida / B.vida < l.est2.vidaMin) l.est2.vidaMin = l.vida / B.vida;
    if (!A.linhaDeVisao(luta.arena, l.x, l.y, o.x, o.y)) l.est2.tempoSemVisao += DT;
    // janelas de punição: o adversário ficou vulnerável ao alcance e ninguém o acertou?
    var vulneravel = (aberto(o) || o.estado === 'caido' || o.estado === 'levantando') && d < 4.5 && o.estado !== 'derrotado';
    var jan = l.ia.janela;
    if (vulneravel) { if (!jan) l.ia.janela = { t: luta.t, fimV: 0, dano: o.est2.danoRecebido }; else jan.fimV = 0; }
    else if (jan) {
      // tolerância de 0,5s para o golpe/projétil lançado na janela chegar
      if (!jan.fimV) jan.fimV = luta.t;
      var acertou = o.est2.danoRecebido > jan.dano;
      if (acertou || luta.t - jan.fimV > 0.5) {
        if (jan.fimV - jan.t >= 0.35) {
          if (acertou) l.est2.oportunidadesAproveitadas++;
          else { l.est2.oportunidadesPerdidas++; if (l.est2.oportunidadesPerdidas <= 3) momento(luta, l.nome + ' deixou passar uma abertura de ' + o.nome, 0.6); }
        }
        l.ia.janela = null;
      }
    }

    l.t += DT;
    var vx = 0, vy = 0;
    switch (l.estado) {
      case 'livre':
        var dec = root.NexoIA.decidir(luta, l);
        if (dec.acao && iniciarAcao(luta, l, dec.acao)) break;
        if (dec.escudo && l.energia > 4) {
          if (!l.escudo) { l.escudo = true; l.escudoDesde = luta.t; evento(luta, { tipo: 'escudo', lado: l.lado }); }
        } else l.escudo = false;
        // velocidade desejada: marcha do estilo (correr/andar) ou recuo olhando o adversário
        var dvx = 0, dvy = 0, ritmo = dec.ritmo || l.est.ritmo;
        if (dec.mover) {
          var dx = dec.mover.x - l.x, dy = dec.mover.y - l.y, dd = Math.sqrt(dx * dx + dy * dy);
          if (dd > 0.05) {
            var ox = o.x - l.x, oy = o.y - l.y, od = Math.sqrt(ox * ox + oy * oy) || 1;
            if ((dx * ox + dy * oy) / (dd * od) < -0.35 && ritmo !== 'correr') ritmo = 'recuar';
            var v = velocidade(luta, l, ritmo);
            var alvoV = Math.min(v, dd * 6); // freia ao chegar
            dvx = dx / dd * alvoV; dvy = dy / dd * alvoV;
          }
        }
        l.anim.ritmo = ritmo;
        acelerar(l, dvx, dvy, B.aceleracao);
        vx = l.mvx; vy = l.mvy;
        if (vx || vy) A.mover(luta.arena, l, vx * DT, vy * DT, B.raio);
        // olha para o adversário; se não o vê e está correndo, olha para onde vai
        var veAdv = A.linhaDeVisao(luta.arena, l.x, l.y, o.x, o.y);
        var alvoFace = veAdv || (vx * vx + vy * vy < 1) ? angulo(l, o) : Math.atan2(vy, vx);
        girar(l, alvoFace, 9);
        break;
      case 'preparo':
        var a = l.acao;
        if (!a) { mudarEstado(l, 'livre'); break; }
        if (a.tipo === 'hab' && a.hab.tipo === 'raio' && l.dur - l.t > a.hab.travaAntes) { a.marca.x = o.x; a.marca.y = o.y; }
        girar(l, angulo(l, o), a.tipo === 'espada' ? 10 : 6);
        // espada: passo à frente durante o preparo (avanço com o golpe)
        if (a.tipo === 'espada' && dist(l, o) > B.raio * 2 + 0.35) {
          vx = Math.cos(l.face) * B.espada.avanco; vy = Math.sin(l.face) * B.espada.avanco;
          A.mover(luta.arena, l, vx * DT, vy * DT, B.raio); l.mvx = vx; l.mvy = vy;
        }
        if (l.t >= l.dur) executar(luta, l);
        break;
      case 'ativo':
        var at = l.acao;
        if (at && at.tipo === 'hab' && at.hab.tipo === 'combo') {
          var h = at.hab;
          var vel = h.avanco / 0.45;
          vx = Math.cos(l.face) * vel; vy = Math.sin(l.face) * vel;
          if (dist(l, o) > 0.85) A.mover(luta.arena, l, vx * DT, vy * DT, B.raio);
          girar(l, angulo(l, o), 4);
          if (at.golpe < h.golpes && l.t >= at.golpe * 0.15) {
            var acertou = golpeCorpoACorpo(luta, l, h.alcance, 60, info(l, at, { dano: h.dano, empurrao: 0.35, atordoa: 0.22, corpo: true }));
            if (acertou && !at.acertou) { at.acertou = true; l.est2.habAcertos[at.slot]++; }
            evento(luta, { tipo: 'corte', lado: l.lado, x: l.x, y: l.y, face: l.face, alcance: h.alcance, slot: at.slot, n: at.golpe });
            at.golpe++;
          }
          if (l.t >= l.dur) mudarEstado(l, 'recuperacao', h.recuperacao);
        } else if (l.t >= l.dur) {
          mudarEstado(l, 'recuperacao', l.acao ? l.acao.cfg.recuperacao : 0.2);
        }
        break;
      case 'canal':
        var c = l.acao, hc = c.hab;
        girar(l, angulo(l, o), 1.6);
        var ticksDevidos = Math.floor(l.t / (hc.duracao / hc.golpes));
        while (c.tick < Math.min(ticksDevidos, hc.golpes)) {
          c.tick++;
          var dco = dist(l, o) - B.raio;
          var dentroCone = dco <= hc.alcance && Math.abs(difAng(l.face, angulo(l, o))) <= hc.meioAngulo * Math.PI / 180 &&
            A.linhaDeVisao(luta.arena, l.x, l.y, o.x, o.y);
          if (dentroCone) {
            var ok = aplicarDano(luta, l, o, info(l, c, { dano: hc.dano, empurrao: 0.12, atordoa: 0, origem: { x: l.x, y: l.y }, refletivel: false }));
            if (ok && !c.acertou) { c.acertou = true; l.est2.habAcertos[c.slot]++; }
          }
        }
        if (l.t >= l.dur) mudarEstado(l, 'recuperacao', hc.recuperacao);
        break;
      case 'reflexo':
        if (l.t >= l.dur) {
          var dr = l.acao && l.acao.disparou;
          if (dr) l.est2.habAcertos[l.acao.slot]++;
          mudarEstado(l, 'recuperacao', dr ? 0.2 : l.acao.hab.recuperacao);
        }
        break;
      case 'esquiva':
        vx = l.dash.dx; vy = l.dash.dy;
        A.mover(luta.arena, l, vx * DT, vy * DT, B.raio);
        if (l.t >= l.dur) { l.dash = null; mudarEstado(l, 'recuperacao', B.esquiva.recuperacao * (1 + B.esquiva.fadigaRecuperacao * (l.fadigaEsq || 0))); }
        break;
      case 'recuperacao':
      case 'atordoado':
        if (l.t >= l.dur) { l.acao = null; mudarEstado(l, 'livre'); }
        break;
      case 'caido':
        if (l.t >= l.dur) mudarEstado(l, 'levantando', B.queda.levantar);
        break;
      case 'levantando':
        if (l.t >= l.dur) mudarEstado(l, 'livre');
        break;
    }
    // registra acertos de habilidade com dano em área/raio
    if (l.acao && l.acao.tipo === 'hab' && !l.acao.contou && l.est2.habDano[l.acao.slot] > l.acao.danoAntes && (l.acao.hab.tipo === 'raio' || l.acao.hab.tipo === 'area')) {
      l.acao.contou = true; l.est2.habAcertos[l.acao.slot]++;
    }
    var avancando = (l.estado === 'ativo' && l.acao && l.acao.tipo === 'hab') || (l.estado === 'preparo' && l.acao && l.acao.tipo === 'espada' && (vx || vy));
    if (l.estado !== 'livre' && l.estado !== 'esquiva' && !avancando) {
      // ao atacar ou ser atingido, o corpo ainda desliza um pouco antes de parar
      acelerar(l, 0, 0, 22);
      if (l.mvx || l.mvy) { A.mover(luta.arena, l, l.mvx * DT, l.mvy * DT, B.raio); vx = l.mvx; vy = l.mvy; }
    } else if (l.estado !== 'livre') { l.mvx = vx; l.mvy = vy; }
    animar(l, vx, vy);
    if (l.anim.vel > 2.5) l.est2.tempoCorrendo += DT; else if (l.anim.vel < 0.2) l.est2.tempoParado += DT;
  }

  function acelerar(l, alvoX, alvoY, acel) {
    var ax = alvoX - (l.mvx || 0), ay = alvoY - (l.mvy || 0), d = Math.sqrt(ax * ax + ay * ay), m = acel * DT;
    if (d <= m) { l.mvx = alvoX; l.mvy = alvoY; }
    else { l.mvx = (l.mvx || 0) + ax / d * m; l.mvy = (l.mvy || 0) + ay / d * m; }
    if (Math.abs(l.mvx) < 1e-3) l.mvx = 0; if (Math.abs(l.mvy) < 1e-3) l.mvy = 0;
  }

  // passada sincronizada com o deslocamento: um ciclo de pernas a cada 1,25 casa andando, 2 casas correndo
  function animar(l, vx, vy) {
    l.vx = vx; l.vy = vy;
    var v = Math.sqrt(vx * vx + vy * vy);
    l.anim.vel = v;
    var passada = v > 2.5 ? 2.0 : 1.25;
    // andar para trás (em relação ao rosto) gira o ciclo ao contrário
    var frente = v > 0.05 ? (vx * Math.cos(l.face) + vy * Math.sin(l.face)) / v : 1;
    l.anim.frente = frente;
    l.anim.passo += (frente < -0.3 ? -1 : 1) * v * DT / passada;
  }

  function girar(l, alvo, vel) {
    var d = difAng(l.face, alvo), m = vel * DT;
    l.face += Math.max(-m, Math.min(m, d));
  }

  function separar(luta) {
    var a = luta.lutadores[0], b = luta.lutadores[1];
    var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy), min = B.raio * 2;
    if (d < min && d > 1e-6) {
      var e = (min - d) / 2;
      A.mover(luta.arena, a, -dx / d * e, -dy / d * e, B.raio);
      A.mover(luta.arena, b, dx / d * e, dy / d * e, B.raio);
    }
  }

  function atualizarProjeteis(luta) {
    var ar = luta.arena;
    for (var i = luta.projeteis.length - 1; i >= 0; i--) {
      var p = luta.projeteis[i], removido = false;
      var sub = 3;
      for (var s = 0; s < sub && !removido; s++) {
        p.x += p.vx * DT / sub; p.y += p.vy * DT / sub;
        p.resta -= Math.sqrt(p.vx * p.vx + p.vy * p.vy) * DT / sub;
        // obstáculo / barreira
        var ix = Math.floor(p.x), iy = Math.floor(p.y);
        if (A.ehSolido(ar, ix, iy)) {
          var bar = A.barreiraEm(ar, p.x, p.y);
          if (bar) {
            bar.vida -= p.info.dano;
            evento(luta, { tipo: 'impacto_barreira', x: p.x, y: p.y });
            if (bar.vida <= 0) removerBarreira(luta, bar, true);
          }
          evento(luta, { tipo: 'impacto', x: p.x, y: p.y, forte: p.info.tipo === 'carregado' });
          removido = true; break;
        }
        var alvo = luta.lutadores[1 - p.dono];
        var dx = alvo.x - p.x, dy = alvo.y - p.y;
        if (dx * dx + dy * dy <= (B.raio + p.raio) * (B.raio + p.raio) && alvo.estado !== 'derrotado') {
          if (alvo.estado === 'reflexo' && p.info.refletivel) {
            // devolve o tiro
            p.vx = -p.vx; p.vy = -p.vy; p.dono = alvo.lado; p.resta = 9; p.alcance0 = 9;
            p.x += p.vx * DT; p.y += p.vy * DT;
            alvo.acao.disparou = true; alvo.est2.refletidos++;
            evento(luta, { tipo: 'reflexo', lado: alvo.lado, x: alvo.x, y: alvo.y });
            momento(luta, alvo.nome + ' refletiu um tiro de volta', 2);
            break;
          }
          var atk = luta.lutadores[p.dono];
          var inf = Object.assign({}, p.info, { origem: { x: p.x - p.vx * 0.05, y: p.y - p.vy * 0.05 } });
          // dispersão: quanto mais longe o tiro viajou, menos dano
          var dsp = B.dispersao, percorrido = p.alcance0 - p.resta;
          inf.dano *= 1 - dsp.perda * Math.max(0, Math.min(1, (percorrido - dsp.inicio) / (dsp.fim - dsp.inicio)));
          var acertou = aplicarDano(luta, atk, alvo, inf);
          if (acertou) {
            if (inf.tipo === 'canhao' || inf.tipo === 'carregado') atk.est2.acertos[inf.tipo]++;
            if (inf.tipo === 'hab') atk.est2.habAcertos[inf.slot]++;
            evento(luta, { tipo: 'impacto', x: p.x, y: p.y, forte: inf.dano >= 100 });
            removido = true;
          } else if (luta.t < alvo.invulAte) {
            // atravessa quem esquivou
          } else removido = true;
        }
        if (p.resta <= 0) removido = true;
      }
      p.idade += DT;
      if (removido || luta.fim) luta.projeteis.splice(i, 1);
    }
  }

  // Simula uma luta inteira sem desenhar (testes, duelo assíncrono rápido)
  function simular(op, maxSeg) {
    var luta = criarLuta(Object.assign({ contagem: false }, op));
    var lim = (maxSeg || B.tempoLimite + 8) * 60;
    for (var i = 0; i < lim && !luta.fim; i++) passo(luta);
    return luta;
  }

  var api = {
    DT: DT, criarLuta: criarLuta, passo: passo, pedirCartucho: pedirCartucho, simular: simular,
    oponente: oponente, dist: dist, angulo: angulo, difAng: difAng, aberto: aberto, pronto: pronto,
    destinoTeleporte: destinoTeleporte, velocidade: velocidade
  };
  root.NexoMotor = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
