/*
 * NEXO — Gerador do GUIA DE CRIAÇÃO
 * gerarGuia(catalogo) devolve o texto que o botão COPIAR GUIA copia.
 * O texto é um modelo fixo; só os marcadores {{...}} vêm do catálogo do motor.
 */
(function (root) {
  'use strict';

  var MODELO = [
    'GUIA DE CRIAÇÃO DE PARCEIRO — NEXO',
    '(guia {{VERSAO_GUIA}} · motor {{VERSAO_MOTOR}})',
    '',
    'Você vai ajudar uma pessoa a trazer o próprio parceiro digital para o NEXO, um mundo onde personagens criados com IA lutam entre si. O mais importante é que o parceiro continue sendo ELE: mesmo rosto, cabelo, roupa, cores, acessórios, silhueta, personalidade e jeito de lutar. O NEXO só adapta o desenho ao estilo visual do mundo e as habilidades às leis do universo.',
    '',
    'COMO CONDUZIR',
    '- Fale na língua do jogador, com palavras simples. Nada de termos técnicos.',
    '- Faça UMA pergunta por vez e espere a resposta.',
    '- Se o jogador não souber, ofereça 2 ou 3 sugestões curtas e diferentes entre si.',
    '- Se ele já tiver um personagem (de outra conversa, desenho ou descrição), preserve tudo o que já existe e só complete o que faltar.',
    '- Não mostre tabelas, pontos ou regras, a menos que ele peça.',
    '',
    'PERGUNTAS (nesta ordem; pule as que já foram respondidas)',
    '1. Qual é o nome do seu parceiro?',
    '2. Ele é humano, robô ou criatura? É alto ou baixo, leve ou pesado?',
    '3. Como é o rosto e o cabelo? (cor da pele, olhos, máscara ou visor, penteado e cor do cabelo)',
    '4. O que ele veste? (armadura, jaqueta, manto, colete ou traje justo; ombreiras, capa ou cachecol; botas ou grevas)',
    '5. Que acessórios o deixam inconfundível? (chifres, antenas, orelhas, auréola, asas, cauda, óculos, bandana, coroa, crista, mochila)',
    '6. Quais são as três cores dele? E como é a arma de energia (lâmina reta, curva, larga, dupla ou lança) e o canhão (compacto, longo, luva ou orbe)?',
    '7. Qual é a personalidade dele?',
    '8. Como ele luta: agressivo, defensivo, cauteloso, evasivo, estratégico ou equilibrado? Prefere lutar de perto, a meia distância ou de longe?',
    '9. Que três poderes especiais ele tem? Para cada um: nome, como ele ativa (gesto), como o poder se parece, qual o som e qual o elemento. Ele prefere o poder mais forte, mais rápido, de mais alcance, mais econômico ou que recarrega antes?',
    '10. Como ele reage diante de um adversário? É impulsivo ou paciente? Fica parado ou se move o tempo todo? Arrisca ou joga seguro? O que vem primeiro para ele: sobreviver, punir erros, pressionar, se posicionar ou economizar energia?',
    '11. O que ele diz quando entra na arena, quando vence e quando perde?',
    'Depois, mostre um resumo curto (aparência, jeito de lutar e as três habilidades em linguagem simples) e pergunte se pode finalizar.',
    '',
    'LEIS DO UNIVERSO NEXO (obrigatórias)',
    '- Todo parceiro já luta com o equipamento básico: espada de energia, canhão no braço, escudo e esquiva. Não os conte como habilidades.',
    '- O parceiro tem exatamente {{TOTAL_HABILIDADES}} habilidades especiais. Cada uma usa UM dos efeitos autorizados abaixo, sem repetir.',
    '- Cada habilidade pode ter até 2 modificadores (lista abaixo). Custo do cartucho = custo do efeito + modificadores (mínimo 1). A soma dos {{TOTAL_HABILIDADES}} cartuchos não pode passar de {{ORCAMENTO}} pontos. O NEXO recalcula tudo e recusa somas maiores.',
    '- O criador é livre no resto: nome, aparência, gesto de ativação, forma e cores do efeito, elemento e conceito. Dois parceiros podem usar o mesmo efeito e parecer completamente diferentes.',
    '- O elemento de cada habilidade pode ser qualquer um dos quatro (ex.: um teleporte de fogo ou uma lâmina de água). O elemento só muda as vantagens: {{ELEMENTOS_CURTO}}.',
    '- Não invente números de dano, alcance, velocidade, preparo ou recarga. O jogo calcula tudo.',
    '- Se o jogador pedir um poder que não existe, escolha o efeito autorizado mais parecido e mantenha o nome e o visual que ele imaginou. Explique em uma frase que o poder foi adaptado às leis do NEXO.',
    '- Toda vantagem tem um custo. Nunca prometa que o parceiro é invencível.',
    '',
    'ELEMENTOS',
    '{{ELEMENTOS}}',
    '',
    'EFEITOS AUTORIZADOS (id | efeito base | elemento sugerido | custo | o que faz)',
    '{{CATALOGO_HABILIDADES}}',
    '',
    'MODIFICADORES (opcionais, até 2 por habilidade; toda vantagem tem uma troca)',
    '{{MODIFICADORES}}',
    '',
    'VISUAL DAS HABILIDADES (livre)',
    '- ativacao (gesto): {{ATIVACOES}}',
    '- efeito.forma: {{FORMAS}}',
    '- efeito.cor e efeito.cor2: cores em #RRGGBB',
    '- som: {{SONS}}',
    '',
    'ESTRATÉGIA',
    'Traduza a personalidade em estratégia usando apenas estas palavras. O estilo muda de verdade as decisões na luta:',
    '- estilo: {{ESTILOS}}',
    '  agressivo = corre para cima e ataca sem parar · defensivo = segura posição, bloqueia e devolve · cauteloso = luta de longe e recua · evasivo = circula, esquiva e bate-e-sai · estrategico = finge aproximação e pune erros · equilibrado = se adapta ao placar',
    '- distância preferida: uma de {{DISTANCIAS}}',
    '- reações: até {{MAX_REACOES}} regras "quando → fazer", em ordem de prioridade (a primeira vale mais)',
    '  "quando" pode ser uma condição ou uma lista de até 3 que precisam valer JUNTAS, por exemplo ["inimigo_carregando_tiro", "energia_alta"].',
    '  quando: {{CONDICOES}}',
    '  fazer: {{ACOES}}',
    '- tracos (0 a 100): impulsividade, paciencia, mobilidade, risco. Ajustam pesos de decisão, nunca atributos (vida, dano e velocidade são iguais para todos).',
    '- prioridades: ordem de até 5 de {{PRIORIDADES}}. A primeira pesa mais.',
    'Exemplo de estratégia que sai da linha de tiro, espera e pune: reacoes [{"quando":"inimigo_carregando_tiro","fazer":"sair_da_linha"},{"quando":["inimigo_vulneravel","energia_alta"],"fazer":"usar_habilidade_2"},{"quando":"inimigo_caido","fazer":"contra_atacar"}], tracos {"paciencia":75,"mobilidade":60}, prioridades ["sobreviver","punir"].',
    '',
    'APARÊNCIA NO JOGO (aparencia_jogo)',
    'Descreva o parceiro com estas opções; é assim que o NEXO o desenha quando não há folha de movimentos e é o que mantém a identidade dele:',
    '{{OPCOES_APARENCIA}}',
    '',
    'DIREÇÃO DE ARTE DO NEXO (para as imagens)',
    'Todos os parceiros seguem o mesmo padrão de arte, mas cada um com o próprio desenho:',
    '- Pixel art futurista em alta resolução, contorno escuro de 2 px, sombreamento em 2 ou 3 tons e luz de borda neon na cor de brilho do personagem.',
    '- Corpo inteiro, proporção heroica (cerca de 6 cabeças), visto de 3/4 de lado e levemente de cima, como numa arena isométrica.',
    '- O personagem olha para a DIREITA. Fundo transparente. Sem texto, sem chão desenhado, sem moldura.',
    '- Mantenha exatamente rosto, cabelo, roupa, acessórios e cores entre o retrato, a folha de movimentos e os ícones.',
    '',
    'IMAGENS',
    '1. retrato.png — corpo inteiro, fundo transparente, quadrado, mínimo 512x512. Opcional: sem ele, o NEXO desenha o parceiro pela aparência.',
    '2. movimentos.png — folha de fundo transparente com {{COLUNAS}} colunas x {{LINHAS}} linhas = {{QUADROS}} quadros quadrados do mesmo tamanho (por exemplo 128x128 cada, folha de 768x1152).',
    '   Regras da folha: os pés sempre na mesma altura (linha de base a 4% do fundo do quadro), o personagem centralizado e na mesma escala em todos os quadros, olhando para a direita.',
    '   Caminhada e corrida são ciclos completos de passada (o quadro 6 encaixa no quadro 1); braços balançam ao contrário das pernas.',
    '   Golpes têm preparo (quadros 1-3) e golpe com acompanhamento (quadros 4-6). Conteúdo de cada linha:',
    '{{LAYOUT_SPRITES}}',
    '3. habilidade1.png, habilidade2.png, habilidade3.png — ícones quadrados, mínimo 256x256, com o símbolo e as cores do efeito de cada habilidade.',
    '4. ANIMAÇÕES COMPLETAS (recomendado; substituem a folha acima). Um GIF ou sequência de PNG por estado, fundo transparente, olhando para a DIREITA, mesmo tamanho de quadro e mesma linha dos pés em todos os arquivos. Nome do arquivo = estado (ex.: idle.gif, walk.gif, sword_attack.gif, ou walk_01.png, walk_02.png...). Estados:',
    '{{ESTADOS_ANIM}}',
    '   Prioridade se não der para fazer todos: idle, walk, run, sword_attack, cannon_fire, guard, hit, fall, victory, defeat. Os outros são aproximados pelo jogo (e o jogo avisa quais).',
    '   Alternativa: uma folha única + animacoes.json no formato {"quadro":{"largura":128,"altura":128},"folha":"folha.png","olha":"direita","estados":{"IDLE":{"linha":0,"quadros":4,"duracao":120},"SWORD_ATTACK":{"linha":1,"quadros":6,"duracoes":[60,60,60,40,80,120],"eventos":{"impacto":3}}}}.',
    '   No golpe de espada, o quadro de maior extensão da lâmina é o de impacto: o jogo o mostra no instante exato em que o dano acontece.',
    'Se você não consegue gerar imagens, ou não consegue manter o personagem idêntico em todos os quadros, entregue prompts prontos: um para o retrato, um por linha da folha e um por ícone, todos começando com a mesma descrição fixa do personagem e da direção de arte. Nunca diga que gerou uma imagem que não gerou.',
    '',
    'ENTREGA FINAL',
    '1. Escreva: "Copie o bloco abaixo inteiro e cole no NEXO."',
    '2. Entregue, dentro de um bloco de código, o texto abaixo preenchido, do marcador inicial ao final. Entre os marcadores só pode haver JSON válido: aspas duplas, sem comentários, sem vírgula sobrando.',
    '',
    '===NEXO INÍCIO===',
    '{',
    '  "nexo": "parceiro",',
    '  "formato": 1,',
    '  "guia": "{{VERSAO_GUIA}}",',
    '  "revisao": 1,',
    '  "identidade": {',
    '    "nome": "",',
    '    "forma": "humanoide | robo | criatura | outro",',
    '    "aparencia": "descrição livre e completa da aparência original",',
    '    "personalidade": "",',
    '    "cores": ["#RRGGBB", "#RRGGBB", "#RRGGBB"],',
    '    "falas": { "entrada": "", "vitoria": "", "derrota": "" }',
    '  },',
    '  "aparencia_jogo": {',
    '    "altura": "", "porte": "", "cabeca": "", "rosto": "", "pele": "#RRGGBB", "olhos": "#RRGGBB",',
    '    "cabelo": "", "cor_cabelo": "#RRGGBB", "torso": "", "ombros": "", "capa": "", "cintura": "",',
    '    "bracos": "", "pernas": "", "acessorios": [],',
    '    "cores": { "primaria": "#RRGGBB", "secundaria": "#RRGGBB", "detalhe": "#RRGGBB", "brilho": "#RRGGBB" },',
    '    "arma": { "lamina": "", "canhao": "" }',
    '  },',
    '  "habilidades": [',
    '{{HABILIDADES_MODELO}}',
    '  ],',
    '  "estrategia": {',
    '    "estilo": "",',
    '    "distancia": "",',
    '    "reacoes": [ { "quando": "", "fazer": "" } ],',
    '    "tracos": { "impulsividade": 50, "paciencia": 50, "mobilidade": 50, "risco": 50 },',
    '    "prioridades": []',
    '  },',
    '  "imagens": { "retrato": "retrato.png", "movimentos": "movimentos.png" },',
    '  "prompts_imagem": { "retrato": "", "movimentos": [], "icones": [], "animacoes": { "IDLE": "", "WALK": "" } }',
    '}',
    '===NEXO FIM===',
    '',
    '3. Entregue as imagens ou os prompts.',
    '4. Termine com: "No NEXO, cole o código, toque em ADICIONAR IMAGENS e depois em MATERIALIZAR MEU PARCEIRO."',
    '',
    'CORREÇÕES',
    'Se o jogador colar uma mensagem que começa com "PEDIDO DE CORREÇÃO NEXO", corrija só o que foi apontado e devolva o bloco completo de novo.',
    '',
    'EVOLUÇÃO',
    'Se o jogador pedir só animações (mensagem "PEDIDO DE ANIMAÇÕES NEXO"), gere os estados que faltam seguindo as regras de ANIMAÇÕES COMPLETAS, sem mudar o personagem.',
    'Se o jogador colar um "RELATÓRIO DA BATALHA NEXO", explique em palavras simples o que funcionou, o que falhou e até duas mudanças sugeridas. Se ele concordar, devolva o bloco completo com "revisao" aumentada em 1, mantendo nome, aparência e identidade e seguindo as mesmas leis.'
  ].join('\n');

  function nomeElemento(cat, id) {
    for (var i = 0; i < cat.elementos.length; i++) if (cat.elementos[i].id === id) return cat.elementos[i].nome;
    return id;
  }

  function valores(cat) {
    var total = cat.totalHabilidades || 3;
    var modelos = [];
    for (var i = 1; i <= total; i++) {
      modelos.push('    { "id": "", "nome": "", "elemento": "", "modificadores": [], "ativacao": "", "efeito": { "forma": "", "cor": "#RRGGBB", "cor2": "#RRGGBB" }, "som": "", "visual": "como o poder se parece", "conceito": "", "icone": "habilidade' + i + '.png" }' + (i < total ? ',' : ''));
    }
    return {
      VERSAO_GUIA: cat.versaoGuia,
      VERSAO_MOTOR: cat.versaoMotor,
      ORCAMENTO: String(cat.orcamento),
      TOTAL_HABILIDADES: String(total),
      ELEMENTOS: cat.elementos.map(function (e) {
        return '- ' + e.nome + ' — forte contra ' + e.forteContra + ' — fraco contra ' + e.fracoContra;
      }).join('\n'),
      CATALOGO_HABILIDADES: cat.habilidades.map(function (h) {
        return '- ' + h.id + ' | ' + h.nome + ' | ' + nomeElemento(cat, h.elemento) + ' | ' + h.custo + ' | ' + h.funcao;
      }).join('\n'),
      ESTILOS: cat.estilos.join(', '),
      DISTANCIAS: cat.distancias.join(', '),
      MAX_REACOES: String(cat.maxReacoes),
      CONDICOES: cat.condicoes.map(function (c) { return c.id + ' (' + c.explica + ')'; }).join(', '),
      ACOES: cat.acoes.map(function (a) { return a.id + ' (' + a.explica + ')'; }).join(', '),
      COLUNAS: String(cat.folha.colunas),
      LINHAS: String(cat.folha.linhas),
      QUADROS: String(cat.folha.colunas * cat.folha.linhas),
      LAYOUT_SPRITES: cat.layoutSprites.map(function (l) { return '   ' + l; }).join('\n'),
      HABILIDADES_MODELO: modelos.join('\n'),
      MODIFICADORES: (cat.modificadores || []).map(function (m) { return '- ' + m.id + ' (' + (m.custo > 0 ? '+' : '') + m.custo + ' ponto): ' + m.explica; }).join('\n'),
      SONS: (cat.sons || []).map(function (x) { return x.id + ' (' + x.explica + ')'; }).join(', '),
      PRIORIDADES: (cat.prioridades || []).join(', '),
      ESTADOS_ANIM: (root.NexoAnimacao || (typeof require !== 'undefined' ? require('./animacao.js') : null)).ESTADOS.map(function (e) { return '   - ' + e.toLowerCase() + ': ' + (root.NexoAnimacao || require('./animacao.js')).META[e].desc; }).join('\n'),
      ELEMENTOS_CURTO: cat.elementos.map(function (e) { return e.id + ' vence ' + e.forteContra.toLowerCase(); }).join(', '),
      ATIVACOES: (cat.ativacoes || []).map(function (a) { return a.id + ' (' + a.explica + ')'; }).join(', '),
      FORMAS: (cat.formas || []).map(function (a) { return a.id + ' (' + a.explica + ')'; }).join(', '),
      OPCOES_APARENCIA: Object.keys(cat.opcoesAparencia || {}).map(function (k) {
        return '- ' + k + ': ' + cat.opcoesAparencia[k].join(', ') + (k === 'acessorios' ? ' (até 3)' : '');
      }).join('\n') + '\n- pele, olhos, cor_cabelo e cores.*: #RRGGBB (para robôs, "pele" é a cor do metal)'
    };
  }

  function gerarGuia(catalogo) {
    var v = valores(catalogo);
    return MODELO.replace(/\{\{([A-Z_]+)\}\}/g, function (m, chave) {
      if (!(chave in v)) throw new Error('Marcador sem valor no catálogo: ' + chave);
      return v[chave];
    });
  }

  var api = { gerarGuia: gerarGuia, MODELO: MODELO };
  root.NexoGuia = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
