/*
 * NEXO INDEPENDENTE — Relatório da batalha
 *   gerarRelatorio(luta, lado) -> { titulo, resumo[], pontosFortes[], vulnerabilidades[], melhorias[], momentos[], texto }
 * "texto" é o RELATÓRIO DA BATALHA NEXO, pronto para colar na IA do jogador.
 */
(function (root) {
  'use strict';
  var R = root.NexoRegras || require('./regras.js');

  function pct(a, b) { return b ? Math.round(100 * a / b) + '%' : '—'; }

  function gerarRelatorio(luta, lado) {
    var l = luta.lutadores[lado], o = luta.lutadores[1 - lado], e = l.est2, eo = o.est2;
    var fim = luta.fim || { vencedor: -1, motivo: 'tempo', t: luta.t };
    var venceu = fim.vencedor === lado, empate = fim.vencedor === -1;
    var resultado = empate ? 'EMPATE' : (venceu ? 'VITÓRIA' : 'DERROTA');
    var motivo = fim.motivo === 'nocaute' ? 'por nocaute' : 'no tempo';
    var dist = e.amostrasDist ? e.distanciaMedia / e.amostrasDist : 0;

    var resumo = [
      resultado + ' ' + motivo + ' contra ' + o.nome + ' em ' + Math.round(fim.t) + 's (' + luta.arena.nome + ').',
      'Vida final: ' + Math.round(l.vida / 10) + '% contra ' + Math.round(o.vida / 10) + '%.',
      'Dano causado ' + e.danoCausado + ' · recebido ' + e.danoRecebido + ' · bloqueado ' + Math.round(e.danoBloqueado) + '.'
    ];
    var acoes = [
      'Espada: ' + e.acertos.espada + '/' + e.tentativas.espada + ' acertos (' + pct(e.acertos.espada, e.tentativas.espada) + ')',
      'Canhão: ' + e.acertos.canhao + '/' + e.tentativas.canhao + ' (' + pct(e.acertos.canhao, e.tentativas.canhao) + ')',
      'Tiro carregado: ' + e.acertos.carregado + '/' + e.tentativas.carregado + ' (' + pct(e.acertos.carregado, e.tentativas.carregado) + ')',
      'Esquivas: ' + e.esquivas + ' tentadas, ' + e.esquivasOk + ' evitaram dano',
      'Bloqueios: ' + e.bloqueios + (e.bloqueiosPerfeitos ? ' (' + e.bloqueiosPerfeitos + ' perfeitos)' : '') + (e.quebrasGuarda ? ', guarda quebrada ' + e.quebrasGuarda + 'x' : ''),
      'Contra-ataques: ' + e.contraAtaques + ' · ataques interrompidos pelo adversário: ' + e.interrompido,
      'Tempo em cobertura: ' + e.tempoCobertura.toFixed(1) + 's · distância média: ' + dist.toFixed(1) + ' casas'
    ];
    // energia desperdiçada: estimada a partir dos ataques que realmente erraram (custos reais desta luta)
    var B = R.BASE, desperd = 0;
    desperd += Math.max(0, e.tentativas.canhao - e.acertos.canhao) * (B.canhao.energia || 0);
    desperd += Math.max(0, e.tentativas.carregado - e.acertos.carregado) * (B.carregado.energia || 0);
    desperd += Math.max(0, e.esquivas - e.esquivasOk) * (B.esquiva.energia || 0);
    l.habs.forEach(function (h, i) { if (h.tipo !== 'teleporte' && h.tipo !== 'barreira') desperd += Math.max(0, e.habUsos[i] - e.habAcertos[i]) * h.energia; });
    desperd = Math.round(desperd);
    acoes.push('Energia gasta em ataques e esquivas que não renderam: ~' + desperd);
    acoes.push('Aberturas do adversário ao alcance: ' + (e.oportunidadesAproveitadas + e.oportunidadesPerdidas) + ' · aproveitadas ' + e.oportunidadesAproveitadas + ' · perdidas ' + e.oportunidadesPerdidas);
    if (e.derrubou || e.quedas) acoes.push('Derrubadas: causou ' + (e.derrubou || 0) + ' · sofreu ' + (e.quedas || 0));
    var habs = l.p.habilidades.map(function (h, i) {
      return h.nome + ' (' + h.id + '): usada ' + e.habUsos[i] + 'x, acertou ' + e.habAcertos[i] + 'x, dano ' + e.habDano[i];
    });
    if (e.pedidos.feitos) acoes.push('Cartuchos pedidos pelo jogador: ' + e.pedidos.feitos + ' (' + e.pedidos.executados + ' executados, ' + e.pedidos.expirados + ' expiraram)');

    var fortes = [], fracos = [], melhorias = [];
    var tiros = e.tentativas.canhao + e.tentativas.carregado, acertosTiro = e.acertos.canhao + e.acertos.carregado;
    if (e.contraAtaques >= 3) fortes.push('Pune bem as aberturas (' + e.contraAtaques + ' contra-ataques).');
    if (e.esquivasOk >= 4) fortes.push('Leitura de ameaças boa: ' + e.esquivasOk + ' ataques evitados.');
    if (e.danoBloqueado > 200) fortes.push('Escudo eficiente: ' + Math.round(e.danoBloqueado) + ' de dano bloqueado.');
    if (e.tentativas.espada >= 4 && e.acertos.espada / e.tentativas.espada > 0.5) fortes.push('Espada precisa (' + pct(e.acertos.espada, e.tentativas.espada) + ').');
    if (eo.interrompido >= 3) fortes.push('Interrompeu ' + eo.interrompido + ' ataques do adversário.');

    if (tiros >= 5 && acertosTiro / tiros < 0.3) {
      fracos.push('Muitos tiros perdidos (' + pct(acertosTiro, tiros) + ' de acerto).');
      melhorias.push('Usar "distancia": "media" ou reação { "quando": "inimigo_vulneravel", "fazer": "disparar" } para atirar só em aberturas.');
    }
    if (e.interrompido >= 3) {
      fracos.push('Teve ' + e.interrompido + ' ataques interrompidos no preparo.');
      melhorias.push('Evitar preparar ataques lentos colado no adversário' + (l.estiloId !== 'estrategico' ? '; experimentar o estilo "estrategico"' : '') + ' ou adicionar { "quando": "inimigo_perto", "fazer": "espada" }.');
    }
    if (e.semEnergia >= 4 || e.quebrasGuarda) {
      fracos.push('Ficou sem energia em momentos importantes' + (e.quebrasGuarda ? ' e teve a guarda quebrada' : '') + '.');
      melhorias.push('Adicionar { "quando": "energia_baixa", "fazer": "poupar_energia" } ou { "quando": "energia_baixa", "fazer": "buscar_cobertura" }.');
    }
    var danoTiroRecebido = eo.acertos.canhao + eo.acertos.carregado;
    if (danoTiroRecebido >= 5 && e.bloqueios < 3) {
      fracos.push('Recebeu ' + danoTiroRecebido + ' tiros sem se defender.');
      melhorias.push('Adicionar { "quando": "projetil_chegando", "fazer": "defender" } ou { "quando": "inimigo_preparando", "fazer": "buscar_cobertura" }.');
    }
    if (eo.contraAtaques >= 3) {
      fracos.push('Deixou aberturas: sofreu ' + eo.contraAtaques + ' contra-ataques.');
      melhorias.push('Habilidades com recuperação longa (ex.: Lâmina de Plasma, Reflexo Espelhado) devem ser usadas quando o adversário estiver vulnerável.');
    }
    l.p.habilidades.forEach(function (h, i) {
      if (e.habUsos[i] === 0) { fracos.push('Não usou ' + h.nome + '.'); melhorias.push('Criar uma reação que use a habilidade ' + (i + 1) + ', ou trocá-la por outra que combine com o estilo.'); }
      else if (e.habUsos[i] >= 3 && e.habAcertos[i] === 0 && R.habilidade(h.id).tipo !== 'teleporte' && R.habilidade(h.id).tipo !== 'barreira') { fracos.push(h.nome + ' errou todas as ' + e.habUsos[i] + ' vezes.'); }
    });
    if (e.oportunidadesPerdidas >= 3) {
      fracos.push('Deixou passar ' + e.oportunidadesPerdidas + ' aberturas do adversário sem punir.');
      melhorias.push('Adicionar { "quando": "inimigo_vulneravel", "fazer": "contra_atacar" } ou { "quando": "inimigo_caido", "fazer": "contra_atacar" }.');
    }
    if (desperd > 150) {
      fracos.push('Desperdiçou cerca de ' + desperd + ' de energia em ataques que não acertaram.');
      melhorias.push('Adicionar { "quando": ["energia_baixa", "inimigo_longe"], "fazer": "poupar_energia" } ou usar o modificador "eficiente" em um cartucho.');
    }
    if ((e.quedas || 0) >= 2) fracos.push('Foi derrubado ' + e.quedas + ' vezes por golpes fortes.');
    if ((e.derrubou || 0) >= 2) fortes.push('Derrubou o adversário ' + e.derrubou + ' vezes.');
    if (e.oportunidadesAproveitadas >= 3 && e.oportunidadesAproveitadas > e.oportunidadesPerdidas) fortes.push('Aproveitou ' + e.oportunidadesAproveitadas + ' aberturas do adversário.');
    if (e.tempoSemVisao > fim.t * 0.5 && !venceu) melhorias.push('Passou muito tempo sem ver o adversário; adicionar { "quando": "sem_linha_de_visao", "fazer": "flanquear" }.');
    if (!fortes.length) fortes.push('Sem destaque claro nesta luta.');
    if (!fracos.length) fracos.push('Nenhuma falha grave detectada.');
    if (!melhorias.length) melhorias.push(venceu ? 'Manter a estratégia e testar contra rivais de estilo diferente.' : 'Experimentar outra distância preferida ou outro estilo.');

    var momentos = luta.momentos.slice().sort(function (a, b) { return b.peso - a.peso || a.t - b.t; }).slice(0, 5)
      .sort(function (a, b) { return a.t - b.t; })
      .map(function (m) { return Math.round(m.t) + 's — ' + m.texto; });

    var est = l.p.estrategia || {};
    var texto = [
      'RELATÓRIO DA BATALHA NEXO (motor ' + R.VERSAO + ')',
      'Meu parceiro: ' + l.nome + ' (revisão ' + (l.p.revisao || 1) + ') · estilo ' + est.estilo + ' · distância ' + (est.distancia || 'padrão'),
      'Cartuchos: ' + l.p.habilidades.map(function (h) { return h.id + ((h.modificadores || []).length ? '+' + h.modificadores.join('+') : ''); }).join(', '),
      'Adversário: ' + o.nome + ' · estilo ' + o.estiloId + ' · habilidades: ' + o.p.habilidades.map(function (h) { return h.id; }).join(', '),
      '',
      'RESULTADO', resumo.join('\n'), '',
      'AÇÕES', acoes.join('\n'), '',
      'HABILIDADES', habs.join('\n'), '',
      'MOMENTOS DECISIVOS', momentos.join('\n') || '—', '',
      'PONTOS FORTES', fortes.map(function (x) { return '- ' + x; }).join('\n'), '',
      'VULNERABILIDADES', fracos.map(function (x) { return '- ' + x; }).join('\n'), '',
      'OPORTUNIDADES DE MELHORIA', melhorias.map(function (x) { return '- ' + x; }).join('\n'), '',
      'ESTRATÉGIA ATUAL (JSON)', JSON.stringify(l.p.estrategia), '',
      'Pedido: analise este relatório em palavras simples, sugira até duas mudanças e, se eu concordar, devolva o bloco ===NEXO INÍCIO=== ... ===NEXO FIM=== completo com "revisao" aumentada em 1, seguindo as leis do guia.'
    ].join('\n');

    return { resultado: resultado, venceu: venceu, empate: empate, resumo: resumo, acoes: acoes, habilidades: habs,
      pontosFortes: fortes, vulnerabilidades: fracos, melhorias: melhorias, momentos: momentos, texto: texto,
      energiaDesperdicada: desperd, oportunidadesPerdidas: e.oportunidadesPerdidas };
  }

  var api = { gerarRelatorio: gerarRelatorio };
  root.NexoRelatorio = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
