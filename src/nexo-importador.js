/*
 * NEXO — Importador do código do parceiro
 *
 *   extrairBloco(texto)              -> { ok, json, erro }
 *   validarParceiro(dados, catalogo) -> { ok, parceiro, problemas[] }
 *   gerarPedidoCorrecao(problemas, parceiro, catalogo) -> texto para colar na IA
 *
 * Cada problema: { codigo, nivel: 'bloqueia' | 'ajusta', mensagem, correcao }
 *   mensagem = texto simples para o jogador
 *   correcao = linha para o PEDIDO DE CORREÇÃO enviado à IA (ou null)
 *
 * Nada aqui executa código vindo do jogador: só JSON.parse e cópia de campos
 * conhecidos. Campos numéricos de combate enviados pela IA são descartados.
 * Esta mesma validação deve rodar de novo no servidor ao salvar.
 */
(function (root) {
  'use strict';

  var FORMATO_ATUAL = 1;
  var FORMAS = ['humanoide', 'robo', 'criatura', 'outro'];

  // ---------- extração tolerante ----------

  function normalizarTexto(t) {
    return String(t || '')
      .replace(/\r\n?/g, '\n')
      .replace(/[“”„″]/g, '"')
      .replace(/[‘’′]/g, "'")
      .replace(/ /g, ' ')
      .replace(/^﻿/, '');
  }

  function limparJson(t) {
    return t
      .replace(/^\s*```[a-zA-Z]*\s*$/gm, '')   // cercas de código markdown
      .replace(/,\s*([}\]])/g, '$1')           // vírgula sobrando
      .trim();
  }

  function maiorObjetoNexo(t) {
    // procura objetos {...} balanceados que contenham "nexo"
    var melhor = null;
    for (var i = 0; i < t.length; i++) {
      if (t[i] !== '{') continue;
      var prof = 0, emStr = false, esc = false;
      for (var j = i; j < t.length; j++) {
        var c = t[j];
        if (emStr) {
          if (esc) esc = false;
          else if (c === '\\') esc = true;
          else if (c === '"') emStr = false;
          continue;
        }
        if (c === '"') emStr = true;
        else if (c === '{') prof++;
        else if (c === '}') {
          prof--;
          if (prof === 0) {
            var trecho = t.slice(i, j + 1);
            if (/"nexo"\s*:\s*"parceiro"/.test(trecho) && (!melhor || trecho.length > melhor.length)) melhor = trecho;
            i = j;
            break;
          }
        }
      }
    }
    return melhor;
  }

  function extrairBloco(texto) {
    var t = normalizarTexto(texto);
    if (!t.trim()) return { ok: false, erro: 'vazio' };
    var m = t.match(/=+\s*NEXO\s+IN[IÍ]CIO\s*=+([\s\S]*?)=+\s*NEXO\s+FIM\s*=+/i);
    var bruto = m ? m[1] : null;
    if (!bruto) {
      var inicio = t.search(/=+\s*NEXO\s+IN[IÍ]CIO\s*=+/i);
      if (inicio >= 0) bruto = t.slice(inicio).replace(/=+\s*NEXO\s+IN[IÍ]CIO\s*=+/i, ''); // sem marcador final
      else bruto = maiorObjetoNexo(t);
    }
    if (!bruto) return { ok: false, erro: 'nao_encontrado' };
    var limpo = limparJson(bruto);
    var a = limpo.indexOf('{'), b = limpo.lastIndexOf('}');
    if (a < 0 || b < a) return { ok: false, erro: 'json_invalido' };
    try {
      return { ok: true, json: JSON.parse(limpo.slice(a, b + 1)) };
    } catch (e) {
      return { ok: false, erro: 'json_invalido', detalhe: e.message };
    }
  }

  // ---------- saneamento ----------

  function texto(v, max) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') v = String(v);
    v = v.replace(/<[^>]*>/g, '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim();
    return v.length > max ? v.slice(0, max).trim() : v;
  }

  function foiCortado(v, max) {
    return typeof v === 'string' && v.replace(/\s+/g, ' ').trim().length > max;
  }

  function arquivo(v, padrao) {
    var t = texto(v, 60);
    return /^[\w\-. ]+\.png$/i.test(t) && t.indexOf('..') < 0 ? t : padrao;
  }

  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  }

  function idsDe(lista) {
    return lista.map(function (x) { return typeof x === 'string' ? x : x.id; });
  }

  // ---------- validação ----------

  function validarParceiro(dados, cat) {
    var P = [];
    function bloqueia(codigo, mensagem, correcao) { P.push({ codigo: codigo, nivel: 'bloqueia', mensagem: mensagem, correcao: correcao }); }
    function ajusta(codigo, mensagem, correcao) { P.push({ codigo: codigo, nivel: 'ajusta', mensagem: mensagem, correcao: correcao || null }); }

    if (!dados || typeof dados !== 'object' || Array.isArray(dados) || dados.nexo !== 'parceiro') {
      bloqueia('tipo', 'Esse código não é de um parceiro do NEXO.',
        'O bloco precisa começar com "nexo": "parceiro". Devolva o bloco completo no formato do guia.');
      return { ok: false, parceiro: null, problemas: P };
    }

    var formato = parseInt(dados.formato, 10) || FORMATO_ATUAL;
    if (formato > FORMATO_ATUAL) {
      ajusta('formato_novo', null, null);
    }

    var id = dados.identidade && typeof dados.identidade === 'object' ? dados.identidade : {};
    var limites = { nome: 24, aparencia: 400, personalidade: 300 };
    var parceiro = {
      nexo: 'parceiro',
      formato: FORMATO_ATUAL,
      guia: texto(dados.guia, 20),
      revisao: Math.max(1, parseInt(dados.revisao, 10) || 1),
      identidade: {
        nome: texto(id.nome, limites.nome),
        forma: FORMAS.indexOf(semAcento(id.forma)) >= 0 ? semAcento(id.forma) : 'humanoide',
        aparencia: texto(id.aparencia, limites.aparencia),
        personalidade: texto(id.personalidade, limites.personalidade),
        cores: [],
        falas: { entrada: '', vitoria: '', derrota: '' }
      },
      habilidades: [],
      estrategia: { estilo: cat.estiloPadrao, distancia: null, reacoes: [] },
      imagens: { retrato: 'retrato.png', movimentos: 'movimentos.png' },
      prompts_imagem: { retrato: '', movimentos: [], icones: [] }
    };

    // identidade
    var nomes = { nome: 'um nome', aparencia: 'uma descrição da aparência', personalidade: 'uma personalidade' };
    ['nome', 'aparencia', 'personalidade'].forEach(function (k) {
      var v = parceiro.identidade[k];
      if (!v || (k === 'nome' && v.length < 2)) {
        bloqueia('falta_' + k, 'Seu parceiro ainda não tem ' + nomes[k] + '. Peça para sua IA completar.',
          'Falta o campo identidade.' + k + '. Pergunte ao jogador e devolva o bloco completo.');
      } else if (foiCortado(id[k], limites[k])) {
        ajusta('cortado_' + k, null, null);
      }
    });
    if (Array.isArray(id.cores)) {
      parceiro.identidade.cores = id.cores.map(function (c) { return texto(c, 9); })
        .filter(function (c) { return /^#[0-9a-f]{6}$/i.test(c); }).slice(0, 3);
    }
    if (id.falas && typeof id.falas === 'object') {
      ['entrada', 'vitoria', 'derrota'].forEach(function (k) { parceiro.identidade.falas[k] = texto(id.falas[k], 80); });
    }

    // aparência no jogo (cosmética, sempre completada com padrões)
    if (cat.aparencia) parceiro.aparencia = cat.aparencia(dados.aparencia_jogo || dados.aparencia, parceiro.identidade);

    // habilidades
    var total = cat.totalHabilidades || 3;
    var porId = {};
    cat.habilidades.forEach(function (h) { porId[h.id] = h; });
    var listaIds = cat.habilidades.map(function (h) { return h.id + ' (' + h.custo + ')'; }).join(', ');
    var habs = Array.isArray(dados.habilidades) ? dados.habilidades : [];
    var vistos = {}, repetida = false, soma = 0;

    habs.forEach(function (h, i) {
      h = h && typeof h === 'object' ? h : {};
      var hid = texto(h.id, 40);
      var base = porId[hid];
      var nome = texto(h.nome, 24) || (base ? base.nome : '');
      if (!base) {
        bloqueia('hab_inexistente', 'A habilidade "' + (nome || hid || ('nº ' + (i + 1))) + '" não existe no NEXO. Sua IA pode trocar por uma parecida.',
          'O id "' + (hid || '(vazio)') + '" não existe. Troque pela habilidade autorizada mais parecida: ' + listaIds + '.');
      } else {
        if (vistos[hid]) repetida = true;
        vistos[hid] = true;
        var cc = cat.custoHabilidade ? cat.custoHabilidade(h, base) : { custo: base.custo, modificadores: [] };
        soma += cc.custo; // custo SEMPRE calculado pelo catálogo (efeito base + modificadores)
      }
      parceiro.habilidades.push({
        id: hid,
        nome: nome,
        visual: texto(h.visual, 200),
        icone: arquivo(h.icone, 'habilidade' + (i + 1) + '.png'),
        custo: base ? (cat.custoHabilidade ? cat.custoHabilidade(h, base).custo : base.custo) : null,
        modificadores: base && cat.custoHabilidade ? cat.custoHabilidade(h, base).modificadores : [],
        elemento: base ? base.elemento : null
      });
      // visual criativo da habilidade (elemento, gesto, efeito): definido pelo catálogo do jogo
      if (cat.visualHabilidade) {
        var extra = cat.visualHabilidade(h, base, i);
        for (var ek in extra) parceiro.habilidades[parceiro.habilidades.length - 1][ek] = extra[ek];
      }
    });

    if (habs.length !== total) {
      bloqueia('qtd_habilidades', 'Seu parceiro precisa de exatamente ' + total + ' habilidades diferentes.',
        'O parceiro tem ' + habs.length + ' habilidade(s). Escolha exatamente ' + total + ' diferentes da lista autorizada.');
    } else if (repetida) {
      bloqueia('hab_repetida', 'Seu parceiro precisa de ' + total + ' habilidades diferentes, sem repetir.',
        'Há habilidades repetidas. Escolha ' + total + ' ids diferentes da lista autorizada.');
    }
    if (soma > cat.orcamento) {
      bloqueia('orcamento', 'As habilidades somam ' + soma + ' pontos e o limite é ' + cat.orcamento + '. Troque uma por outra mais leve.',
        'As habilidades somam ' + soma + ' pontos; o limite é ' + cat.orcamento + '. Troque uma delas mantendo o estilo do parceiro. Custos: ' + listaIds + '.');
    }
    parceiro.pontos = soma;

    // estratégia (ajusta, nunca bloqueia)
    var est = dados.estrategia && typeof dados.estrategia === 'object' ? dados.estrategia : {};
    var foraVocab = false;
    var estilo = semAcento(est.estilo);
    if (cat.estilos.indexOf(estilo) >= 0) parceiro.estrategia.estilo = estilo;
    else if (est.estilo) foraVocab = true;
    var dist = semAcento(est.distancia);
    if (cat.distancias.indexOf(dist) >= 0) parceiro.estrategia.distancia = dist;
    else if (est.distancia) foraVocab = true;

    var conds = idsDe(cat.condicoes), acoes = idsDe(cat.acoes);
    var nHab = parceiro.habilidades.length;
    // regras "quando → fazer": "quando" pode ser uma condição ou uma lista (todas precisam valer)
    var regras = (Array.isArray(est.reacoes) ? est.reacoes : []).concat(Array.isArray(est.regras) ? est.regras : []);
    regras.forEach(function (r) {
      if (!r || typeof r !== 'object') { foraVocab = true; return; }
      var lista = Array.isArray(r.quando) ? r.quando.slice(0, 3) : [r.quando];
      var qs = lista.map(semAcento), f = semAcento(r.fazer);
      var mHab = f.match(/^usar_habilidade_(\d+)$/);
      var acaoOk = acoes.indexOf(f) >= 0 && (!mHab || parseInt(mHab[1], 10) <= nHab);
      var condOk = qs.length > 0 && qs.every(function (q) { return conds.indexOf(q) >= 0; });
      if (condOk && acaoOk) {
        if (parceiro.estrategia.reacoes.length < cat.maxReacoes) parceiro.estrategia.reacoes.push({ quando: qs.length === 1 ? qs[0] : qs, fazer: f });
      } else if (lista.length || f) foraVocab = true;
    });
    // traços de personalidade (0-100) e prioridades: mudam pesos de decisão, nunca atributos
    if (est.tracos && typeof est.tracos === 'object') {
      parceiro.estrategia.tracos = {};
      ['impulsividade', 'paciencia', 'mobilidade', 'risco'].forEach(function (k) {
        var v = parseInt(est.tracos[k], 10);
        if (!isNaN(v)) parceiro.estrategia.tracos[k] = Math.max(0, Math.min(100, v));
      });
    }
    if (Array.isArray(est.prioridades) && cat.prioridades) {
      var pr = est.prioridades.map(semAcento).filter(function (x, i, arr) { return cat.prioridades.indexOf(x) >= 0 && arr.indexOf(x) === i; });
      if (pr.length) parceiro.estrategia.prioridades = pr;
    }
    if (foraVocab) {
      ajusta('estrategia_vocab', null,
        'Use apenas as palavras de estratégia do guia (estilo, distância, quando, fazer).');
    }

    // imagens e prompts
    if (dados.imagens && typeof dados.imagens === 'object') {
      parceiro.imagens.retrato = arquivo(dados.imagens.retrato, 'retrato.png');
      parceiro.imagens.movimentos = arquivo(dados.imagens.movimentos, 'movimentos.png');
    }
    var pi = dados.prompts_imagem && typeof dados.prompts_imagem === 'object' ? dados.prompts_imagem : {};
    parceiro.prompts_imagem.retrato = texto(pi.retrato, 1200);
    if (Array.isArray(pi.movimentos)) parceiro.prompts_imagem.movimentos = pi.movimentos.slice(0, 12).map(function (x) { return texto(x, 1200); });
    if (Array.isArray(pi.icones)) parceiro.prompts_imagem.icones = pi.icones.slice(0, 3).map(function (x) { return texto(x, 600); });

    var ok = !P.some(function (p) { return p.nivel === 'bloqueia'; });
    return { ok: ok, parceiro: parceiro, problemas: P };
  }

  function problemaExtracao(erro) {
    return {
      codigo: 'extracao_' + erro,
      nivel: 'bloqueia',
      mensagem: erro === 'vazio'
        ? 'Cole aqui o código que sua IA devolveu.'
        : 'Não encontrei o código do parceiro. Copie a resposta da IA desde ===NEXO INÍCIO=== até ===NEXO FIM===.',
      correcao: 'O bloco veio incompleto ou com JSON inválido. Envie o bloco completo de novo, só com JSON válido entre os marcadores ===NEXO INÍCIO=== e ===NEXO FIM===.'
    };
  }

  function importarTexto(textoColado, cat) {
    var ex = extrairBloco(textoColado);
    if (!ex.ok) return { ok: false, parceiro: null, problemas: [problemaExtracao(ex.erro)] };
    return validarParceiro(ex.json, cat);
  }

  function gerarPedidoCorrecao(problemas, parceiro, cat) {
    var linhas = problemas.filter(function (p) { return p.correcao; }).map(function (p) { return '- ' + p.correcao; });
    if (!linhas.length) return '';
    var nome = parceiro && parceiro.identidade && parceiro.identidade.nome ? parceiro.identidade.nome : '(sem nome)';
    return [
      'PEDIDO DE CORREÇÃO NEXO (guia ' + cat.versaoGuia + ')',
      'Parceiro: ' + nome,
      'Corrija apenas isto e devolva o bloco completo:'
    ].concat(linhas).concat([
      'Habilidades autorizadas: ' + cat.habilidades.map(function (h) { return h.id + ' (' + h.custo + ')'; }).join(', ') + ' — limite ' + cat.orcamento + ' pontos.'
    ]).join('\n');
  }

  var api = {
    FORMATO_ATUAL: FORMATO_ATUAL,
    extrairBloco: extrairBloco,
    validarParceiro: validarParceiro,
    importarTexto: importarTexto,
    gerarPedidoCorrecao: gerarPedidoCorrecao
  };
  root.NexoImportador = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
