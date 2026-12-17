/*
 * NEXO — Parceiro de exemplo (só para testar o protótipo sem uma IA externa)
 * Gera um código válido para o CATÁLOGO DE TESTE e desenha, em pixel art,
 * retrato, folha 6x9 e três ícones como arquivos PNG.
 * Não faz parte da integração.
 */
(function (root) {
  'use strict';

  var COR = { casco: '#1d2a4a', luz: '#39e6ff', visor: '#b6fbff', detalhe: '#ff4fd8', escuro: '#0b1124', metal: '#5b6f9e' };

  var CODIGO = [
    'Aqui está seu parceiro! Copie o bloco abaixo inteiro e cole no NEXO.',
    '',
    '===NEXO INÍCIO===',
    JSON.stringify({
      nexo: 'parceiro', formato: 1, guia: 'ind-g1', revisao: 1,
      identidade: {
        nome: 'Lume',
        forma: 'robo',
        aparencia: 'Robô compacto de casco azul-marinho, visor ciano brilhante e detalhes magenta nos ombros.',
        personalidade: 'Calmo e observador. Espera o momento certo e não desperdiça energia.',
        cores: ['#39e6ff', '#ff4fd8', '#1d2a4a'],
        falas: { entrada: 'Analisando você.', vitoria: 'Cálculo confirmado.', derrota: 'Vou recalcular.' }
      },
      habilidades: [
        { id: 'barreira_cristal', nome: 'Muralha Prisma', visual: 'Painel hexagonal ciano que surge à frente', icone: 'habilidade1.png' },
        { id: 'descarga_voltaica', nome: 'Raio Neon', visual: 'Raio magenta que cai do alto', icone: 'habilidade2.png' },
        { id: 'teleporte_curto', nome: 'Passo Fantasma', visual: 'Rastro de pixels ao se deslocar', icone: 'habilidade3.png' }
      ],
      estrategia: {
        estilo: 'estrategico', distancia: 'media',
        reacoes: [
          { quando: 'projetil_chegando', fazer: 'defender' },
          { quando: 'inimigo_vulneravel', fazer: 'usar_habilidade_2' },
          { quando: 'sem_linha_de_visao', fazer: 'usar_habilidade_3' },
          { quando: 'energia_baixa', fazer: 'buscar_cobertura' }
        ]
      },
      imagens: { retrato: 'retrato.png', movimentos: 'movimentos.png' },
      prompts_imagem: { retrato: '', movimentos: [], icones: [] }
    }, null, 2),
    '===NEXO FIM==='
  ].join('\n');

  // robô em grade de 32x32 "pixels"
  function robo(ctx, ox, oy, px, pose) {
    function r(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(ox + x * px, oy + y * px, w * px, h * px); }
    var dx = pose.dx || 0, dy = pose.dy || 0, perna = pose.perna || 0, braco = pose.braco || 0;
    var corpo = pose.dano ? '#7a2a3a' : COR.casco;
    // pernas
    r(11 + dx - perna, 24 + dy, 4, 7 - dy, COR.metal);
    r(17 + dx + perna, 24 + dy, 4, 7 - dy, COR.metal);
    r(10 + dx - perna, 30, 6, 2, COR.escuro);
    r(16 + dx + perna, 30, 6, 2, COR.escuro);
    // tronco
    r(9 + dx, 14 + dy, 14, 11, corpo);
    r(12 + dx, 17 + dy, 8, 3, COR.luz);
    r(8 + dx, 13 + dy, 4, 3, COR.detalhe);
    r(20 + dx, 13 + dy, 4, 3, COR.detalhe);
    // cabeça
    r(10 + dx, 4 + dy, 12, 10, corpo);
    r(12 + dx, 7 + dy, 10, 4, COR.visor);
    r(18 + dx, 8 + dy, 3, 2, '#ffffff');
    r(15 + dx, 2 + dy, 2, 2, COR.luz);
    // braço de trás
    r(7 + dx, 16 + dy, 3, 7, COR.metal);
    // braço da frente
    if (braco === 0) r(22 + dx, 16 + dy, 3, 7, COR.metal);
    else if (braco === 1) { r(22 + dx, 16 + dy, 8, 3, COR.metal); r(29 + dx, 16 + dy, 2, 3, COR.luz); }
    else if (braco === 2) r(22 + dx, 9 + dy, 3, 8, COR.metal);
    if (pose.espada) { r(24 + dx, pose.espada === 1 ? 3 : 15, 2, pose.espada === 1 ? 14 : 2, COR.luz); if (pose.espada === 2) r(24 + dx, 15 + dy, 8, 2, COR.luz); }
    if (pose.tiro) r(31 + dx, 17 + dy, 1, 1, '#ffffff');
    if (pose.escudo) { r(25 + dx, 10 + dy, 2, 16, COR.luz); r(27 + dx, 12 + dy, 1, 12, COR.visor); }
    if (pose.brilho) { ctx.globalAlpha = 0.35; r(6 + dx, 1 + dy, 20, 31 - dy, COR.detalhe); ctx.globalAlpha = 1; }
  }

  function poseDe(linha, q) {
    var o = Math.sin(q / 6 * Math.PI * 2);
    switch (linha) {
      case 0: return { dy: Math.round((o + 1) / 2) };
      case 1: return { perna: Math.round(o * 2), dy: q % 3 === 0 ? 1 : 0 };
      case 2: return { perna: Math.round(o * 3), dx: 1, dy: q % 2 };
      case 3: return { braco: q < 2 ? 2 : 1, espada: q < 2 ? 1 : 2, dx: q >= 2 ? 1 : 0 };
      case 4: return { braco: 1, tiro: q >= 2 && q <= 4 };
      case 5: return { escudo: q >= 1, dx: q >= 1 ? -1 : 0 };
      case 6: return { dx: [0, -2, -4, -4, -2, 0][q], dy: [0, 1, 2, 2, 1, 0][q] };
      case 7: return q < 3 ? { dano: q === 1, dx: q === 1 ? -2 : 0 } : { brilho: true, braco: 2 };
      default: return q < 3 ? { braco: 2, dy: q === 1 ? -1 : 0 } : { dy: Math.min(4, (q - 2) * 2), perna: 0 };
    }
  }

  function paraArquivo(canvas, nome) {
    return new Promise(function (res) {
      canvas.toBlob(function (b) { res(new File([b], nome, { type: 'image/png' })); }, 'image/png');
    });
  }

  function gerarImagens() {
    var tela = function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    var ret = tela(512, 512);
    robo(ret.getContext('2d'), 0, 0, 16, {});
    var folha = tela(768, 1152), fx = folha.getContext('2d');
    for (var l = 0; l < 9; l++) for (var q = 0; q < 6; q++) robo(fx, q * 128 + 8, l * 128 + 4, 3.75, poseDe(l, q));
    var icones = [0, 1, 2].map(function (i) {
      var c = tela(256, 256), x = c.getContext('2d');
      x.lineWidth = 16; x.strokeStyle = [COR.luz, COR.detalhe, COR.visor][i]; x.lineJoin = 'round';
      x.beginPath();
      if (i === 0) { for (var k = 0; k <= 6; k++) { var a = k * Math.PI / 3; x[k ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * 90, 128 + Math.sin(a) * 90); } }
      else if (i === 1) { x.moveTo(70, 200); x.lineTo(150, 110); x.lineTo(110, 110); x.lineTo(190, 40); }
      else { x.moveTo(50, 180); x.lineTo(130, 180); x.moveTo(90, 140); x.lineTo(180, 140); x.moveTo(130, 100); x.lineTo(210, 100); }
      x.stroke();
      return c;
    });
    return Promise.all([
      paraArquivo(ret, 'retrato.png'),
      paraArquivo(folha, 'movimentos.png'),
      paraArquivo(icones[0], 'habilidade1.png'),
      paraArquivo(icones[1], 'habilidade2.png'),
      paraArquivo(icones[2], 'habilidade3.png')
    ]);
  }


  // Outros exemplos sem imagens: o NEXO desenha pela aparência descrita
  var EXEMPLOS = ["Prontinho! Copie o bloco abaixo inteiro e cole no NEXO.\n\n```\n===NEXO INÍCIO===\n{\n  \"nexo\": \"parceiro\",\n  \"formato\": 1,\n  \"guia\": \"ind-g2\",\n  \"revisao\": 1,\n  \"identidade\": {\n    \"nome\": \"Sora\",\n    \"forma\": \"humanoide\",\n    \"aparencia\": \"Duelista ágil de jaqueta branca curta, saia plissada rosa, cachecol dourado, rabo de cavalo rosa e lâmina curva.\",\n    \"personalidade\": \"Leve e brincalhona; dança em volta do adversário e nunca fica parada.\",\n    \"cores\": [\n      \"#ff8ac2\",\n      \"#f2f4ff\",\n      \"#ffd166\"\n    ],\n    \"falas\": {\n      \"entrada\": \"Vamos dançar?\",\n      \"vitoria\": \"Pétalas ao vento!\",\n      \"derrota\": \"Murchei...\"\n    }\n  },\n  \"aparencia_jogo\": {\n    \"altura\": \"alta\",\n    \"porte\": \"leve\",\n    \"cabeca\": \"humana\",\n    \"rosto\": \"olhos\",\n    \"pele\": \"#f1c7a5\",\n    \"olhos\": \"#ff4f9a\",\n    \"cabelo\": \"rabo\",\n    \"cor_cabelo\": \"#ff8ac2\",\n    \"torso\": \"jaqueta\",\n    \"ombros\": \"nenhum\",\n    \"capa\": \"cachecol\",\n    \"cintura\": \"saia\",\n    \"bracos\": \"luvas\",\n    \"pernas\": \"botas\",\n    \"acessorios\": [\n      \"bandana\"\n    ],\n    \"cores\": {\n      \"primaria\": \"#e9ecff\",\n      \"secundaria\": \"#ff6fb1\",\n      \"detalhe\": \"#ffd166\",\n      \"brilho\": \"#ff8ac2\"\n    },\n    \"arma\": {\n      \"lamina\": \"curva\",\n      \"canhao\": \"orbe\"\n    }\n  },\n  \"habilidades\": [\n    {\n      \"id\": \"teleporte_curto\",\n      \"nome\": \"Passo de Sakura\",\n      \"elemento\": \"agua\",\n      \"ativacao\": \"giro\",\n      \"efeito\": {\n        \"forma\": \"petalas\",\n        \"cor\": \"#ff8ac2\",\n        \"cor2\": \"#ffffff\"\n      },\n      \"conceito\": \"some num redemoinho de pétalas\"\n    },\n    {\n      \"id\": \"estaca_cristal\",\n      \"nome\": \"Chuva de Pétalas\",\n      \"elemento\": \"agua\",\n      \"ativacao\": \"apontar\",\n      \"efeito\": {\n        \"forma\": \"petalas\",\n        \"cor\": \"#ffb3d9\",\n        \"cor2\": \"#ffd166\"\n      },\n      \"conceito\": \"uma pétala afiada como agulha\"\n    },\n    {\n      \"id\": \"onda_mare\",\n      \"nome\": \"Redemoinho Floral\",\n      \"elemento\": \"raio\",\n      \"ativacao\": \"giro\",\n      \"efeito\": {\n        \"forma\": \"estrelas\",\n        \"cor\": \"#ffd166\",\n        \"cor2\": \"#ff8ac2\"\n      },\n      \"conceito\": \"giro que espalha pólen elétrico\"\n    }\n  ],\n  \"estrategia\": {\n    \"estilo\": \"evasivo\",\n    \"distancia\": \"media\",\n    \"reacoes\": [\n      {\n        \"quando\": \"projetil_chegando\",\n        \"fazer\": \"usar_habilidade_1\"\n      },\n      {\n        \"quando\": \"inimigo_vulneravel\",\n        \"fazer\": \"usar_habilidade_2\"\n      },\n      {\n        \"quando\": \"inimigo_perto\",\n        \"fazer\": \"usar_habilidade_3\"\n      }\n    ]\n  }\n}\n===NEXO FIM===\n```", "Prontinho! Copie o bloco abaixo inteiro e cole no NEXO.\n\n```\n===NEXO INÍCIO===\n{\n  \"nexo\": \"parceiro\",\n  \"formato\": 1,\n  \"guia\": \"ind-g2\",\n  \"revisao\": 1,\n  \"identidade\": {\n    \"nome\": \"Torque\",\n    \"forma\": \"robo\",\n    \"aparencia\": \"Robô blindado de aço escuro com faixas amarelas de alerta, ombreiras com espinhos, chifres de metal, olho vermelho único e mochila de fornalha.\",\n    \"personalidade\": \"Teimoso e paciente; avança como um tanque e espera o golpe para devolver.\",\n    \"cores\": [\n      \"#ff6a2a\",\n      \"#2b2b30\",\n      \"#d9a400\"\n    ],\n    \"falas\": {\n      \"entrada\": \"Pressão subindo.\",\n      \"vitoria\": \"Esmagado.\",\n      \"derrota\": \"Superaquecido...\"\n    }\n  },\n  \"aparencia_jogo\": {\n    \"altura\": \"alta\",\n    \"porte\": \"pesado\",\n    \"cabeca\": \"robotica\",\n    \"rosto\": \"monocular\",\n    \"pele\": \"#6b6b75\",\n    \"olhos\": \"#ff3b3b\",\n    \"cabelo\": \"nenhum\",\n    \"cor_cabelo\": \"#000000\",\n    \"torso\": \"armadura\",\n    \"ombros\": \"espinhos\",\n    \"capa\": \"nenhuma\",\n    \"cintura\": \"cinto\",\n    \"bracos\": \"manoplas\",\n    \"pernas\": \"grevas\",\n    \"acessorios\": [\n      \"chifres\",\n      \"mochila\"\n    ],\n    \"cores\": {\n      \"primaria\": \"#2b2b30\",\n      \"secundaria\": \"#d9a400\",\n      \"detalhe\": \"#ff3b3b\",\n      \"brilho\": \"#ff6a2a\"\n    },\n    \"arma\": {\n      \"lamina\": \"larga\",\n      \"canhao\": \"compacto\"\n    }\n  },\n  \"habilidades\": [\n    {\n      \"id\": \"barreira_cristal\",\n      \"nome\": \"Muralha de Magma\",\n      \"elemento\": \"fogo\",\n      \"ativacao\": \"agachar\",\n      \"efeito\": {\n        \"forma\": \"chamas\",\n        \"cor\": \"#ff6a2a\",\n        \"cor2\": \"#ffd166\"\n      },\n      \"conceito\": \"rocha derretida sobe do chão\"\n    },\n    {\n      \"id\": \"reflexo_espelhado\",\n      \"nome\": \"Couraça Rubra\",\n      \"elemento\": \"fogo\",\n      \"ativacao\": \"cruzar_bracos\",\n      \"efeito\": {\n        \"forma\": \"energia\",\n        \"cor\": \"#ff3b3b\",\n        \"cor2\": \"#ffd166\"\n      },\n      \"conceito\": \"a blindagem fica em brasa e devolve o golpe\"\n    },\n    {\n      \"id\": \"rajada_termica\",\n      \"nome\": \"Fornalha\",\n      \"elemento\": \"fogo\",\n      \"ativacao\": \"maos_juntas\",\n      \"efeito\": {\n        \"forma\": \"chamas\",\n        \"cor\": \"#ff6a2a\",\n        \"cor2\": \"#fff1a8\"\n      },\n      \"conceito\": \"abre a fornalha do peito\"\n    }\n  ],\n  \"estrategia\": {\n    \"estilo\": \"defensivo\",\n    \"distancia\": \"media\",\n    \"reacoes\": [\n      {\n        \"quando\": \"inimigo_perto\",\n        \"fazer\": \"usar_habilidade_3\"\n      },\n      {\n        \"quando\": \"inimigo_preparando\",\n        \"fazer\": \"usar_habilidade_2\"\n      }\n    ]\n  }\n}\n===NEXO FIM===\n```"];
  root.NexoDemo = { CODIGO: CODIGO, gerarImagens: gerarImagens, EXEMPLOS: EXEMPLOS };
})(typeof window !== 'undefined' ? window : globalThis);
