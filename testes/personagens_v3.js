'use strict';
// Dois personagens NOVOS no formato v3 (como uma IA externa os devolveria seguindo o guia ind-g3)
var KAIRO = {
  nexo: 'parceiro', formato: 1, guia: 'ind-g3', revisao: 1,
  identidade: { nome: 'Kairo', forma: 'criatura', aparencia: 'Lobo digital bípede, pelagem azul-marinho com linhas de circuito laranja, orelhas pontudas, cauda de chamas.', personalidade: 'Impulsivo e barulhento; ataca primeiro e pensa depois.', cores: ['#ff8a2a', '#16224a', '#ffe08a'] },
  aparencia_jogo: { altura: 'media', porte: 'medio', cabeca: 'fera', cabelo: 'espetado', torso: 'colete', acessorios: ['orelhas', 'cauda'],
    cores: { primaria: '#16224a', secundaria: '#2c4a8c', detalhe: '#ffe08a', brilho: '#ff8a2a' }, arma: { lamina: 'larga', canhao: 'luva' } },
  habilidades: [
    { id: 'lamina_plasma', nome: 'Mordida Solar', elemento: 'fogo', modificadores: ['potente'], ativacao: 'salto', efeito: { forma: 'chamas', cor: '#ff8a2a', cor2: '#ffe08a' }, som: 'metal' },
    { id: 'teleporte_curto', nome: 'Faro', elemento: 'raio', modificadores: ['frequente'], ativacao: 'agachar', efeito: { forma: 'pixels', cor: '#ffe08a' }, som: 'chiptune' },
    { id: 'estaca_cristal', nome: 'Presa Lançada', elemento: 'cristal', modificadores: ['rapido', 'leve'], ativacao: 'apontar', efeito: { forma: 'cristais', cor: '#9be8ff' }, som: 'cristal' }
  ],
  estrategia: { estilo: 'agressivo', distancia: 'curta',
    reacoes: [{ quando: ['inimigo_caido', 'energia_alta'], fazer: 'usar_habilidade_1' }, { quando: 'apos_esquivar', fazer: 'contra_atacar' }, { quando: 'inimigo_longe', fazer: 'usar_habilidade_2' }],
    tracos: { impulsividade: 90, paciencia: 15, mobilidade: 70, risco: 85 }, prioridades: ['pressionar', 'punir'] }
};
var NOVA = {
  nexo: 'parceiro', formato: 1, guia: 'ind-g3', revisao: 1,
  identidade: { nome: 'Nova', forma: 'robo', aparencia: 'Androide esguia de porcelana branca, visor violeta, coroa de antenas e manto de dados translúcido.', personalidade: 'Calculista e paciente; nunca desperdiça um movimento.', cores: ['#b48cff', '#f4f2ff', '#4dffe0'] },
  aparencia_jogo: { altura: 'alta', porte: 'leve', cabeca: 'robotica', rosto: 'visor', cabelo: 'nenhum', torso: 'traje', capa: 'manto', acessorios: ['coroa', 'antenas'],
    cores: { primaria: '#f4f2ff', secundaria: '#b48cff', detalhe: '#4dffe0', brilho: '#b48cff' }, arma: { lamina: 'lanca', canhao: 'longo' } },
  habilidades: [
    { id: 'descarga_voltaica', nome: 'Feixe Violeta', elemento: 'raio', modificadores: ['eficiente'], ativacao: 'maos_juntas', efeito: { forma: 'raios', cor: '#b48cff', cor2: '#ffffff' }, som: 'trovao' },
    { id: 'barreira_cristal', nome: 'Muro de Dados', elemento: 'cristal', modificadores: [], ativacao: 'agachar', efeito: { forma: 'pixels', cor: '#4dffe0' }, som: 'sino' },
    { id: 'reflexo_espelhado', nome: 'Espelho Lógico', elemento: 'agua', modificadores: ['lento'], ativacao: 'cruzar_bracos', efeito: { forma: 'energia', cor: '#f4f2ff' }, som: 'cristal' }
  ],
  estrategia: { estilo: 'estrategico', distancia: 'media',
    reacoes: [{ quando: 'inimigo_carregando_tiro', fazer: 'sair_da_linha' }, { quando: ['inimigo_vulneravel', 'energia_alta'], fazer: 'usar_habilidade_1' }, { quando: 'inimigo_caido', fazer: 'contra_atacar' }, { quando: 'energia_baixa', fazer: 'buscar_cobertura' }],
    tracos: { impulsividade: 15, paciencia: 85, mobilidade: 50, risco: 20 }, prioridades: ['sobreviver', 'punir', 'economizar'] }
};

module.exports = { KAIRO: KAIRO, NOVA: NOVA, codigo: function (p) { return '===NEXO INÍCIO===\n' + JSON.stringify(p, null, 2) + '\n===NEXO FIM==='; } };
