/*
 * NEXO INDEPENDENTE — Leis do universo (versão própria "ind-1")
 *
 * Valores PRÓPRIOS desta versão experimental, ajustados por simulação
 * (testes/torneio.js). NÃO correspondem ao catálogo da V10 do Codex.
 *
 * Unidades: tempo em segundos, distância em casas da arena, dano em pontos
 * de vida (vida máxima 1000), energia de 0 a 100.
 */
(function (root) {
  'use strict';

  var AP = root.NexoAparencia || (typeof require !== 'undefined' ? require('./aparencia.js') : null);

  var ELEMENTOS = [
    { id: 'fogo',    nome: 'Fogo',    cor: '#ff7a2f', forteContra: 'Cristal', fracoContra: 'Água' },
    { id: 'cristal', nome: 'Cristal', cor: '#9be8ff', forteContra: 'Raio',    fracoContra: 'Fogo' },
    { id: 'raio',    nome: 'Raio',    cor: '#ffe14d', forteContra: 'Água',    fracoContra: 'Cristal' },
    { id: 'agua',    nome: 'Água',    cor: '#3d8bff', forteContra: 'Fogo',    fracoContra: 'Raio' }
  ];
  // vence[a] = elemento que "a" vence
  var VENCE = { fogo: 'cristal', cristal: 'raio', raio: 'agua', agua: 'fogo' };

  var BASE = {
    vida: 1000,
    energia: 100,
    regenEnergia: 20,          // por segundo
    regenCorrendo: 1,          // fração da regeneração enquanto corre
    pausaRegen: 0.5,           // segundos sem regenerar após gastar
    velocidade: 3.3,           // casas/s (correndo)
    marcha: { correr: 3.3, andar: 1.95, recuar: 1.75 },
    aceleracao: 16,
    queda: { limiar: 110, empurrao: 1.3, caido: 0.55, levantar: 0.4 }, // golpes fortes derrubam; quem levanta fica invulnerável            // casas/s²: ninguém para ou arranca instantaneamente
    raio: 0.34,
    tempoLimite: 80,
    contraAtaque: 1.15,        // multiplicador ao acertar alvo "aberto"
    dispersao: { inicio: 3, fim: 8, perda: 0.5 },  // tiros perdem até 50% do dano entre 3 e 8 casas percorridas
    vantagem: 1.5, desvantagem: 0.75,
    espada:  { alcance: 1.35, arco: 110, preparo: 0.30, avanco: 1.7, ativo: 0.08, recuperacao: 0.36, dano: 80, energia: 6, recarga: 0.15, empurrao: 0.6, atordoa: 0.3 },
    canhao:  { alcance: 8, preparo: 0.28, velocidade: 10, dano: 40, energia: 13, recuperacao: 0.2, recarga: 0.75, raioProjetil: 0.18, empurrao: 0.25, atordoa: 0 },
    carregado: { preparo: 0.95, velocidade: 12, dano: 130, energia: 24, recuperacao: 0.3, recarga: 1.4, raioProjetil: 0.3, empurrao: 1.0, atordoa: 0.35 },
    escudo:  { ergue: 0.08, meioAngulo: 75, reducao: 0.85, consumo: 5, custoPorDano: 0.15, janelaPerfeita: 0.15, atordoaPerfeito: 0.6, quebra: 0.9, lentidao: 0.45 },
    esquiva: { distancia: 2.2, duracao: 0.22, invulneravel: 0.2, energia: 14, recarga: 0.8, recuperacao: 0.12, fadigaJanela: 2.5, fadigaRecuperacao: 2.0, fadigaMax: 3 }
  };

  /*
   * As 8 habilidades autorizadas. custo = pontos de orçamento (limite 13 para 3).
   * Todo campo numérico aqui é a lei; a IA externa só escolhe ids e nomes.
   */
  var HABILIDADES = [
    { id: 'lamina_plasma', nome: 'Lâmina de Plasma', elemento: 'fogo', custo: 4, tipo: 'combo',
      energia: 30, preparo: 0.30, recuperacao: 0.55, recarga: 7, alcance: 1.6, dano: 68, golpes: 3, avanco: 1.6,
      funcao: 'sequência de 3 golpes de espada avançando',
      fraqueza: 'recuperação longa no final: deixa uma abertura',
      defesa: 'esquivar para o lado ou bloquear de frente' },
    { id: 'rajada_termica', nome: 'Rajada Térmica', elemento: 'fogo', custo: 5, tipo: 'cone',
      energia: 40, preparo: 0.45, recuperacao: 0.4, recarga: 11, alcance: 3.2, meioAngulo: 30, dano: 42, golpes: 6, duracao: 0.9,
      funcao: 'jato de fogo em cone a curta distância',
      fraqueza: 'fica parado enquanto dispara e gira devagar',
      defesa: 'sair do cone, escudo de frente, cobertura' },
    { id: 'estaca_cristal', nome: 'Estaca de Cristal', elemento: 'cristal', custo: 3, tipo: 'projetil',
      energia: 22, preparo: 0.45, recuperacao: 0.25, recarga: 6, alcance: 9, dano: 88, velocidade: 15, raioProjetil: 0.22, lentidao: 0.35, tempoLento: 2.0,
      funcao: 'projétil rápido que deixa o alvo lento',
      fraqueza: 'mira demorada e precisa de linha de visão',
      defesa: 'escudo, esquiva no momento do disparo, cobertura' },
    { id: 'barreira_cristal', nome: 'Barreira de Cristal', elemento: 'cristal', custo: 4, tipo: 'barreira',
      energia: 25, preparo: 0.25, recuperacao: 0.2, recarga: 12, largura: 3, distancia: 1.3, vidaBarreira: 200, duracao: 5,
      funcao: 'ergue uma parede temporária que bloqueia tiros e passagem',
      fraqueza: 'bloqueia os próprios tiros e pode ser quebrada',
      defesa: 'contornar a parede ou destruí-la com disparos' },
    { id: 'descarga_voltaica', nome: 'Descarga Voltaica', elemento: 'raio', custo: 5, tipo: 'raio',
      energia: 32, preparo: 0.55, travaAntes: 0.2, recuperacao: 0.35, recarga: 9, alcance: 7, dano: 150, raioAcerto: 0.85, atordoa: 0.5,
      funcao: 'raio que cai no alvo marcado e o atordoa',
      fraqueza: 'a marca aparece antes: quem se move a tempo escapa',
      defesa: 'sair da marca, quebrar a linha de visão' },
    { id: 'teleporte_curto', nome: 'Teleporte Curto', elemento: 'raio', custo: 2, tipo: 'teleporte',
      energia: 8, preparo: 0.08, recuperacao: 0.18, recarga: 3.5, alcance: 3.4, invulneravel: 0.12,
      emboscada: 1.35, janelaEmboscada: 1.2,
      funcao: 'salto instantâneo para outra posição; o próximo golpe em até 1 s causa 25% a mais',
      fraqueza: 'não causa dano e há um instante de recuperação',
      defesa: 'esperar a reaparição para punir' },
    { id: 'onda_mare', nome: 'Onda de Maré', elemento: 'agua', custo: 3, tipo: 'area',
      energia: 25, preparo: 0.3, recuperacao: 0.35, recarga: 10, alcance: 2.0, dano: 55, empurrao: 1.3, atordoa: 0.35,
      funcao: 'onda ao redor que empurra quem estiver perto',
      fraqueza: 'alcance curto; inútil contra quem está longe',
      defesa: 'manter distância, escudo de frente reduz o empurrão' },
    { id: 'reflexo_espelhado', nome: 'Reflexo Espelhado', elemento: 'agua', custo: 4, tipo: 'reflexo',
      energia: 25, preparo: 0.05, ativo: 0.45, recuperacao: 0.55, recarga: 11, dano: 100, atordoa: 0.7,
      funcao: 'postura que devolve tiros e pune golpes de espada',
      fraqueza: 'não para áreas, cones e raios; se nada vier, fica exposto',
      defesa: 'esperar a postura acabar ou usar área/raio' }
  ];

  var CONDICOES = [
    { id: 'inimigo_preparando', explica: 'o adversário está preparando um ataque' },
    { id: 'projetil_chegando', explica: 'um tiro vem na direção do parceiro' },
    { id: 'inimigo_vulneravel', explica: 'o adversário está se recuperando ou atordoado' },
    { id: 'inimigo_defendendo', explica: 'o adversário está com o escudo erguido' },
    { id: 'inimigo_longe', explica: 'o adversário está a mais de 5 casas' },
    { id: 'inimigo_perto', explica: 'o adversário está a menos de 2 casas' },
    { id: 'sem_linha_de_visao', explica: 'há um obstáculo entre os dois' },
    { id: 'energia_baixa', explica: 'menos de 30 de energia' },
    { id: 'vida_baixa', explica: 'menos de 35% de vida' },
    { id: 'energia_alta', explica: 'mais de 70 de energia' },
    { id: 'inimigo_carregando_tiro', explica: 'o adversário está carregando um disparo' },
    { id: 'inimigo_canalizando', explica: 'o adversário está no meio de uma habilidade contínua' },
    { id: 'inimigo_caido', explica: 'o adversário foi derrubado ou está levantando' },
    { id: 'inimigo_sem_energia', explica: 'o adversário tem menos de 20 de energia' },
    { id: 'apos_bloquear', explica: 'acabou de bloquear um golpe' },
    { id: 'apos_esquivar', explica: 'acabou de esquivar' },
    { id: 'ganhando', explica: 'com mais vida que o adversário' },
    { id: 'perdendo', explica: 'com menos vida que o adversário' }
  ];
  var ACOES = [
    { id: 'esquivar', explica: 'dar um salto rápido para o lado' },
    { id: 'defender', explica: 'erguer o escudo' },
    { id: 'avancar', explica: 'aproximar-se' },
    { id: 'recuar', explica: 'afastar-se' },
    { id: 'buscar_cobertura', explica: 'ir para trás de um obstáculo' },
    { id: 'flanquear', explica: 'procurar outro ângulo de ataque' },
    { id: 'espada', explica: 'golpe de espada de energia' },
    { id: 'disparar', explica: 'tiro rápido do canhão' },
    { id: 'disparo_carregado', explica: 'tiro carregado, forte e lento' },
    { id: 'poupar_energia', explica: 'evitar gastar energia por um tempo' },
    { id: 'sair_da_linha', explica: 'sair da linha de tiro com um passo lateral' },
    { id: 'esperar', explica: 'segurar posição e observar' },
    { id: 'contra_atacar', explica: 'avançar e golpear com a espada' },
    { id: 'usar_habilidade_1', explica: 'usar a 1ª habilidade especial' },
    { id: 'usar_habilidade_2', explica: 'usar a 2ª habilidade especial' },
    { id: 'usar_habilidade_3', explica: 'usar a 3ª habilidade especial' }
  ];

  /*
   * Estilos: mudam DECISÕES (ia.js), não as leis. Cada um tem um jeito próprio:
   *  agressivo   corre para cima, encadeia ataques, quase não recua
   *  defensivo   segura posição, ergue o escudo cedo e contra-ataca depois de bloquear
   *  cauteloso   luta de longe, atira da cobertura e recua quando chegam perto
   *  evasivo     circula rápido, esquiva muito e bate-e-sai
   *  estrategico finge aproximação para provocar ataques e pune as aberturas
   *  equilibrado adapta-se à situação
   * ritmo: 'correr' | 'andar' é a marcha preferida ao se reposicionar
   */
  var ESTILOS = {
    agressivo:   { ataque: 1.5,  defesa: 0.8,  cobertura: 0.4,  punir: 1.1,  reacao: 0.22, distancia: 'curta', ritmo: 'correr', esquiva: 1.0, escudo: 0.75 },
    defensivo:   { ataque: 1.3,  defesa: 1.0,  cobertura: 0.9,  punir: 1.7,  reacao: 0.14, distancia: 'media', ritmo: 'andar',  esquiva: 0.85, escudo: 1.2 },
    cauteloso:   { ataque: 0.95, defesa: 0.95, cobertura: 1.0,  punir: 1.0,  reacao: 0.2,  distancia: 'longa', ritmo: 'andar',  esquiva: 1.0, escudo: 1.0 },
    evasivo:     { ataque: 1.05, defesa: 1.15, cobertura: 0.6,  punir: 1.0,  reacao: 0.16, distancia: 'media', ritmo: 'correr', esquiva: 1.3, escudo: 0.45 },
    estrategico: { ataque: 1.25, defesa: 1.0,  cobertura: 1.0,  punir: 1.3,  reacao: 0.18, distancia: 'media', ritmo: 'andar',  esquiva: 1.0, escudo: 1.0 },
    equilibrado: { ataque: 1.3,  defesa: 1.0,  cobertura: 0.9,  punir: 1.5,  reacao: 0.15, distancia: 'media', ritmo: 'andar',  esquiva: 1.0, escudo: 1.0 }
  };
  var DISTANCIAS = { curta: 1.2, media: 3.4, longa: 5.0 };

  // Catálogo no formato esperado por nexo-guia.js e nexo-importador.js
  var CATALOGO = {
    teste: false,
    versaoGuia: 'ind-g3',
    versaoMotor: 'nexo-independente-1',
    orcamento: 13,
    totalHabilidades: 3,
    elementos: ELEMENTOS,
    habilidades: HABILIDADES.map(function (h) {
      return { id: h.id, nome: h.nome, elemento: h.elemento, custo: h.custo,
        funcao: h.funcao + '; ponto fraco: ' + h.fraqueza };
    }),
    estilos: Object.keys(ESTILOS),
    aparencia: function (b, ident) { return AP.sanitizarAparencia(b, ident); },
    visualHabilidade: function (h, base, i) { return AP.sanitizarVisualHab(h, base, i); },
    opcoesAparencia: AP.OPCOES, ativacoes: AP.ATIVACOES, formas: AP.FORMAS, sons: AP.SONS,
    modificadores: MODIFICADORES, maxModificadores: 2,
    custoHabilidade: function (h, base) {
      var mods = (Array.isArray(h.modificadores) ? h.modificadores : []).map(function (m) { return String(m || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); })
        .filter(function (m, i, arr) { return modificador(m) && arr.indexOf(m) === i; }).slice(0, 2);
      return { custo: custoCartucho(base, mods), modificadores: mods };
    },
    estiloPadrao: 'equilibrado',
    distancias: Object.keys(DISTANCIAS),
    maxReacoes: 8,
    prioridades: ['sobreviver', 'punir', 'pressionar', 'posicionar', 'economizar'],
    condicoes: CONDICOES,
    acoes: ACOES,
    folha: { colunas: 6, linhas: 9 },
    layoutSprites: [
      'Linha 1: espera em guarda, respirando (6 quadros em loop)',
      'Linha 2: caminhada, ciclo completo de passada (6 quadros)',
      'Linha 3: corrida, ciclo completo com o corpo inclinado (6 quadros)',
      'Linha 4: espada — quadros 1-3 preparo (recua o braço), 4-6 golpe e acompanhamento',
      'Linha 5: disparo — quadros 1-3 mira e carga no canhão, 4-6 disparo e recuo',
      'Linha 6: defesa — quadros 1-2 erguendo o escudo, 3-6 segurando',
      'Linha 7: esquiva — salto lateral em 6 quadros',
      'Linha 8: quadros 1-3 reação ao impacto, 4-6 gesto de ativação de habilidade',
      'Linha 9: quadros 1-3 vitória, 4-6 derrota (caindo)'
    ],
    linhaEspera: 0
  };

  /*
   * Composição controlada: cada cartucho = efeito base + até 2 modificadores.
   * Todo modificador troca uma vantagem por um custo (pontos, preparo, recarga ou dano).
   * O custo final entra no orçamento de 13 pontos; mínimo de 1 ponto por cartucho.
   */
  var MODIFICADORES = [
    { id: 'potente',   custo: 1,  mult: { dano: 1.2, recarga: 1.15, vidaBarreira: 1.2 }, explica: '+20% de dano, recarga 15% mais longa' },
    { id: 'rapido',    custo: 1,  mult: { preparo: 0.75, dano: 0.88 }, explica: 'preparo 25% mais curto, -12% de dano' },
    { id: 'longo',     custo: 1,  mult: { alcance: 1.25, preparo: 1.12 }, explica: '+25% de alcance, preparo 12% mais longo' },
    { id: 'eficiente', custo: 1,  mult: { energia: 0.7, dano: 0.9 }, explica: '-30% de energia, -10% de dano' },
    { id: 'frequente', custo: 1,  mult: { recarga: 0.72, energia: 1.15 }, explica: 'recarga 28% menor, +15% de energia' },
    { id: 'leve',      custo: -1, mult: { dano: 0.78, vidaBarreira: 0.75, duracao: 0.85 }, explica: '-22% de dano' },
    { id: 'lento',     custo: -1, mult: { preparo: 1.3 }, explica: 'preparo 30% mais longo (mais fácil de ler)' }
  ];
  CATALOGO.modificadores = MODIFICADORES;
  var CAMPOS_MULT = ['dano', 'preparo', 'recarga', 'energia', 'alcance', 'vidaBarreira', 'duracao'];
  function modificador(id) { for (var i = 0; i < MODIFICADORES.length; i++) if (MODIFICADORES[i].id === id) return MODIFICADORES[i]; return null; }
  function custoCartucho(base, mods) {
    var c = base.custo; (mods || []).forEach(function (m) { var d = modificador(m); if (d) c += d.custo; });
    return Math.max(1, c);
  }
  // Devolve a habilidade efetiva (cópia do efeito base com os multiplicadores aplicados)
  function compor(base, mods) {
    if (!base) return null;
    var h = {}; for (var k in base) h[k] = base[k];
    (mods || []).forEach(function (m) {
      var d = modificador(m); if (!d) return;
      CAMPOS_MULT.forEach(function (c) { if (d.mult[c] && typeof h[c] === 'number') h[c] = Math.round(h[c] * d.mult[c] * 100) / 100; });
    });
    h.modificadores = (mods || []).slice();
    h.custoFinal = custoCartucho(base, mods);
    return h;
  }

  function habilidade(id) {
    for (var i = 0; i < HABILIDADES.length; i++) if (HABILIDADES[i].id === id) return HABILIDADES[i];
    return null;
  }
  function elemento(id) {
    for (var i = 0; i < ELEMENTOS.length; i++) if (ELEMENTOS[i].id === id) return ELEMENTOS[i];
    return null;
  }
  function multiplicadorElemental(atq, def) {
    if (!atq || !def) return 1;
    if (VENCE[atq] === def) return BASE.vantagem;
    if (VENCE[def] === atq) return BASE.desvantagem;
    return 1;
  }
  // Elemento do parceiro: o que mais pesa (soma de custos) nas suas habilidades
  function elementoDoParceiro(parceiro) {
    var soma = {}, melhor = null;
    (parceiro.habilidades || []).forEach(function (h) {
      var d = habilidade(h.id); if (!d) return;
      var el = h.elemento || d.elemento;
      soma[el] = (soma[el] || 0) + d.custo;
      if (!melhor || soma[el] > soma[melhor]) melhor = el;
    });
    return melhor;
  }

  var api = {
    VERSAO: 'ind-3',
    BASE: BASE, HABILIDADES: HABILIDADES, ELEMENTOS: ELEMENTOS, ESTILOS: ESTILOS, DISTANCIAS: DISTANCIAS,
    CONDICOES: CONDICOES, ACOES: ACOES, CATALOGO: CATALOGO,
    habilidade: habilidade, elemento: elemento, multiplicadorElemental: multiplicadorElemental,
    elementoDoParceiro: elementoDoParceiro,
    MODIFICADORES: MODIFICADORES, modificador: modificador, custoCartucho: custoCartucho, compor: compor
  };
  root.NexoRegras = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
