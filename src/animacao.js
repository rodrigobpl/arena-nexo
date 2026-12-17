/*
 * NEXO — Sistema universal de animações
 *
 * Um único sistema para QUALQUER personagem: recebe GIFs, sequências PNG,
 * a folha 6x9 antiga ou uma folha com manifesto, analisa cada quadro
 * (limites, ponto de apoio dos pés, direção) e monta um "pacote" com os
 * 21 estados universais. Em jogo, o Animador escolhe o estado a partir do
 * motor e sincroniza: passada com o deslocamento real e quadro de impacto
 * com o instante exato em que o motor aplica o golpe.
 *
 * Pacote = { versao, tamanho, altura, origem, provisorio, clipes: { ESTADO: clipe } }
 * Clipe  = { estado, quadros:[canvas], duracoes:[ms], caixas:[{x,y,w,h}], eventos:{impacto?}, loop, sinc }
 * Todos os quadros normalizados num quadrado `tamanho`, pés em (tamanho/2, tamanho*BASE).
 */
(function (root) {
  'use strict';

  var TAM = 160, BASE = 0.94;

  var ESTADOS = ['IDLE', 'WALK', 'RUN', 'RETREAT', 'DASH', 'DODGE', 'TURN', 'GUARD', 'PARRY', 'SWORD_ATTACK',
    'CANNON_CHARGE', 'CANNON_FIRE', 'SPECIAL_START', 'SPECIAL_ACTIVE', 'SPECIAL_RECOVERY', 'HIT', 'KNOCKBACK',
    'FALL', 'GET_UP', 'VICTORY', 'DEFEAT'];

  // sinc: 'passada' = quadro pela fase do passo; 'acao' = esticado na duração do motor; 'tempo' = durações próprias
  var META = {
    IDLE: { loop: true, sinc: 'tempo', desc: 'parado em guarda, respirando' },
    WALK: { loop: true, sinc: 'passada', desc: 'ciclo de caminhada (o último quadro encaixa no primeiro)' },
    RUN: { loop: true, sinc: 'passada', desc: 'ciclo de corrida, corpo inclinado' },
    RETREAT: { loop: true, sinc: 'passada', desc: 'andando de costas, olhando para o adversário' },
    DASH: { loop: false, sinc: 'acao', desc: 'arrancada curta para a frente' },
    DODGE: { loop: false, sinc: 'acao', desc: 'esquiva lateral rápida' },
    TURN: { loop: false, sinc: 'tempo', desc: 'virando de lado (2 a 4 quadros)' },
    GUARD: { loop: true, sinc: 'tempo', desc: 'escudo erguido' },
    PARRY: { loop: false, sinc: 'acao', desc: 'defesa no tempo certo / postura de reflexo' },
    SWORD_ATTACK: { loop: false, sinc: 'acao', desc: 'preparo + golpe de espada + acompanhamento', eventos: ['impacto'] },
    CANNON_CHARGE: { loop: false, sinc: 'acao', desc: 'mira e carga do canhão' },
    CANNON_FIRE: { loop: false, sinc: 'acao', desc: 'disparo e recuo do braço', eventos: ['disparo'] },
    SPECIAL_START: { loop: false, sinc: 'acao', desc: 'gesto de ativação da habilidade' },
    SPECIAL_ACTIVE: { loop: true, sinc: 'tempo', desc: 'habilidade em execução' },
    SPECIAL_RECOVERY: { loop: false, sinc: 'acao', desc: 'voltando à guarda depois da habilidade' },
    HIT: { loop: false, sinc: 'acao', desc: 'reação a um golpe leve' },
    KNOCKBACK: { loop: false, sinc: 'acao', desc: 'empurrado para trás por um golpe forte' },
    FALL: { loop: false, sinc: 'acao', desc: 'caindo no chão' },
    GET_UP: { loop: false, sinc: 'acao', desc: 'levantando do chão' },
    VICTORY: { loop: true, sinc: 'tempo', desc: 'comemoração' },
    DEFEAT: { loop: false, sinc: 'tempo', desc: 'derrotado (o último quadro fica parado)' }
  };

  // Aproximações quando um estado não foi enviado. "~" = tocar ao contrário.
  var SUBSTITUTOS = {
    WALK: ['RUN', 'IDLE'], RUN: ['WALK', 'IDLE'], RETREAT: ['~WALK', '~RUN', 'IDLE'], DASH: ['RUN', 'DODGE', 'WALK', 'IDLE'],
    DODGE: ['DASH', 'RUN', 'IDLE'], TURN: ['IDLE'], GUARD: ['PARRY', 'IDLE'], PARRY: ['GUARD', 'IDLE'],
    SWORD_ATTACK: ['SPECIAL_START', 'IDLE'], CANNON_CHARGE: ['SPECIAL_START', 'CANNON_FIRE', 'IDLE'],
    CANNON_FIRE: ['SPECIAL_ACTIVE', 'CANNON_CHARGE', 'IDLE'], SPECIAL_START: ['CANNON_CHARGE', 'SWORD_ATTACK', 'IDLE'],
    SPECIAL_ACTIVE: ['SPECIAL_START', 'CANNON_FIRE', 'IDLE'], SPECIAL_RECOVERY: ['~SPECIAL_START', 'IDLE'],
    HIT: ['KNOCKBACK', 'IDLE'], KNOCKBACK: ['HIT', 'FALL', 'IDLE'], FALL: ['DEFEAT', 'KNOCKBACK', 'HIT', 'IDLE'],
    GET_UP: ['~FALL', '~DEFEAT', 'IDLE'], VICTORY: ['IDLE'], DEFEAT: ['FALL', 'HIT', 'IDLE'], IDLE: []
  };

  // Nomes de arquivo aceitos para cada estado (português e inglês)
  var APELIDOS = {
    IDLE: ['idle', 'parado', 'espera', 'guarda_parado', 'stand'], WALK: ['walk', 'andar', 'caminhada', 'caminhar'],
    RUN: ['run', 'correr', 'corrida'], RETREAT: ['retreat', 'recuar', 'recuo', 'back'], DASH: ['dash', 'investida', 'arrancada'],
    DODGE: ['dodge', 'esquiva', 'esquivar'], TURN: ['turn', 'virar', 'virada'], GUARD: ['guard', 'defesa', 'escudo', 'block'],
    PARRY: ['parry', 'aparar', 'defesa_perfeita'], SWORD_ATTACK: ['sword_attack', 'sword', 'espada', 'ataque', 'attack', 'golpe'],
    CANNON_CHARGE: ['cannon_charge', 'carga', 'carregar', 'mira'], CANNON_FIRE: ['cannon_fire', 'tiro', 'disparo', 'fire', 'shoot'],
    SPECIAL_START: ['special_start', 'especial_inicio', 'ativacao', 'cast'], SPECIAL_ACTIVE: ['special_active', 'especial', 'especial_ativo'],
    SPECIAL_RECOVERY: ['special_recovery', 'especial_fim', 'recuperacao'], HIT: ['hit', 'dano', 'hurt'],
    KNOCKBACK: ['knockback', 'empurrao', 'repelido'], FALL: ['fall', 'queda', 'cair'], GET_UP: ['get_up', 'getup', 'levantar'],
    VICTORY: ['victory', 'vitoria', 'win'], DEFEAT: ['defeat', 'derrota', 'ko', 'lose']
  };

  function estadoDoNome(nome) {
    var base = String(nome || '').toLowerCase().replace(/^.*[\\/]/, '').replace(/\.(gif|png|webp)$/, '')
      .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[\s-]+/g, '_').replace(/_?\d+$/, '');
    for (var e in APELIDOS) if (APELIDOS[e].indexOf(base) >= 0 || base === e.toLowerCase()) return e;
    return null;
  }
  function numeroDoNome(nome) { var m = String(nome).match(/(\d+)\.(png|webp)$/i); return m ? parseInt(m[1], 10) : 0; }

  // ---------- análise e normalização ----------
  function novoCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function analisarQuadro(c) {
    var w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    var x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    // pés: centro dos pixels opacos na faixa de baixo (8% da altura do corpo)
    var faixa = Math.max(2, Math.round((y1 - y0) * 0.08)), sx = 0, n = 0;
    for (var yy = y1 - faixa; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) if (d[(yy * w + xx) * 4 + 3] > 24) { sx += xx; n++; }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, pe: { x: n ? sx / n : (x0 + x1) / 2, y: y1 } };
  }
  function mediana(v) { var s = v.slice().sort(function (a, b) { return a - b; }); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  function temFundoSolido(c) {
    var w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, t = 0, n = 0;
    for (var x = 0; x < w; x += 3) { n += 2; if (d[x * 4 + 3] < 200) t++; if (d[((h - 1) * w + x) * 4 + 3] < 200) t++; }
    return t / n < 0.5;
  }

  /*
   * Monta um pacote a partir de quadros brutos por estado.
   * brutos = { ESTADO: { quadros:[canvas], duracoes:[ms]?, eventos?, loop?, olha? } }, op = { origem, olha, provisorio }
   */
  function montarPacote(brutos, op) {
    op = op || {};
    var info = {}, alturas = [], avisos = [];
    Object.keys(brutos).forEach(function (e) {
      var b = brutos[e];
      b.quadros = b.quadros.map(function (q) {
        if (temFundoSolido(q) && root.NexoImagens) { var c = novoCanvas(q.width, q.height); c.getContext('2d').drawImage(q, 0, 0); (root.NexoImagens.removerFundoAnim || root.NexoImagens.removerFundo)(c); return c; }
        return q;
      });
      info[e] = b.quadros.map(analisarQuadro);
    });
    /*
     * Escala. Arquivos exportados no MESMO tamanho de tela são considerados na mesma escala (só uma escala para todos,
     * preservando agachar/cair). Arquivos com tamanho de tela diferente (ex.: idle 724x362 e o resto 512x512) ganham um
     * fator próprio: a maior altura dos quadros "em pé" desse grupo é igualada à do grupo principal.
     */
    var EM_PE = ['IDLE', 'WALK', 'RETREAT', 'GUARD', 'PARRY', 'TURN', 'SWORD_ATTACK', 'CANNON_CHARGE', 'CANNON_FIRE', 'DODGE', 'DASH',
      'SPECIAL_START', 'SPECIAL_RECOVERY', 'HIT', 'KNOCKBACK', 'FALL', 'GET_UP', 'VICTORY', 'DEFEAT'];
    var grupos = {};
    Object.keys(brutos).forEach(function (e) {
      var q0 = brutos[e].quadros[0], k = q0 ? q0.width + 'x' + q0.height : '?';
      (grupos[k] = grupos[k] || []).push(e);
    });
    function alturaEmPe(lista) {
      var hs = lista.filter(function (e) { return EM_PE.indexOf(e) >= 0; }).map(function (e) { return Math.max.apply(null, info[e].map(function (a) { return a ? a.h : 0; })); }).filter(Boolean);
      if (!hs.length) hs = lista.map(function (e) { return Math.max.apply(null, info[e].map(function (a) { return a ? a.h : 0; })); }).filter(Boolean);
      return mediana(hs);
    }
    var chaves = Object.keys(grupos).sort(function (a, b) { return grupos[b].length - grupos[a].length; });
    var altRef = alturaEmPe(grupos[chaves[0]]) || TAM * 0.8;
    var escala = (TAM * 0.78) / altRef, fatorClipe = {};
    chaves.forEach(function (k, gi) {
      var f = gi === 0 ? 1 : altRef / (alturaEmPe(grupos[k]) || altRef);
      grupos[k].forEach(function (e) { fatorClipe[e] = f; });
      if (gi > 0 && Math.abs(f - 1) > 0.08) avisos.push(grupos[k].map(function (e) { return e.toLowerCase(); }).join(', ') + ' veio em outro tamanho de imagem (' + k + '): ajustei a escala ×' + f.toFixed(2) + ' para combinar com o resto.');
    });
    if (chaves.length > 1) alturas.push(altRef);

    // direção: o golpe de espada (ou o disparo) se estende para o lado para onde o personagem olha
    var olha = op.olha || null;
    if (!olha) {
      var ref = info.SWORD_ATTACK || info.CANNON_FIRE || info.DASH || null, esq = 0, dir = 0;
      if (ref) ref.forEach(function (a) { if (a) { esq = Math.max(esq, a.pe.x - a.x); dir = Math.max(dir, a.x + a.w - a.pe.x); } });
      olha = esq > dir * 1.25 ? 'esquerda' : 'direita';
      if (!ref) avisos.push('Sem golpe de espada ou disparo para detectar a direção: considerei que o personagem olha para a direita.');
    }
    var inverter = olha === 'esquerda';

    var clipes = {};
    Object.keys(brutos).forEach(function (e) {
      var b = brutos[e], meta = META[e], qs = [], caixas = [], dur = [], escalaE = escala * (fatorClipe[e] || 1);
      // âncora comum do clipe: mediana dos pés (evita "tremer" quadro a quadro)
      var pes = info[e].filter(Boolean).map(function (a) { return a.pe; });
      var peX = mediana(pes.map(function (p) { return p.x; })), peY = mediana(pes.map(function (p) { return p.y; }));
      b.quadros.forEach(function (q, i) {
        var c = novoCanvas(TAM, TAM), g = c.getContext('2d');
        g.imageSmoothingEnabled = escalaE < 1;
        g.translate(TAM / 2, TAM * BASE);
        if (inverter) g.scale(-1, 1);
        g.scale(escalaE, escalaE);
        g.drawImage(q, -peX, -peY);
        qs.push(c);
        var a = info[e][i];
        caixas.push(a ? { x: TAM / 2 + (inverter ? -(a.x + a.w - peX) : a.x - peX) * escalaE, y: TAM * BASE + (a.y - peY) * escalaE, w: a.w * escalaE, h: a.h * escalaE } : null);
        dur.push(b.duracoes && b.duracoes[i] ? b.duracoes[i] : 100);
      });
      var ev = b.eventos || {};
      if (e === 'SWORD_ATTACK' && ev.impacto === undefined) ev.impacto = quadroMaisEsticado(caixas);
      if (e === 'CANNON_FIRE' && ev.disparo === undefined) ev.disparo = 0;
      clipes[e] = { estado: e, quadros: qs, duracoes: dur, caixas: caixas, eventos: ev, loop: b.loop !== undefined ? b.loop : meta.loop, sinc: meta.sinc };
    });
    return { versao: 1, tamanho: TAM, base: BASE, altura: altRef * escala, origem: op.origem || 'desconhecida', provisorio: !!op.provisorio, olhavaPara: olha, clipes: clipes, avisos: avisos };
  }
  function quadroMaisEsticado(caixas) {
    var melhor = 0, max = -1;
    caixas.forEach(function (c, i) { if (c && c.x + c.w > max) { max = c.x + c.w; melhor = i; } });
    return melhor;
  }

  // ---------- importadores ----------
  // Folha 6x9 antiga (compatibilidade): quadros já fatiados em 54
  function brutosDaFolha6x9(q) {
    function f(l, a, b) { return q.slice(l * 6 + a, l * 6 + b); }
    return {
      IDLE: { quadros: f(0, 0, 6) }, WALK: { quadros: f(1, 0, 6) }, RUN: { quadros: f(2, 0, 6) },
      SWORD_ATTACK: { quadros: f(3, 0, 6), eventos: { impacto: 3 } },
      CANNON_CHARGE: { quadros: f(4, 0, 3) }, CANNON_FIRE: { quadros: f(4, 3, 6), eventos: { disparo: 0 } },
      PARRY: { quadros: f(5, 0, 2) }, GUARD: { quadros: f(5, 2, 6) }, DODGE: { quadros: f(6, 0, 6) },
      HIT: { quadros: f(7, 0, 3) }, SPECIAL_START: { quadros: f(7, 3, 6) },
      VICTORY: { quadros: f(8, 0, 3) }, DEFEAT: { quadros: f(8, 3, 6), loop: false }
    };
  }

  // Folha com manifesto: { quadro:{largura,altura}, olha, estados:{ ESTADO:{ linha, coluna?, quadros, duracao|duracoes, loop, eventos } } }
  function brutosDoManifesto(img, man) {
    var qw = man.quadro.largura, qh = man.quadro.altura, b = {};
    Object.keys(man.estados || {}).forEach(function (nome) {
      var e = String(nome).toUpperCase(); if (!META[e]) return;
      var s = man.estados[nome], n = Math.min(48, s.quadros || 1), col = s.coluna || 0, qs = [];
      for (var i = 0; i < n; i++) {
        var c = novoCanvas(qw, qh);
        c.getContext('2d').drawImage(img, (col + i) * qw, (s.linha || 0) * qh, qw, qh, 0, 0, qw, qh);
        qs.push(c);
      }
      b[e] = { quadros: qs, duracoes: s.duracoes || qs.map(function () { return s.duracao || 100; }), loop: s.loop, eventos: s.eventos || {} };
    });
    return b;
  }

  function canvasDeRGBA(rgba, w, h) { var c = novoCanvas(w, h); c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0); return c; }
  function lerBytes(f) { return f.arrayBuffer().then(function (b) { return new Uint8Array(b); }); }
  function lerImagem(f) {
    return new Promise(function (ok, falha) {
      var u = URL.createObjectURL(f), i = new Image();
      i.onload = function () { URL.revokeObjectURL(u); var c = novoCanvas(i.naturalWidth, i.naturalHeight); c.getContext('2d').drawImage(i, 0, 0); ok(c); };
      i.onerror = function () { URL.revokeObjectURL(u); falha(new Error('imagem_invalida')); };
      i.src = u;
    });
  }

  /*
   * Importa uma lista de arquivos de animação: GIFs por estado (idle.gif, walk.gif…),
   * PNGs numerados (walk_01.png…), ou folha.png + animacoes.json (manifesto).
   * Devolve { brutos, reconhecidos:[estado], ignorados:[nome], olha? }
   */
  function importarArquivos(arquivos) {
    var lista = Array.prototype.slice.call(arquivos);
    var manifesto = lista.filter(function (f) { return /\.json$/i.test(f.name); })[0];
    var tarefas = [], brutos = {}, ignorados = [], seqs = {};
    var pManifesto = manifesto ? manifesto.text().then(function (t) { return JSON.parse(t); }).catch(function () { return null; }) : Promise.resolve(null);
    return pManifesto.then(function (man) {
      if (man && man.estados && man.quadro) {
        var nomeFolha = man.folha || null;
        var folha = lista.filter(function (f) { return /\.(png|webp)$/i.test(f.name) && (!nomeFolha || f.name.toLowerCase().endsWith(String(nomeFolha).toLowerCase())); })[0];
        if (!folha) throw new Error('Manifesto encontrado, mas falta a imagem da folha (' + (nomeFolha || 'folha.png') + ').');
        return lerImagem(folha).then(function (img) { return { brutos: brutosDoManifesto(img, man), olha: man.olha, ignorados: [] }; });
      }
      lista.forEach(function (f) {
        if (/\.json$/i.test(f.name)) return;
        var e = estadoDoNome(f.name);
        if (!e) { ignorados.push(f.name); return; }
        if (/\.gif$/i.test(f.name)) {
          tarefas.push(lerBytes(f).then(function (bytes) {
            var g = root.NexoGIF.decodificarGIF(bytes);
            brutos[e] = { quadros: g.quadros.map(function (q) { return canvasDeRGBA(q.rgba, g.largura, g.altura); }), duracoes: g.quadros.map(function (q) { return q.atraso; }) };
          }).catch(function () { ignorados.push(f.name + ' (GIF ilegível)'); }));
        } else if (/\.(png|webp)$/i.test(f.name)) {
          (seqs[e] = seqs[e] || []).push(f);
        } else ignorados.push(f.name);
      });
      Object.keys(seqs).forEach(function (e) {
        var arqs = seqs[e].sort(function (a, b) { return numeroDoNome(a.name) - numeroDoNome(b.name); });
        tarefas.push(Promise.all(arqs.map(lerImagem)).then(function (qs) { brutos[e] = { quadros: qs }; }));
      });
      return Promise.all(tarefas).then(function () { return { brutos: brutos, ignorados: ignorados }; });
    });
  }

  // ---------- relatório de cobertura ----------
  function cobertura(pacote) {
    var proprios = [], aproximados = [], faltando = [];
    ESTADOS.forEach(function (e) {
      if (pacote && pacote.clipes[e]) proprios.push(e);
      else if (pacote && resolver(pacote, e).clipe) aproximados.push(e);
      else faltando.push(e);
    });
    return { proprios: proprios, aproximados: aproximados, faltando: faltando };
  }
  function resolver(pacote, e) {
    if (pacote.clipes[e]) return { clipe: pacote.clipes[e], reverso: false, de: e };
    var subs = SUBSTITUTOS[e] || [];
    for (var i = 0; i < subs.length; i++) {
      var s = subs[i], rev = s[0] === '~', nome = rev ? s.slice(1) : s;
      if (pacote.clipes[nome]) return { clipe: pacote.clipes[nome], reverso: rev, de: nome };
    }
    return { clipe: null };
  }

  function pedidoDeAnimacoes(nome, cob) {
    var falta = cob.faltando.concat(cob.aproximados);
    return [
      'PEDIDO DE ANIMAÇÕES NEXO',
      'Parceiro: ' + nome,
      'Gere as animações abaixo do MESMO personagem (mesmo rosto, cabelo, roupa, cores e acessórios), olhando para a DIREITA, fundo transparente, pés sempre na mesma altura.',
      'Formato preferido: um GIF por estado com o nome indicado (ex.: walk.gif). Alternativa: PNGs numerados (walk_01.png, walk_02.png…) ou uma folha única com animacoes.json.',
      'Estados que faltam:'
    ].concat(falta.map(function (e) { return '- ' + e.toLowerCase() + '.gif — ' + META[e].desc; })).concat([
      'Se não puder gerar imagens, escreva um prompt por estado começando com a mesma descrição fixa do personagem.'
    ]).join('\n');
  }

  // ---------- armazenamento ----------
  function paraArmazenar(p) {
    var out = { versao: 1, tamanho: p.tamanho, base: p.base, altura: p.altura, origem: p.origem, provisorio: p.provisorio, avisos: (p.avisos || []).slice(0, 6), clipes: {} };
    Object.keys(p.clipes).forEach(function (e) {
      var c = p.clipes[e], n = c.quadros.length, tira = novoCanvas(p.tamanho * n, p.tamanho), g = tira.getContext('2d');
      c.quadros.forEach(function (q, i) { g.drawImage(q, i * p.tamanho, 0); });
      out.clipes[e] = { n: n, duracoes: c.duracoes, caixas: c.caixas, eventos: c.eventos, loop: c.loop, tira: tira.toDataURL('image/png') };
    });
    return out;
  }
  function deArmazenado(s) {
    if (!s || !s.clipes) return Promise.resolve(null);
    var p = { versao: 1, tamanho: s.tamanho, base: s.base, altura: s.altura, origem: s.origem, provisorio: s.provisorio, avisos: s.avisos || [], clipes: {} };
    return Promise.all(Object.keys(s.clipes).map(function (e) {
      var c = s.clipes[e];
      return new Promise(function (ok) {
        var img = new Image();
        img.onload = function () {
          var qs = [];
          for (var i = 0; i < c.n; i++) { var q = novoCanvas(s.tamanho, s.tamanho); q.getContext('2d').drawImage(img, i * s.tamanho, 0, s.tamanho, s.tamanho, 0, 0, s.tamanho, s.tamanho); qs.push(q); }
          p.clipes[e] = { estado: e, quadros: qs, duracoes: c.duracoes, caixas: c.caixas, eventos: c.eventos || {}, loop: c.loop, sinc: META[e].sinc };
          ok();
        };
        img.onerror = function () { ok(); };
        img.src = c.tira;
      });
    })).then(function () { return p; });
  }

  // ---------- do motor para o estado universal ----------
  // Devolve { estado, prog (0..1 na ação), fase (passada), impactoEm (0..1 onde o golpe acontece) }
  function estadoDoLutador(l) {
    var a = l.acao, prog = l.dur ? Math.min(1, l.t / l.dur) : 0, v = l.anim.vel || 0;
    switch (l.estado) {
      case 'derrotado': return { estado: 'DEFEAT', tempo: l.t };
      case 'vitoria': return { estado: 'VICTORY', tempo: l.t };
      case 'caido': return { estado: 'FALL', prog: prog };
      case 'levantando': return { estado: 'GET_UP', prog: prog };
      case 'atordoado': return { estado: l.anim.danoForte ? 'KNOCKBACK' : 'HIT', prog: prog };
      case 'esquiva': return { estado: 'DODGE', prog: prog };
      case 'reflexo': return { estado: 'PARRY', prog: prog };
      case 'canal': return { estado: 'SPECIAL_ACTIVE', tempo: l.t };
      case 'preparo':
        if (!a) break;
        if (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo')) return { estado: 'SWORD_ATTACK', fase1: true, prog: prog };
        if (a.tipo === 'canhao' || a.tipo === 'carregado') return { estado: 'CANNON_CHARGE', prog: prog };
        if (a.tipo === 'hab' && a.hab.tipo === 'teleporte') return { estado: 'DASH', prog: prog };
        return { estado: 'SPECIAL_START', prog: prog };
      case 'ativo':
        if (a && a.tipo === 'hab') return { estado: 'SWORD_ATTACK', combo: true, tempo: l.t };
        return { estado: 'SWORD_ATTACK', fase2: true, prog: l.t / (l.dur + (a && a.cfg ? a.cfg.recuperacao : 0.3)) };
      case 'recuperacao':
        if (a && (a.tipo === 'espada' || (a.tipo === 'hab' && a.hab.tipo === 'combo'))) return { estado: 'SWORD_ATTACK', fase2: true, prog: Math.min(1, 0.25 + prog * 0.75) };
        if (a && (a.tipo === 'canhao' || a.tipo === 'carregado' || (a.tipo === 'hab' && a.hab.tipo === 'projetil'))) return { estado: 'CANNON_FIRE', prog: prog };
        if (a && a.tipo === 'hab') return { estado: 'SPECIAL_RECOVERY', prog: prog };
        break;
    }
    if (l.escudo) return { estado: 'GUARD', tempo: l.t };
    if (v > 2.45) return { estado: 'RUN', fase: l.anim.passo };
    if (v > 0.15) return { estado: (l.anim.frente || 1) < -0.3 ? 'RETREAT' : 'WALK', fase: l.anim.passo };
    return { estado: 'IDLE', tempo: null };
  }

  // ---------- animador ----------
  function criarAnimador(pacote) {
    var atual = null, tempoEst = 0, anterior = null, fade = 0;
    function indice(clipe, est, reverso, dtMs) {
      var n = clipe.quadros.length; if (n === 1) return 0;
      var i;
      if (clipe.sinc === 'passada' && est.fase !== undefined) {
        var f = est.fase % 1; if (f < 0) f += 1;
        if (est.estado === 'RETREAT' && clipe.estado === 'RETREAT') f = 1 - f;
        i = Math.floor(f * n) % n;
      } else if (est.combo) {
        var imp = clipe.eventos.impacto || Math.floor(n / 2), ini = Math.max(0, imp - 1);
        i = ini + Math.floor(((est.tempo % 0.15) / 0.15) * (n - ini)); i = Math.min(n - 1, i);
      } else if (est.prog !== undefined && clipe.sinc !== 'tempo') {
        // Sincronia do golpe: o quadro de impacto aparece exatamente quando o motor aplica o dano
        var imp2 = clipe.eventos.impacto;
        if (est.estado === 'SWORD_ATTACK' && imp2 !== undefined) {
          i = est.fase1 ? Math.floor(est.prog * imp2) : imp2 + Math.floor(est.prog * (n - imp2));
          if (est.fase1) i = Math.min(imp2 - (imp2 > 0 ? 1 : 0), i);
        } else i = Math.floor(est.prog * n);
        i = Math.min(n - 1, i);
      } else {
        var total = 0; clipe.duracoes.forEach(function (d) { total += d; });
        var t = tempoEst;
        if (clipe.loop) t = t % total; else t = Math.min(t, total - 1);
        i = 0; var acc = 0;
        for (; i < n; i++) { acc += clipe.duracoes[i]; if (t < acc) break; }
        i = Math.min(n - 1, i);
      }
      return reverso ? n - 1 - i : i;
    }
    return {
      pacote: pacote,
      atualizar: function (l, dt) {
        var est = estadoDoLutador(l);
        if (!atual || atual.estado !== est.estado) {
          if (atual) { anterior = atual.desenho; fade = 0.09; }
          atual = { estado: est.estado }; tempoEst = 0;
        } else tempoEst += dt * 1000;
        fade = Math.max(0, fade - dt);
        var r = resolver(pacote, est.estado);
        if (!r.clipe) r = resolver(pacote, 'IDLE');
        if (!r.clipe) return null;
        var i = indice(r.clipe, est, r.reverso, dt * 1000);
        atual.desenho = { quadro: r.clipe.quadros[i], caixa: r.clipe.caixas[i], estado: est.estado, de: r.de, i: i, clipe: r.clipe };
        return { atual: atual.desenho, anterior: fade > 0 ? anterior : null, fade: fade / 0.09 };
      }
    };
  }

  var api = {
    TAM: TAM, BASE: BASE, ESTADOS: ESTADOS, META: META, SUBSTITUTOS: SUBSTITUTOS, APELIDOS: APELIDOS,
    estadoDoNome: estadoDoNome, montarPacote: montarPacote, brutosDaFolha6x9: brutosDaFolha6x9, brutosDoManifesto: brutosDoManifesto,
    importarArquivos: importarArquivos, cobertura: cobertura, resolver: resolver, pedidoDeAnimacoes: pedidoDeAnimacoes,
    paraArmazenar: paraArmazenar, deArmazenado: deArmazenado, estadoDoLutador: estadoDoLutador, criarAnimador: criarAnimador
  };
  root.NexoAnimacao = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
