/*
 * NEXO INDEPENDENTE — Seis rivais de treinamento (originais desta versão)
 * São parceiros comuns: passam pelo mesmo importador e usam o mesmo formato
 * de aparência e de habilidades que qualquer jogador pode criar.
 */
(function (root) {
  'use strict';

  function hab(id, nome, elemento, ativacao, forma, cor, cor2, conceito) {
    return { id: id, nome: nome, elemento: elemento, ativacao: ativacao, efeito: { forma: forma, cor: cor, cor2: cor2 }, conceito: conceito };
  }
  function p(nome, forma, aparencia, personalidade, cores, falas, habs, estrategia, ap) {
    return {
      nexo: 'parceiro', formato: 1, revisao: 1, rival: true,
      identidade: { nome: nome, forma: forma, aparencia: aparencia, personalidade: personalidade, cores: cores, falas: falas },
      aparencia_jogo: ap, habilidades: habs, estrategia: estrategia
    };
  }

  var RIVAIS = [
    p('Faísca', 'humanoide', 'Velocista de traje escuro, cabelo espetado claro e cachecol amarelo.', 'Impaciente e veloz. Ataca antes de pensar.',
      ['#ffe14d', '#1b1f3a', '#fff6b0'], { entrada: 'Pisca e perdeu!', vitoria: 'Rápido demais.', derrota: 'Curto-circuito...' },
      [hab('teleporte_curto', 'Salto Estático', 'raio', 'investida', 'raios', '#ffe14d', '#ffffff', 'some num estalo'),
       hab('descarga_voltaica', 'Trovão Marcado', 'raio', 'braco_erguido', 'raios', '#fff36b', '#ffb000', 'aponta o céu e o raio cai'),
       hab('lamina_plasma', 'Fio Ardente', 'fogo', 'giro', 'energia', '#ffe14d', '#ff8a00', 'três cortes em espiral')],
      { estilo: 'agressivo', distancia: 'curta', reacoes: [{ quando: 'inimigo_vulneravel', fazer: 'usar_habilidade_3' }, { quando: 'sem_linha_de_visao', fazer: 'usar_habilidade_1' }] },
      { altura: 'alta', porte: 'leve', cabeca: 'humana', rosto: 'visor', pele: '#e7b48f', olhos: '#ffe14d', cabelo: 'espetado', cor_cabelo: '#fff3a0',
        torso: 'traje', ombros: 'leves', capa: 'cachecol', cintura: 'faixa', bracos: 'luvas', pernas: 'botas', acessorios: ['crista'],
        cores: { primaria: '#1b1f3a', secundaria: '#33396a', detalhe: '#ffe14d', brilho: '#fff36b' }, arma: { lamina: 'curva', canhao: 'luva' } }),
    p('Bastião', 'robo', 'Sentinela gigante de cristal azul-gelo, ombreiras enormes e olho único.', 'Paciente. Espera o erro do outro.',
      ['#9be8ff', '#22324f', '#e6fbff'], { entrada: 'Pode tentar.', vitoria: 'A muralha resiste.', derrota: 'Rachaduras...' },
      [hab('barreira_cristal', 'Muralha Glacial', 'cristal', 'agachar', 'cristais', '#bff3ff', '#ffffff', 'paredes de gelo brotam do chão'),
       hab('reflexo_espelhado', 'Espelho Polar', 'cristal', 'cruzar_bracos', 'cristais', '#e6fbff', '#9be8ff', 'escudo espelhado de gelo'),
       hab('estaca_cristal', 'Lasca Fria', 'cristal', 'apontar', 'cristais', '#9be8ff', '#ffffff', 'dispara uma lança de gelo')],
      { estilo: 'defensivo', distancia: 'media', reacoes: [{ quando: 'projetil_chegando', fazer: 'defender' }, { quando: 'inimigo_vulneravel', fazer: 'usar_habilidade_3' }] },
      { altura: 'alta', porte: 'pesado', cabeca: 'robotica', rosto: 'monocular', pele: '#7f93b8', olhos: '#9be8ff', cabelo: 'nenhum', cor_cabelo: '#000000',
        torso: 'armadura', ombros: 'pesados', capa: 'nenhuma', cintura: 'cinto', bracos: 'manoplas', pernas: 'grevas', acessorios: ['antenas'],
        cores: { primaria: '#22324f', secundaria: '#3d5a86', detalhe: '#9be8ff', brilho: '#e6fbff' }, arma: { lamina: 'larga', canhao: 'compacto' } }),
    p('Labareda', 'criatura', 'Guerreiro de chifres e cauda, moicano em chamas e garras.', 'Explosivo. Gosta de briga de perto.',
      ['#ff5a2f', '#2a1210', '#ffb36b'], { entrada: 'Vem esquentar!', vitoria: 'Virou cinza.', derrota: 'Apagou...' },
      [hab('lamina_plasma', 'Corte Vulcânico', 'fogo', 'investida', 'chamas', '#ff5a2f', '#ffcf4d', 'garras em brasa'),
       hab('rajada_termica', 'Sopro de Forja', 'fogo', 'maos_juntas', 'chamas', '#ff7a2f', '#ffe14d', 'jato de fogo das mãos'),
       hab('teleporte_curto', 'Fagulha', 'fogo', 'salto', 'chamas', '#ff5a2f', '#ffb36b', 'vira faísca e reaparece')],
      { estilo: 'agressivo', distancia: 'curta', reacoes: [{ quando: 'inimigo_perto', fazer: 'usar_habilidade_2' }, { quando: 'inimigo_longe', fazer: 'usar_habilidade_3' }] },
      { altura: 'media', porte: 'pesado', cabeca: 'capacete', rosto: 'mascara', pele: '#8d5a3b', olhos: '#ffcf4d', cabelo: 'moicano', cor_cabelo: '#ff5a2f',
        torso: 'colete', ombros: 'espinhos', capa: 'curta', cintura: 'cinto', bracos: 'garras', pernas: 'grevas', acessorios: ['chifres', 'cauda'],
        cores: { primaria: '#2a1210', secundaria: '#5a2418', detalhe: '#ff7a2f', brilho: '#ffcf4d' }, arma: { lamina: 'larga', canhao: 'orbe' } }),
    p('Maré', 'humanoide', 'Duelista de cabelo longo azul-claro, manto e capa líquida, duas lâminas.', 'Fluida. Nunca fica parada.',
      ['#3d8bff', '#0d1a33', '#9fd0ff'], { entrada: 'Fluindo.', vitoria: 'A maré virou.', derrota: 'Vazante...' },
      [hab('onda_mare', 'Repuxo', 'agua', 'giro', 'agua', '#3d8bff', '#bfe6ff', 'redemoinho ao redor'),
       hab('reflexo_espelhado', 'Espelho d’Água', 'agua', 'maos_juntas', 'bolhas', '#9fd0ff', '#ffffff', 'cúpula de bolhas'),
       hab('descarga_voltaica', 'Tempestade', 'raio', 'braco_erguido', 'raios', '#9fd0ff', '#ffffff', 'raio de nuvem de chuva')],
      { estilo: 'evasivo', distancia: 'media', reacoes: [{ quando: 'inimigo_perto', fazer: 'usar_habilidade_1' }, { quando: 'inimigo_preparando', fazer: 'usar_habilidade_2' }] },
      { altura: 'media', porte: 'leve', cabeca: 'humana', rosto: 'olhos', pele: '#c98e66', olhos: '#9fd0ff', cabelo: 'longo', cor_cabelo: '#9fd0ff',
        torso: 'manto', ombros: 'nenhum', capa: 'longa', cintura: 'saia', bracos: 'luvas', pernas: 'botas', acessorios: ['bandana'],
        cores: { primaria: '#0d1a33', secundaria: '#1f3f7a', detalhe: '#3d8bff', brilho: '#9fd0ff' }, arma: { lamina: 'dupla', canhao: 'orbe' } }),
    p('Vetor', 'criatura', 'Batedor raposa de jaqueta verde, óculos e mochila de sensores.', 'Calculista. Nunca luta de frente.',
      ['#4dffa6', '#10261c', '#c8ffe4'], { entrada: 'Ângulo encontrado.', vitoria: 'Geometria pura.', derrota: 'Erro de cálculo.' },
      [hab('teleporte_curto', 'Desvio', 'raio', 'investida', 'pixels', '#4dffa6', '#ffffff', 'se desmonta em pixels'),
       hab('estaca_cristal', 'Agulha', 'cristal', 'apontar', 'runas', '#4dffa6', '#c8ffe4', 'flecha de dados'),
       hab('descarga_voltaica', 'Pulso', 'raio', 'apontar', 'pixels', '#c8ffe4', '#4dffa6', 'ataque orbital marcado')],
      { estilo: 'estrategico', distancia: 'media', reacoes: [{ quando: 'sem_linha_de_visao', fazer: 'flanquear' }, { quando: 'inimigo_vulneravel', fazer: 'usar_habilidade_3' }, { quando: 'energia_baixa', fazer: 'buscar_cobertura' }] },
      { altura: 'baixa', porte: 'leve', cabeca: 'animal', rosto: 'olhos', pele: '#d9883e', olhos: '#4dffa6', cabelo: 'curto', cor_cabelo: '#f2e2b8',
        torso: 'jaqueta', ombros: 'leves', capa: 'nenhuma', cintura: 'cinto', bracos: 'luvas', pernas: 'digitigradas', acessorios: ['orelhas', 'oculos', 'mochila'],
        cores: { primaria: '#10261c', secundaria: '#1f4a35', detalhe: '#4dffa6', brilho: '#c8ffe4' }, arma: { lamina: 'reta', canhao: 'longo' } }),
    p('Quartzo', 'robo', 'Atiradora de cristal rosa com auréola, capa longa e canhão comprido.', 'Fria. Atira de longe e se esconde.',
      ['#ff4fd8', '#2a1030', '#ffc2f2'], { entrada: 'Na mira.', vitoria: 'Um disparo basta.', derrota: 'Lente quebrada.' },
      [hab('barreira_cristal', 'Bastião Rosa', 'cristal', 'agachar', 'cristais', '#ff4fd8', '#ffc2f2', 'muro de quartzo'),
       hab('estaca_cristal', 'Projétil Prisma', 'cristal', 'apontar', 'estrelas', '#ffc2f2', '#ff4fd8', 'tiro de prisma'),
       hab('onda_mare', 'Recuo', 'agua', 'agachar', 'bolhas', '#ff9bea', '#ffffff', 'pulso que afasta')],
      { estilo: 'cauteloso', distancia: 'longa', reacoes: [{ quando: 'inimigo_perto', fazer: 'usar_habilidade_3' }, { quando: 'inimigo_longe', fazer: 'disparo_carregado' }, { quando: 'vida_baixa', fazer: 'buscar_cobertura' }] },
      { altura: 'alta', porte: 'medio', cabeca: 'robotica', rosto: 'monocular', pele: '#b9a3c9', olhos: '#ff4fd8', cabelo: 'nenhum', cor_cabelo: '#000000',
        torso: 'traje', ombros: 'leves', capa: 'longa', cintura: 'faixa', bracos: 'manoplas', pernas: 'grevas', acessorios: ['aureola'],
        cores: { primaria: '#2a1030', secundaria: '#5a2a66', detalhe: '#ff4fd8', brilho: '#ffc2f2' }, arma: { lamina: 'lanca', canhao: 'longo' } })
  ];

  var api = { RIVAIS: RIVAIS };
  root.NexoRivais = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
