'use strict';
// Dois personagens criados do zero para o teste obrigatório (como uma IA externa os devolveria).
var SORA = {
  nexo: 'parceiro', formato: 1, guia: 'ind-g2', revisao: 1,
  identidade: { nome: 'Sora', forma: 'humanoide', aparencia: 'Duelista ágil de jaqueta branca curta, saia plissada rosa, cachecol dourado, rabo de cavalo rosa e lâmina curva.',
    personalidade: 'Leve e brincalhona; dança em volta do adversário e nunca fica parada.', cores: ['#ff8ac2', '#f2f4ff', '#ffd166'],
    falas: { entrada: 'Vamos dançar?', vitoria: 'Pétalas ao vento!', derrota: 'Murchei...' } },
  aparencia_jogo: { altura: 'alta', porte: 'leve', cabeca: 'humana', rosto: 'olhos', pele: '#f1c7a5', olhos: '#ff4f9a',
    cabelo: 'rabo', cor_cabelo: '#ff8ac2', torso: 'jaqueta', ombros: 'nenhum', capa: 'cachecol', cintura: 'saia',
    bracos: 'luvas', pernas: 'botas', acessorios: ['bandana'],
    cores: { primaria: '#e9ecff', secundaria: '#ff6fb1', detalhe: '#ffd166', brilho: '#ff8ac2' }, arma: { lamina: 'curva', canhao: 'orbe' } },
  habilidades: [
    { id: 'teleporte_curto', nome: 'Passo de Sakura', elemento: 'agua', ativacao: 'giro', efeito: { forma: 'petalas', cor: '#ff8ac2', cor2: '#ffffff' }, conceito: 'some num redemoinho de pétalas' },
    { id: 'estaca_cristal', nome: 'Chuva de Pétalas', elemento: 'agua', ativacao: 'apontar', efeito: { forma: 'petalas', cor: '#ffb3d9', cor2: '#ffd166' }, conceito: 'uma pétala afiada como agulha' },
    { id: 'onda_mare', nome: 'Redemoinho Floral', elemento: 'raio', ativacao: 'giro', efeito: { forma: 'estrelas', cor: '#ffd166', cor2: '#ff8ac2' }, conceito: 'giro que espalha pólen elétrico' }
  ],
  estrategia: { estilo: 'evasivo', distancia: 'media', reacoes: [{ quando: 'projetil_chegando', fazer: 'usar_habilidade_1' }, { quando: 'inimigo_vulneravel', fazer: 'usar_habilidade_2' }, { quando: 'inimigo_perto', fazer: 'usar_habilidade_3' }] }
};
var TORQUE = {
  nexo: 'parceiro', formato: 1, guia: 'ind-g2', revisao: 1,
  identidade: { nome: 'Torque', forma: 'robo', aparencia: 'Robô blindado de aço escuro com faixas amarelas de alerta, ombreiras com espinhos, chifres de metal, olho vermelho único e mochila de fornalha.',
    personalidade: 'Teimoso e paciente; avança como um tanque e espera o golpe para devolver.', cores: ['#ff6a2a', '#2b2b30', '#d9a400'],
    falas: { entrada: 'Pressão subindo.', vitoria: 'Esmagado.', derrota: 'Superaquecido...' } },
  aparencia_jogo: { altura: 'alta', porte: 'pesado', cabeca: 'robotica', rosto: 'monocular', pele: '#6b6b75', olhos: '#ff3b3b',
    cabelo: 'nenhum', cor_cabelo: '#000000', torso: 'armadura', ombros: 'espinhos', capa: 'nenhuma', cintura: 'cinto',
    bracos: 'manoplas', pernas: 'grevas', acessorios: ['chifres', 'mochila'],
    cores: { primaria: '#2b2b30', secundaria: '#d9a400', detalhe: '#ff3b3b', brilho: '#ff6a2a' }, arma: { lamina: 'larga', canhao: 'compacto' } },
  habilidades: [
    { id: 'barreira_cristal', nome: 'Muralha de Magma', elemento: 'fogo', ativacao: 'agachar', efeito: { forma: 'chamas', cor: '#ff6a2a', cor2: '#ffd166' }, conceito: 'rocha derretida sobe do chão' },
    { id: 'reflexo_espelhado', nome: 'Couraça Rubra', elemento: 'fogo', ativacao: 'cruzar_bracos', efeito: { forma: 'energia', cor: '#ff3b3b', cor2: '#ffd166' }, conceito: 'a blindagem fica em brasa e devolve o golpe' },
    { id: 'rajada_termica', nome: 'Fornalha', elemento: 'fogo', ativacao: 'maos_juntas', efeito: { forma: 'chamas', cor: '#ff6a2a', cor2: '#fff1a8' }, conceito: 'abre a fornalha do peito' }
  ],
  estrategia: { estilo: 'defensivo', distancia: 'media', reacoes: [{ quando: 'inimigo_perto', fazer: 'usar_habilidade_3' }, { quando: 'inimigo_preparando', fazer: 'usar_habilidade_2' }] }
};
function codigo(p) { return 'Prontinho! Copie o bloco abaixo inteiro e cole no NEXO.\n\n```\n===NEXO INÍCIO===\n' + JSON.stringify(p, null, 2) + '\n===NEXO FIM===\n```'; }
module.exports = { SORA: SORA, TORQUE: TORQUE, codigo: codigo };
