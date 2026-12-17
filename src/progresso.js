/*
 * NEXO INDEPENDENTE (v3) — Progressão: XP, nível, conquistas, cosméticos e ranking local (Elo)
 * Regras desta versão:
 *  - XP vem do DESEMPENHO (acertos, esquivas úteis, punições, cobertura), não só da vitória.
 *  - Nada aqui muda vida, dano, energia ou recarga: recompensas são só cosméticas.
 *  - Ranking Elo (K=24) calculado neste aparelho; rivais de treino têm nota fixa.
 */
(function (root) {
  'use strict';

  var CONQUISTAS = [
    { id: 'primeira_vitoria', nome: 'Primeira vitória', explica: 'Vença uma luta.', teste: function (c) { return c.venceu; } },
    { id: 'intocavel', nome: 'Intocável', explica: 'Vença recebendo menos de 20% de dano.', teste: function (c) { return c.venceu && c.e.danoRecebido < 200; } },
    { id: 'leitor', nome: 'Leitor de ameaças', explica: 'Evite 6 ataques com esquivas em uma luta.', teste: function (c) { return c.e.esquivasOk >= 6; } },
    { id: 'parede', nome: 'Parede viva', explica: 'Faça 2 bloqueios perfeitos em uma luta.', teste: function (c) { return c.e.bloqueiosPerfeitos >= 2; } },
    { id: 'punidor', nome: 'Punidor', explica: 'Faça 5 contra-ataques em uma luta.', teste: function (c) { return c.e.contraAtaques >= 5; } },
    { id: 'sombra', nome: 'Sombra', explica: 'Passe 8s em cobertura e vença.', teste: function (c) { return c.venceu && c.e.tempoCobertura >= 8; } },
    { id: 'derrubada', nome: 'Derrubada', explica: 'Derrube o adversário 2 vezes.', teste: function (c) { return (c.e.derrubou || 0) >= 2; } },
    { id: 'economico', nome: 'Arsenal completo', explica: 'Vença usando todos os cartuchos ao menos uma vez.', teste: function (c) { return c.venceu && c.e.habUsos.every(function (n) { return n > 0; }); } },
    { id: 'virada', nome: 'Virada', explica: 'Vença depois de ficar abaixo de 25% de vida.', teste: function (c) { return c.venceu && c.minVida < 0.25; } },
    { id: 'evolucao', nome: 'Evolução', explica: 'Vença com a revisão 3 ou maior do parceiro.', teste: function (c) { return c.venceu && (c.revisao || 1) >= 3; } },
    { id: 'treino_completo', nome: 'Treino completo', explica: 'Vença no nível 3 do Centro de treinamento.', teste: function (c) { return c.venceu && c.modo === 'treino' && c.nivelTreino === 3; } }
  ];

  // Cosméticos: desbloqueados por nível ou conquista. Não alteram o combate.
  var COSMETICOS = [
    { id: 'aura_azul', tipo: 'aura', cor: '#39e6ff', nome: 'Aura ciano', nivel: 2 },
    { id: 'rastro', tipo: 'rastro', nome: 'Rastro de dados', nivel: 3 },
    { id: 'aura_ouro', tipo: 'aura', cor: '#ffd166', nome: 'Aura dourada', conquista: 'intocavel' },
    { id: 'aura_rosa', tipo: 'aura', cor: '#ff4fd8', nome: 'Aura magenta', nivel: 5 },
    { id: 'aura_verde', tipo: 'aura', cor: '#4dffa6', nome: 'Aura esmeralda', conquista: 'leitor' },
    { id: 'titulo_punidor', tipo: 'titulo', nome: 'Título “Punidor”', conquista: 'punidor' },
    { id: 'titulo_sombra', tipo: 'titulo', nome: 'Título “Sombra”', conquista: 'sombra' }
  ];

  function nivelDe(xp) { return 1 + Math.floor(Math.sqrt((xp || 0) / 60)); }
  function xpParaNivel(n) { return 60 * (n - 1) * (n - 1); }

  function novo() { return { xp: 0, conquistas: [], cosmetico: { aura: null, rastro: false, titulo: null }, elo: 1000, lutas: 0, vitorias: 0, porRevisao: {} }; }

  // Calcula o ganho de uma luta (pura: não muda nada)
  function avaliar(luta, lado, ctx) {
    ctx = ctx || {};
    var l = luta.lutadores[lado], o = luta.lutadores[1 - lado], e = l.est2;
    var fim = luta.fim || { vencedor: -1 };
    var venceu = fim.vencedor === lado;
    var acertos = e.acertos.espada + e.acertos.canhao + e.acertos.carregado + e.habAcertos.reduce(function (a, b) { return a + b; }, 0);
    var partes = [
      ['Participação', 10],
      ['Resultado', venceu ? 25 : (fim.vencedor === -1 ? 12 : 5)],
      ['Acertos', Math.min(20, acertos * 2)],
      ['Esquivas úteis', Math.min(12, e.esquivasOk * 2)],
      ['Punições', Math.min(15, (e.contraAtaques + e.oportunidadesAproveitadas) * 2)],
      ['Defesa', Math.min(10, e.bloqueios + e.bloqueiosPerfeitos * 3)]
    ];
    if (ctx.modo === 'treino' && ctx.nivelTreino) partes.push(['Treino nível ' + ctx.nivelTreino, venceu ? ctx.nivelTreino * 5 : 0]);
    var xp = partes.reduce(function (a, p) { return a + p[1]; }, 0);
    var c = { venceu: venceu, e: e, minVida: ctx.minVida !== undefined ? ctx.minVida : 1, revisao: l.p.revisao, modo: ctx.modo, nivelTreino: ctx.nivelTreino };
    var novas = CONQUISTAS.filter(function (q) { return (ctx.jaTem || []).indexOf(q.id) < 0 && q.teste(c); }).map(function (q) { return q.id; });
    return { xp: xp, partes: partes, conquistas: novas, venceu: venceu, empate: fim.vencedor === -1 };
  }

  function eloEsperado(a, b) { return 1 / (1 + Math.pow(10, (b - a) / 400)); }
  function novoElo(a, b, placar) { return Math.round(a + 24 * (placar - eloEsperado(a, b))); }

  // Aplica o resultado no progresso salvo do parceiro e devolve o que mudou
  function aplicar(prog, ganho, eloAdv, revisao) {
    prog = prog || novo();
    var antes = nivelDe(prog.xp);
    prog.xp += ganho.xp; prog.lutas++; if (ganho.venceu) prog.vitorias++;
    ganho.conquistas.forEach(function (c) { if (prog.conquistas.indexOf(c) < 0) prog.conquistas.push(c); });
    var eloAntes = prog.elo;
    if (eloAdv) prog.elo = novoElo(prog.elo, eloAdv, ganho.venceu ? 1 : (ganho.empate ? 0.5 : 0));
    var r = String(revisao || 1);
    prog.porRevisao[r] = prog.porRevisao[r] || { lutas: 0, vitorias: 0 };
    prog.porRevisao[r].lutas++; if (ganho.venceu) prog.porRevisao[r].vitorias++;
    var depois = nivelDe(prog.xp);
    return { prog: prog, subiu: depois > antes, nivel: depois, deltaElo: prog.elo - eloAntes,
      desbloqueados: COSMETICOS.filter(function (c) { return disponivelEm(c, prog) && !disponivelEm(c, { xp: xpParaNivel(antes), conquistas: prog.conquistas.filter(function (x) { return ganho.conquistas.indexOf(x) < 0; }) }); }) };
  }

  function disponivelEm(c, prog) { return c.nivel ? nivelDe(prog.xp) >= c.nivel : prog.conquistas.indexOf(c.conquista) >= 0; }
  function disponiveis(prog) { return COSMETICOS.filter(function (c) { return disponivelEm(c, prog || novo()); }); }

  // Nota fixa de cada rival de treino por nível
  function eloRival(nivel) { return [900, 1050, 1200][(nivel || 2) - 1]; }

  var api = { CONQUISTAS: CONQUISTAS, COSMETICOS: COSMETICOS, novo: novo, avaliar: avaliar, aplicar: aplicar, nivelDe: nivelDe, xpParaNivel: xpParaNivel,
    disponiveis: disponiveis, eloRival: eloRival, novoElo: novoElo };
  root.NexoProgresso = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
