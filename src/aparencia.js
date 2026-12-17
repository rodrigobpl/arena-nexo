/*
 * NEXO INDEPENDENTE — Aparência no jogo e visual das habilidades
 *
 * Tudo aqui é COSMÉTICO: nada muda dano, alcance ou custo. Por isso o criador
 * tem liberdade total dentro de listas que o desenho do jogo sabe representar.
 *
 *   sanitizarAparencia(bruto, identidade) -> aparência completa e segura
 *   sanitizarVisualHab(bruto, base, i, cores) -> { elemento, ativacao, efeito, conceito }
 */
(function (root) {
  'use strict';

  var OPCOES = {
    altura: ['baixa', 'media', 'alta'],
    porte: ['leve', 'medio', 'pesado'],
    cabeca: ['humana', 'capacete', 'robotica', 'animal'],
    rosto: ['olhos', 'visor', 'mascara', 'monocular'],
    cabelo: ['nenhum', 'curto', 'espetado', 'longo', 'rabo', 'coque', 'moicano', 'trancas'],
    torso: ['armadura', 'jaqueta', 'manto', 'colete', 'traje'],
    ombros: ['nenhum', 'leves', 'pesados', 'espinhos'],
    capa: ['nenhuma', 'curta', 'longa', 'cachecol'],
    cintura: ['cinto', 'saia', 'faixa'],
    bracos: ['luvas', 'manoplas', 'garras'],
    pernas: ['botas', 'grevas', 'digitigradas'],
    acessorios: ['chifres', 'antenas', 'orelhas', 'aureola', 'asas', 'cauda', 'mochila', 'oculos', 'bandana', 'coroa', 'crista'],
    lamina: ['reta', 'curva', 'larga', 'dupla', 'lanca'],
    canhao: ['compacto', 'longo', 'luva', 'orbe']
  };

  // Gestos de ativação e formas de efeito: livres para qualquer habilidade
  var ATIVACOES = [
    { id: 'braco_erguido', explica: 'ergue um braço para o alto' },
    { id: 'apontar', explica: 'aponta a mão para o alvo' },
    { id: 'maos_juntas', explica: 'junta as mãos à frente do peito' },
    { id: 'giro', explica: 'gira o corpo' },
    { id: 'agachar', explica: 'se abaixa e toca o chão' },
    { id: 'cruzar_bracos', explica: 'cruza os braços' },
    { id: 'investida', explica: 'inclina o corpo para avançar' },
    { id: 'salto', explica: 'dá um pequeno salto' }
  ];
  var FORMAS = [
    { id: 'energia', explica: 'energia lisa e brilhante' },
    { id: 'chamas', explica: 'chamas e fagulhas' },
    { id: 'cristais', explica: 'lascas e cristais' },
    { id: 'raios', explica: 'faíscas elétricas' },
    { id: 'agua', explica: 'gotas e ondas' },
    { id: 'petalas', explica: 'pétalas e folhas' },
    { id: 'penas', explica: 'penas' },
    { id: 'estrelas', explica: 'estrelas' },
    { id: 'pixels', explica: 'pixels digitais' },
    { id: 'sombras', explica: 'fumaça escura' },
    { id: 'runas', explica: 'símbolos e runas' },
    { id: 'bolhas', explica: 'bolhas' }
  ];
  var SONS = [
    { id: 'cristal', explica: 'tilintar de vidro' }, { id: 'trovao', explica: 'estalo elétrico' },
    { id: 'sopro', explica: 'rajada de ar' }, { id: 'metal', explica: 'golpe metálico' },
    { id: 'sino', explica: 'sino digital' }, { id: 'grave', explica: 'pulso grave' }, { id: 'chiptune', explica: 'arpejo 8-bit' }
  ];
  var ELEMENTOS_IDS = ['fogo', 'cristal', 'raio', 'agua'];
  var FORMA_PADRAO = { fogo: 'chamas', cristal: 'cristais', raio: 'raios', agua: 'agua' };

  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : null; }
  function semAcento(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim().replace(/\s+/g, '_'); }
  function escolha(v, lista, padrao) { var s = semAcento(v); return lista.indexOf(s) >= 0 ? s : padrao; }
  function hash(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  // Valores padrão derivados do nome/forma: dois parceiros sem descrição não ficam iguais
  function padroes(identidade) {
    var h = hash(identidade && identidade.nome), forma = identidade && identidade.forma;
    var robo = forma === 'robo', criatura = forma === 'criatura';
    var c = (identidade && identidade.cores) || [];
    return {
      altura: OPCOES.altura[h % 3], porte: robo ? 'pesado' : OPCOES.porte[(h >> 2) % 3],
      cabeca: robo ? 'robotica' : criatura ? 'animal' : (h >> 3) % 2 ? 'humana' : 'capacete',
      rosto: robo ? 'visor' : 'olhos',
      pele: robo ? '#5b6f9e' : ['#f1c7a5', '#c98e66', '#8d5a3b', '#e7b48f', '#5c3a26'][(h >> 4) % 5],
      olhos: c[0] || '#39e6ff',
      cabelo: robo ? 'nenhum' : OPCOES.cabelo[1 + (h >> 5) % 7], cor_cabelo: ['#1b1b24', '#f2e2b8', '#7a3b1e', '#c0c8ff', '#ff6ab3'][(h >> 6) % 5],
      torso: robo ? 'armadura' : OPCOES.torso[(h >> 7) % 5], ombros: OPCOES.ombros[(h >> 8) % 4],
      capa: OPCOES.capa[(h >> 9) % 4], cintura: OPCOES.cintura[(h >> 10) % 3],
      bracos: robo ? 'manoplas' : OPCOES.bracos[(h >> 11) % 2], pernas: criatura ? 'digitigradas' : OPCOES.pernas[(h >> 12) % 2],
      acessorios: criatura ? ['orelhas', 'cauda'] : robo ? ['antenas'] : [],
      cores: { primaria: c[1] || '#1d2a4a', secundaria: c[2] || '#3a4a7a', detalhe: c[0] || '#39e6ff', brilho: c[0] || '#39e6ff' },
      arma: { lamina: OPCOES.lamina[(h >> 13) % 5], canhao: OPCOES.canhao[(h >> 14) % 4] }
    };
  }

  function sanitizarAparencia(b, identidade) {
    var p = padroes(identidade);
    if (!b || typeof b !== 'object') return p;
    var a = {};
    ['altura', 'porte', 'cabeca', 'rosto', 'cabelo', 'torso', 'ombros', 'capa', 'cintura', 'bracos', 'pernas'].forEach(function (k) {
      a[k] = escolha(b[k], OPCOES[k], p[k]);
    });
    a.pele = hex(b.pele) || p.pele;
    a.olhos = hex(b.olhos) || p.olhos;
    a.cor_cabelo = hex(b.cor_cabelo) || p.cor_cabelo;
    a.acessorios = (Array.isArray(b.acessorios) ? b.acessorios : []).map(function (x) { return semAcento(x); })
      .filter(function (x, i, arr) { return OPCOES.acessorios.indexOf(x) >= 0 && arr.indexOf(x) === i; }).slice(0, 3);
    if (!Array.isArray(b.acessorios)) a.acessorios = p.acessorios;
    var c = b.cores && typeof b.cores === 'object' ? b.cores : {};
    a.cores = {
      primaria: hex(c.primaria) || p.cores.primaria, secundaria: hex(c.secundaria) || p.cores.secundaria,
      detalhe: hex(c.detalhe) || p.cores.detalhe, brilho: hex(c.brilho) || hex(c.detalhe) || p.cores.brilho
    };
    var ar = b.arma && typeof b.arma === 'object' ? b.arma : {};
    a.arma = { lamina: escolha(ar.lamina, OPCOES.lamina, p.arma.lamina), canhao: escolha(ar.canhao, OPCOES.canhao, p.arma.canhao) };
    return a;
  }

  function texto(v, max) {
    if (typeof v !== 'string') return '';
    v = v.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
    return v.length > max ? v.slice(0, max) : v;
  }

  function sanitizarVisualHab(h, base, i, coresParceiro) {
    h = h && typeof h === 'object' ? h : {};
    var el = escolha(h.elemento, ELEMENTOS_IDS, base ? base.elemento : 'raio');
    var ef = h.efeito && typeof h.efeito === 'object' ? h.efeito : {};
    var ativPadrao = ['apontar', 'braco_erguido', 'maos_juntas'][i % 3];
    return {
      elemento: el,
      ativacao: escolha(h.ativacao, ATIVACOES.map(function (x) { return x.id; }), ativPadrao),
      efeito: {
        forma: escolha(ef.forma, FORMAS.map(function (x) { return x.id; }), FORMA_PADRAO[el]),
        cor: hex(ef.cor) || null,
        cor2: hex(ef.cor2) || null
      },
      conceito: texto(h.conceito, 160),
      som: escolha(h.som, SONS.map(function (x) { return x.id; }), ['cristal', 'trovao', 'sopro', 'grave'][ELEMENTOS_IDS.indexOf(el)] || 'sino')
    };
  }

  var api = {
    OPCOES: OPCOES, ATIVACOES: ATIVACOES, FORMAS: FORMAS, SONS: SONS,
    sanitizarAparencia: sanitizarAparencia, sanitizarVisualHab: sanitizarVisualHab, padroes: padroes
  };
  root.NexoAparencia = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
