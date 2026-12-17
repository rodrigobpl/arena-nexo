/*
 * NEXO INDEPENDENTE — Aplicação (telas, fluxo de criação, Meu parceiro, modos e batalha)
 */
(function () {
  'use strict';

  var R = window.NexoRegras, CAT = R.CATALOGO, M = window.NexoMotor;
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var arm = null;
  // rivais passam pelo mesmo importador dos jogadores (aparência e habilidades normalizadas)
  NexoRivais.RIVAIS = NexoRivais.RIVAIS.map(function (r) { var v = NexoImportador.validarParceiro(JSON.parse(JSON.stringify(r)), R.CATALOGO); v.parceiro.rival = true; return v.parceiro; });
  var G = { meus: [], meu: null, registrados: [], historico: [] };
  var previas = [];

  // ================= utilidades =================
  function ir(id) {
    $$('.tela').forEach(function (t) { t.hidden = t.id !== id; });
    pararPrevias();
    window.scrollTo(0, 0);
    if (id === 't-inicio') montarInicio();
  }
  function pararPrevias() { previas.forEach(function (p) { p.parar(); }); previas = []; }
  var toastT = null;
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('on'); }, 2400); }
  function copiar(texto, aviso) {
    function ok() { toast(aviso || 'Copiado'); }
    function manual() { $('#copia-manual-texto').value = texto; $('#copia-manual').hidden = false; var ta = $('#copia-manual-texto'); ta.focus(); ta.select(); }
    function viaExec() {
      var ta = document.createElement('textarea'); ta.value = texto; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, texto.length);
      var deu = false; try { deu = document.execCommand('copy'); } catch (e) { deu = false; }
      document.body.removeChild(ta); deu ? ok() : manual();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(ok, viaExec); else viaExec();
  }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function carregarImg(src) { return new Promise(function (res) { if (!src) return res(null); var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src; }); }

  // ================= visual dos lutadores =================
  var cacheVisual = {};
  function visualDe(reg) {
    var p = reg.parceiro || reg, chave = reg.id || ('rival-' + p.identidade.nome);
    if (cacheVisual[chave] && cacheVisual[chave].rev === p.revisao && cacheVisual[chave].at === reg.atualizadoEm) { cacheVisual[chave].v.cosmetico = reg.progresso && reg.progresso.cosmetico || null; return Promise.resolve(cacheVisual[chave].v); }
    var im = (reg.parceiro && reg.imagens) || {}; // só registros têm imagens (data URL); parceiro.imagens são nomes de arquivo
    return Promise.all([carregarImg(im.retrato), carregarImg(im.folha)].concat((im.icones || []).map(carregarImg))).then(function (r) {
      var retrato = r[0], folha = r[1], icones = r.slice(2);
      var ident = JSON.parse(JSON.stringify(p.identidade));
      if ((!ident.cores || !ident.cores.length) && retrato) { var c = document.createElement('canvas'); c.width = c.height = 128; c.getContext('2d').drawImage(retrato, 0, 0, 128, 128); ident.cores = [NexoImagens.corDominante(c)]; }
      var ap = p.aparencia || NexoAparencia.sanitizarAparencia(p.aparencia_jogo, ident);
      var v = {
        ap: ap, habs: p.habilidades,
        cores: [ap.cores.brilho, ap.cores.primaria, ap.cores.detalhe],
        pacote: null,
        retrato: im.retrato || null,
        icones: icones,
        cosmetico: reg.progresso && reg.progresso.cosmetico ? reg.progresso.cosmetico : null
      };
      // animações: pacote salvo (GIF/PNG/manifesto) > folha 6x9 antiga convertida > avatar provisório
      var pAnim = reg.animacoes ? NexoAnimacao.deArmazenado(reg.animacoes)
        : (folha ? Promise.resolve(NexoAnimacao.montarPacote(NexoAnimacao.brutosDaFolha6x9(fatiar(folha)), { origem: 'folha 6x9' })) : Promise.resolve(null));
      return pAnim.then(function (pac) {
        v.pacote = pac;
        cacheVisual[chave] = { v: v, rev: p.revisao, at: reg.atualizadoEm };
        return v;
      });
    });
  }
  function fatiar(img) {
    var q = [], cw = img.width / 6, ch = img.height / 9;
    for (var l = 0; l < 9; l++) for (var k = 0; k < 6; k++) {
      var c = document.createElement('canvas'); c.width = cw; c.height = ch;
      c.getContext('2d').drawImage(img, k * cw, l * ch, cw, ch, 0, 0, cw, ch); q.push(c);
    }
    return q;
  }
  function juntarFolha(quadros) {
    var t = quadros[0].width, c = document.createElement('canvas'); c.width = t * 6; c.height = t * 9;
    var x = c.getContext('2d'); quadros.forEach(function (q, i) { x.drawImage(q, (i % 6) * t, Math.floor(i / 6) * t); });
    return c.toDataURL('image/png');
  }
  // retrato (se houver) ou prévia animada do guerreiro
  function imagemOuPrevia(container, reg, forcarPrevia) {
    container.innerHTML = '';
    return visualDe(reg).then(function (v) {
      if (v.retrato && !forcarPrevia) { var i = el('img'); i.src = v.retrato; i.alt = ''; container.appendChild(i); return; }
      var c = el('canvas'); container.appendChild(c);
      requestAnimationFrame(function () { previas.push(NexoRender.criarPrevia(c, v)); });
    });
  }
  function iconeHab(v, i) {
    if (v.icones && v.icones[i]) return v.icones[i].src;
    var h = v.habs && v.habs[i], cor = (h && h.efeito && h.efeito.cor) || (h && h.elemento && R.elemento(h.elemento).cor) || v.cores[0];
    return NexoAvatar.icone(h && h.efeito ? h.efeito.forma : 'energia', cor, (h && h.efeito && h.efeito.cor2) || '#ffffff', h ? R.habilidade(h.id).tipo : 'projetil').toDataURL();
  }

  // ================= início =================
  function montarInicio() {
    var tem = !!G.meu;
    $('#inicio-novo').hidden = tem; $('#inicio-tem').hidden = !tem;
    var heroi = $('#inicio-heroi'); heroi.innerHTML = '';
    var mostrar = [];
    if (G.meu) mostrar.push(G.meu);
    mostrar.push(NexoRivais.RIVAIS[(new Date().getMinutes()) % 6]);
    if (!G.meu) mostrar.push(NexoRivais.RIVAIS[(new Date().getMinutes() + 2) % 6]);
    mostrar.forEach(function (r) {
      var c = el('canvas'); heroi.appendChild(c);
      visualDe(r).then(function (v) { previas.push(NexoRender.criarPrevia(c, v)); });
    });
    if (tem) {
      var pg = progressoDe(G.meu);
      $('#hub-nome').textContent = G.meu.parceiro.identidade.nome.toUpperCase() + (pg.cosmetico.titulo ? ' · ' + pg.cosmetico.titulo : '');
      $('#hub-nivel').textContent = 'NÍVEL ' + NexoProgresso.nivelDe(pg.xp) + ' · ELO ' + pg.elo;
      $('#hub-treino').textContent = 'Nível ' + (pg.treino || 1) + ' de 3 liberado · rivais mais espertos a cada nível';
      $('#hub-evo').textContent = pg.lutas + ' lutas · ' + pg.conquistas.length + '/' + NexoProgresso.CONQUISTAS.length + ' conquistas · revisão ' + (G.meu.parceiro.revisao || 1);
      iniciarMapaHub();
    }
    if (window.NexoSom) NexoSom.ambiente('hub');
  }

  // Mapa vivo do núcleo: dados fluindo entre os quatro destinos (só visual)
  var hubRaf = 0;
  function iniciarMapaHub() {
    cancelAnimationFrame(hubRaf);
    var cv = $('#hub-mapa'), hub = $('#hub');
    function quadro(t) {
      if ($('#t-inicio').hidden) return;
      var r = hub.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      var W = Math.round(r.width + 12), H = Math.round(r.height + 12);
      if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr; }
      var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      var cx = W / 2, cy = H / 2, cores = ['#39e6ff', '#4dffa6', '#ff4fd8', '#ffc94d'];
      var pts = [[W * 0.25, H * 0.25], [W * 0.75, H * 0.25], [W * 0.25, H * 0.75], [W * 0.75, H * 0.75]];
      g.lineWidth = 1.5;
      pts.forEach(function (p, i) {
        g.strokeStyle = 'rgba(57,230,255,0.10)'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(p[0], cy); g.lineTo(p[0], p[1]); g.stroke();
        for (var k = 0; k < 3; k++) {
          var f = ((t / 1600) + k / 3 + i * 0.13) % 1, x, y;
          if (f < 0.5) { x = cx + (p[0] - cx) * f * 2; y = cy; } else { x = p[0]; y = cy + (p[1] - cy) * (f - 0.5) * 2; }
          g.fillStyle = cores[i]; g.shadowColor = cores[i]; g.shadowBlur = 8; g.fillRect(x - 2, y - 2, 4, 4); g.shadowBlur = 0;
        }
      });
      var pulso = 6 + Math.sin(t / 300) * 2;
      g.strokeStyle = 'rgba(57,230,255,0.6)'; g.beginPath(); g.arc(cx, cy, pulso, 0, 7); g.stroke();
      hubRaf = requestAnimationFrame(quadro);
    }
    hubRaf = requestAnimationFrame(quadro);
  }

  // ================= progressão =================
  function progressoDe(reg) {
    var pg = reg.progresso || NexoProgresso.novo();
    if (!pg.cosmetico) pg.cosmetico = { aura: null, rastro: false, titulo: null };
    if (!pg.porRevisao) pg.porRevisao = {};
    reg.progresso = pg; return pg;
  }

  // ================= centro de treinamento =================
  var T = { nivel: 1, sel: null };
  var NIVEIS_TREINO = [['Nível 1', 'reação lenta, pouca punição'], ['Nível 2', 'reação média'], ['Nível 3', 'IA completa']];
  function abrirTreino() {
    if (!G.meu) { abrirEscolha('treino'); return; }
    ir('t-treino');
    var pg = progressoDe(G.meu), max = pg.treino || 1;
    T.nivel = Math.min(T.nivel, max); T.sel = null;
    var nv = $('#treino-niveis'); nv.innerHTML = '';
    NIVEIS_TREINO.forEach(function (n, i) {
      var b = el('button', 'nivel' + (T.nivel === i + 1 ? ' on' : '')); b.innerHTML = '';
      b.appendChild(document.createTextNode(n[0] + (i + 1 > max ? ' 🔒' : ''))); b.appendChild(el('small', '', n[1]));
      b.disabled = i + 1 > max; b.onclick = function () { T.nivel = i + 1; abrirTreino(); };
      nv.appendChild(b);
    });
    var lista = $('#treino-lista'); lista.innerHTML = '';
    var vencidos = pg.vencidosTreino || {};
    NexoRivais.RIVAIS.forEach(function (rv) {
      var reg = { id: 'rival-' + rv.identidade.nome, parceiro: rv, rival: true };
      var b = el('button', 'adv'), cv = el('canvas'); b.appendChild(cv);
      var ok = vencidos[T.nivel + ':' + rv.identidade.nome];
      b.appendChild(el('b', '', rv.identidade.nome + (ok ? ' ✓' : '')));
      b.appendChild(el('small', '', NOME_ESTILO[rv.estrategia.estilo] + ' · ' + rv.identidade.personalidade.split('.')[0]));
      b.onclick = function () { T.sel = reg; $$('#treino-lista .adv').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); $('#b-treino-comecar').disabled = false; };
      lista.appendChild(b);
      visualDe(reg).then(function (v) { previas.push(NexoRender.criarPrevia(cv, v)); });
    });
    $('#b-treino-comecar').disabled = true;
  }

  // ================= histórico e evolução =================
  function abrirEvolucao() {
    if (!G.meu) { ir('t-inicio'); return; }
    ir('t-evolucao');
    var reg = G.meu, pg = progressoDe(reg), P = NexoProgresso, nv = P.nivelDe(pg.xp);
    $('#evo-nome').textContent = reg.parceiro.identidade.nome + ' · nível ' + nv;
    $('#evo-elo').textContent = 'ELO ' + pg.elo;
    var a = P.xpParaNivel(nv), b = P.xpParaNivel(nv + 1);
    $('#evo-xpbarra').style.width = Math.round(100 * (pg.xp - a) / (b - a)) + '%';
    $('#evo-xp').textContent = pg.xp + ' XP · faltam ' + (b - pg.xp) + ' para o nível ' + (nv + 1) + ' · ' + pg.vitorias + ' vitórias em ' + pg.lutas + ' lutas';
    // versões
    var vs = $('#evo-versoes'); vs.innerHTML = '';
    var revs = Object.keys(pg.porRevisao).sort(function (x, y) { return x - y; });
    var hist = (reg.versoes || []).map(function (v) { return v.revisao || (v.parceiro && v.parceiro.revisao); });
    if (!revs.length) vs.appendChild(el('p', '', 'Lute para medir esta revisão.'));
    revs.forEach(function (r) {
      var d = pg.porRevisao[r], pc = Math.round(100 * d.vitorias / d.lutas);
      var linha = el('div', 'versao'); linha.appendChild(el('span', '', 'Revisão ' + r + (String(reg.parceiro.revisao || 1) === r ? ' (atual)' : '')));
      var br = el('div', 'barra'), i = el('i'); i.style.width = pc + '%'; br.appendChild(i); linha.appendChild(br);
      linha.appendChild(el('span', '', pc + '% · ' + d.lutas + ' lutas'));
      vs.appendChild(linha);
    });
    if (hist.length) vs.appendChild(el('p', '', 'Revisões anteriores guardadas: ' + hist.join(', ') + '.')).style.fontSize = '12px';
    // conquistas
    var cq = $('#evo-conq'); cq.innerHTML = '';
    P.CONQUISTAS.forEach(function (c) { var sp = el('span', pg.conquistas.indexOf(c.id) >= 0 ? 'on' : '', (pg.conquistas.indexOf(c.id) >= 0 ? '★ ' : '☆ ') + c.nome); sp.title = c.explica; cq.appendChild(sp); });
    // cosméticos
    var cs = $('#evo-cosm'); cs.innerHTML = '';
    var disp = P.disponiveis(pg).map(function (c) { return c.id; });
    P.COSMETICOS.forEach(function (c) {
      var ativo = (c.tipo === 'aura' && pg.cosmetico.aura === c.cor) || (c.tipo === 'rastro' && pg.cosmetico.rastro) || (c.tipo === 'titulo' && pg.cosmetico.titulo === c.nome.replace(/^Título “|”$/g, ''));
      var bt = el('button', ativo ? 'on' : '', c.nome + (disp.indexOf(c.id) < 0 ? ' 🔒' + (c.nivel ? ' nível ' + c.nivel : '') : ''));
      bt.disabled = disp.indexOf(c.id) < 0;
      bt.onclick = function () {
        if (c.tipo === 'aura') pg.cosmetico.aura = ativo ? null : c.cor;
        else if (c.tipo === 'rastro') pg.cosmetico.rastro = !ativo;
        else pg.cosmetico.titulo = ativo ? null : c.nome.replace(/^Título “|”$/g, '');
        arm.salvar(reg).then(function (r) { if (r) ativar(r); return recarregarDados(); }).then(abrirEvolucao);
      };
      cs.appendChild(bt);
    });
    // ranking local: meus parceiros, registrados com Elo e os rivais de treino (nível 3)
    var rk = [], ol = $('#evo-rank'); ol.innerHTML = '';
    G.meus.concat(G.registrados).forEach(function (m) { if (m.progresso && m.progresso.lutas) rk.push({ nome: m.parceiro.identidade.nome, elo: m.progresso.elo, eu: m.id === reg.id }); });
    if (!rk.some(function (x) { return x.eu; })) rk.push({ nome: reg.parceiro.identidade.nome, elo: pg.elo, eu: true });
    NexoRivais.RIVAIS.forEach(function (rv) { rk.push({ nome: rv.identidade.nome + ' (rival nv.3)', elo: P.eloRival(3) }); });
    rk.sort(function (x, y) { return y.elo - x.elo; }).slice(0, 10).forEach(function (x) { ol.appendChild(el('li', x.eu ? 'eu' : '', x.nome + ' — ' + x.elo)); });
    // lutas gravadas
    var h = $('#evo-hist'); h.innerHTML = '';
    var minhas = G.historico.filter(function (x) { return x.meuId === reg.id; }).slice(0, 15);
    if (!minhas.length) h.appendChild(el('li', '', 'Nenhuma luta ainda.'));
    minhas.forEach(function (x) {
      var li = el('li'), res = x.vencedor === x.meuLado ? ['VITÓRIA', 'v'] : (x.vencedor === -1 ? ['EMPATE', 'e'] : ['DERROTA', 'd']);
      li.appendChild(el('b', res[1], res[0]));
      li.appendChild(el('span', '', 'vs ' + x.nomes[1 - x.meuLado] + ' · rev ' + ((x.parceiros[x.meuLado] || {}).revisao || 1) + (x.nivelTreino ? ' · treino ' + x.nivelTreino : '') + ' · ' + Math.round(x.duracao) + 's'));
      var rv = el('button', 'mini', 'Rever'); rv.onclick = function () { rever(x); }; li.appendChild(rv);
      h.appendChild(li);
    });
  }

  function recarregarDados() {
    return Promise.all([arm.meus(), arm.registrados(), arm.historico()]).then(function (r) {
      G.meus = r[0]; G.registrados = r[1]; G.historico = r[2];
      var idAtivo = null; try { idAtivo = localStorage.getItem('nexo_ativo'); } catch (e) { /* */ }
      G.meu = G.meus.filter(function (m) { return m.id === idAtivo; })[0] || G.meus[0] || null;
    });
  }
  function ativar(reg) { G.meu = reg; try { localStorage.setItem('nexo_ativo', reg.id); } catch (e) { /* */ } }

  // ================= criação / atualização (reaproveita o importador) =================
  var C = null;
  function novoImport(modo) {
    C = { modo: modo, texto: '', resultado: null, arquivos: { retrato: null, movimentos: null, icones: [null, null, null] },
      prontas: { retrato: null, folha: null, icones: [null, null, null] }, problemasImg: [], problemasAnim: [], pacote: null, seq: 0 };
    $('#codigo').value = '';
    var atual = modo === 'atualizar';
    $('#p3-rotulo').textContent = atual ? 'ATUALIZAR' : 'PASSO 3';
    $('#p3-titulo').textContent = atual ? 'Atualize ' + G.meu.parceiro.identidade.nome : 'Importe seu parceiro';
    $('#p3-dica').textContent = atual ? 'Cole o código novo que sua IA devolveu' : 'Cole aqui o código do seu personagem';
    $('#passos-p3').hidden = atual;
    $('#b-materializar').textContent = atual ? 'Salvar nova versão' : 'Materializar meu parceiro';
    $('#b-exemplo').hidden = atual;
    renderImport();
  }
  function validarTexto() {
    C.texto = $('#codigo').value;
    C.resultado = C.texto.trim() ? NexoImportador.importarTexto(C.texto, CAT) : null;
    if (C.resultado && C.resultado.parceiro && C.modo === 'atualizar' && G.meu) {
      var a = G.meu.parceiro.identidade.nome, b = C.resultado.parceiro.identidade.nome;
      if (a && b && a !== b) C.resultado.problemas.push({ codigo: 'outro_nome', nivel: 'info', mensagem: 'O nome mudou de ' + a + ' para ' + b + '. A nova versão substitui a atual.', correcao: null });
    }
    renderImport();
  }
  function temRetrato() { return C.prontas.retrato || (C.modo === 'atualizar' && G.meu && G.meu.imagens && G.meu.imagens.retrato); }
  function problemasImport() {
    var P = [];
    if (!C.resultado) P.push({ codigo: 'sem_codigo', nivel: 'bloqueia', mensagem: 'Cole aqui o código que sua IA devolveu.', correcao: null });
    else P = P.concat(C.resultado.problemas);
    if (!temRetrato() && C.resultado && C.resultado.ok) P.push({ codigo: 'sem_retrato', nivel: 'info', mensagem: 'Sem retrato: o NEXO desenha seu parceiro a partir da aparência descrita no código. Você pode adicionar imagens depois.', correcao: 'Gere retrato.png conforme o guia, ou me dê o prompt para gerar em outra ferramenta.' });
    return P.concat(C.problemasImg);
  }
  function lerMedidas(lista) {
    var mapa = new Map();
    return Promise.all(lista.map(function (f) { return NexoImagens.carregarImagem(f).then(function (c) { mapa.set(f, { w: c.width, h: c.height }); }, function () { }); })).then(function () { return mapa; });
  }
  function receberArquivos(lista, vaga) {
    lista = Array.prototype.slice.call(lista || []);
    if (!lista.length) return;
    var pacote = lista.filter(function (f) { return /\.(nexo|zip)$/i.test(f.name); })[0];
    if (pacote) {
      NexoPacote.lerPacote(pacote).then(function (r) {
        if (r.codigo) { $('#codigo').value = r.codigo; validarTexto(); }
        receberArquivos(r.arquivos); toast('Pacote aberto');
      }, function (e) { toast(e.message === 'sem_suporte' ? 'Este navegador não abre pacotes. Envie as imagens soltas.' : 'Não consegui abrir esse pacote.'); });
      lista = lista.filter(function (f) { return f !== pacote; });
      if (!lista.length) return;
    }
    // GIFs, PNGs com nome de estado (walk_01.png…) e manifestos vão para o sistema universal de animações
    var temManifesto = lista.some(function (f) { return /\.json$/i.test(f.name); });
    var anim = lista.filter(function (f) { return ehArquivoDeAnimacao(f) || (temManifesto && /\.(png|webp)$/i.test(f.name) && !/retrato|habilidade|icone/i.test(f.name)); });
    if (anim.length) {
      lista = lista.filter(function (f) { return anim.indexOf(f) < 0; });
      importarAnimacoes(anim).then(function (pac) { C.pacote = pac; C.problemasAnim = []; renderImport(); toast('Animações: ' + Object.keys(pac.clipes).length + ' estados importados'); },
        function (e) { C.problemasAnim = [{ codigo: 'anim', nivel: 'ajusta', mensagem: 'Não consegui ler as animações: ' + e.message, correcao: 'Envie um GIF por estado (idle.gif, walk.gif…) com fundo transparente.' }]; renderImport(); });
      if (!lista.length) return;
    }
    if (vaga) {
      if (vaga === 'retrato' || vaga === 'movimentos') C.arquivos[vaga] = lista[0];
      else C.arquivos.icones[+vaga.slice(-1) - 1] = lista[0];
      return prepararImagens();
    }
    lerMedidas(lista).then(function (medidas) {
      var id = NexoImagens.identificarArquivos(lista, C.resultado && C.resultado.parceiro, medidas);
      if (id.retrato) C.arquivos.retrato = id.retrato;
      if (id.movimentos) C.arquivos.movimentos = id.movimentos;
      id.icones.forEach(function (f, i) { if (f) C.arquivos.icones[i] = f; });
      if (id.ignorados.length) toast(id.ignorados.length + ' imagem(ns) a mais foram ignoradas');
      prepararImagens();
    });
  }
  function ehArquivoDeAnimacao(f) {
    if (/\.(gif|json)$/i.test(f.name)) return true;
    return /\.(png|webp)$/i.test(f.name) && !!NexoAnimacao.estadoDoNome(f.name) && !/retrato|movimentos|habilidade|icone/i.test(f.name);
  }
  function importarAnimacoes(arquivos) {
    return NexoAnimacao.importarArquivos(arquivos).then(function (r) {
      if (!Object.keys(r.brutos).length) throw new Error('nenhum arquivo com nome de estado (ex.: idle.gif, walk.gif)');
      var pac = NexoAnimacao.montarPacote(r.brutos, { origem: 'importado', olha: r.olha });
      pac.ignorados = r.ignorados;
      return pac;
    });
  }
  function textoCobertura(pac) {
    if (!pac) return 'Modo provisório: o NEXO anima o parceiro a partir da aparência descrita. Para movimentos fiéis, envie as animações.';
    var c = NexoAnimacao.cobertura(pac);
    return 'Animações próprias: ' + c.proprios.length + ' de ' + NexoAnimacao.ESTADOS.length + ' estados' + (c.aproximados.length ? ' (' + c.aproximados.length + ' por aproximação)' : '') + ' · origem: ' + pac.origem + '.' + ((pac.avisos || []).length ? ' ' + pac.avisos.join(' ') : '');
  }
  function nomeErro(e) { return e && e.message === 'grande_demais' ? 'é grande demais (máximo 4 MB)' : 'não é uma imagem PNG válida'; }
  function prepararImagens() {
    var seq = ++C.seq, a = C.arquivos, P = [], pr = { retrato: null, folha: null, icones: [null, null, null] };
    var t1 = a.retrato ? NexoImagens.carregarImagem(a.retrato).then(function (c) {
      var r = NexoImagens.prepararRetrato(c); pr.retrato = r.canvas;
      if (r.fundoRemovido) P.push({ codigo: 'fundo', nivel: 'info', mensagem: 'Removi o fundo do retrato automaticamente.', correcao: null });
    }, function (e) { a.retrato = null; P.push({ codigo: 'retrato_invalido', nivel: 'bloqueia', mensagem: 'O retrato ' + nomeErro(e) + '.', correcao: 'Refaça retrato.png em PNG com fundo transparente, até 4 MB.' }); }) : Promise.resolve();
    var t2 = a.movimentos ? NexoImagens.carregarImagem(a.movimentos).then(function (c) {
      var f = NexoImagens.prepararFolha(c, CAT);
      if (!f.ok) { P.push({ codigo: 'folha_medida', nivel: 'ajusta', mensagem: 'A folha de movimentos não encaixou. Seu parceiro luta como guerreiro desenhado até você enviar outra.', correcao: 'A folha precisa ter 6 colunas x 9 linhas de quadros iguais, fundo transparente. A enviada mede ' + f.medida + '.' }); return; }
      pr.folha = f;
      if (f.vazios) P.push({ codigo: 'vazios', nivel: 'info', mensagem: f.vazios + ' quadro(s) vazio(s) da folha foram preenchidos.', correcao: null });
    }, function (e) { a.movimentos = null; P.push({ codigo: 'folha_invalida', nivel: 'ajusta', mensagem: 'A folha de movimentos ' + nomeErro(e) + '.', correcao: 'Refaça movimentos.png em PNG, até 4 MB.' }); }) : Promise.resolve();
    var t3 = Promise.all(a.icones.map(function (f, i) {
      if (!f) return null;
      return NexoImagens.carregarImagem(f).then(function (c) { pr.icones[i] = NexoImagens.prepararIcone(c).canvas; }, function (e) {
        a.icones[i] = null; P.push({ codigo: 'icone', nivel: 'ajusta', mensagem: 'O ícone ' + (i + 1) + ' ' + nomeErro(e) + '. Vou usar um ícone padrão.', correcao: null });
      });
    }));
    Promise.all([t1, t2, t3]).then(function () { if (seq !== C.seq) return; C.prontas = pr; C.problemasImg = P; renderImport(); });
  }
  function miniatura(e, src, rotulo, tem) {
    e.innerHTML = '';
    if (src) { var i = el('img'); i.src = src; i.alt = rotulo; e.appendChild(i); e.classList.add('cheia'); }
    else { e.classList.remove('cheia'); e.appendChild(el('span', 'mais', tem ? '!' : '+')); }
    e.appendChild(el('small', '', rotulo));
  }
  function renderImport() {
    var pr = C.prontas, a = C.arquivos, antigo = C.modo === 'atualizar' && G.meu ? G.meu.imagens || {} : {};
    miniatura($('#vaga-retrato'), pr.retrato ? pr.retrato.toDataURL() : antigo.retrato, 'Retrato', !!a.retrato);
    miniatura($('#vaga-movimentos'), pr.folha ? pr.folha.quadros[0].toDataURL() : (antigo.folha ? antigo.folha : null), 'Movimentos', !!a.movimentos);
    var habs = C.resultado && C.resultado.parceiro ? C.resultado.parceiro.habilidades : [];
    [0, 1, 2].forEach(function (i) { miniatura($('#vaga-icone' + (i + 1)), pr.icones[i] ? pr.icones[i].toDataURL() : (antigo.icones && antigo.icones[i]), habs[i] && habs[i].nome ? habs[i].nome : 'Habilidade ' + (i + 1), !!a.icones[i]); });
    var P = problemasImport(), lista = $('#problemas'); lista.innerHTML = '';
    var parc = C.resultado && C.resultado.parceiro;
    if (parc && C.resultado.ok) lista.appendChild(el('li', 'ok', parc.identidade.nome + ' está pronto: 3 habilidades, ' + parc.pontos + ' de ' + CAT.orcamento + ' pontos.'));
    var iniciou = C.texto.trim() || a.retrato || a.movimentos || a.icones.some(Boolean) || C.pacote;
    P.concat(C.problemasAnim || []).forEach(function (p) { if (p.mensagem && iniciou) lista.appendChild(el('li', p.nivel === 'bloqueia' ? 'erro' : (p.nivel === 'info' ? 'info' : 'aviso'), p.mensagem)); });
    if (iniciou && parc) {
      var pacAtual = C.pacote || (pr.folha ? 'folha' : null);
      lista.appendChild(el('li', pacAtual ? 'ok' : 'info', pacAtual === 'folha' ? 'Folha de movimentos 6x9 reconhecida: será convertida para os estados universais.' : textoCobertura(C.pacote)));
      if (C.pacote && C.pacote.avisos.length) C.pacote.avisos.forEach(function (x) { lista.appendChild(el('li', 'info', x)); });
    }
    $('#vaga-movimentos').classList.toggle('cheia', !!(C.pacote || pr.folha));
    if (C.pacote && C.pacote.clipes.IDLE) { var vm = $('#vaga-movimentos'); vm.innerHTML = ''; var im0 = el('img'); im0.src = C.pacote.clipes.IDLE.quadros[0].toDataURL(); vm.appendChild(im0); vm.appendChild(el('small', '', Object.keys(C.pacote.clipes).length + ' estados')); }
    $('#b-correcao').hidden = !C.resultado || !P.some(function (p) { return p.correcao && p.nivel !== 'info'; });
    var pode = !P.some(function (p) { return p.nivel === 'bloqueia'; });
    $('#b-materializar').disabled = !pode; $('#b-materializar').classList.toggle('pronto', pode);
  }

  // ================= materialização e salvar =================
  var animMat = null, pendente = null;
  function materializar() {
    var parc = C.resultado.parceiro, pr = C.prontas, antigo = C.modo === 'atualizar' ? G.meu.imagens || {} : {};
    var retratoC = pr.retrato;
    var imagens = {
      retrato: pr.retrato ? pr.retrato.toDataURL('image/png') : antigo.retrato,
      folha: pr.folha ? juntarFolha(pr.folha.quadros) : (antigo.folha || null),
      icones: [0, 1, 2].map(function (i) { return pr.icones[i] ? pr.icones[i].toDataURL('image/png') : (antigo.icones && antigo.icones[i]) || null; })
    };
    if (C.modo === 'atualizar') parc.revisao = Math.max(parc.revisao || 1, (G.meu.parceiro.revisao || 1) + 1);
    var animacoes = C.pacote ? NexoAnimacao.paraArmazenar(C.pacote) : (C.modo === 'atualizar' && !pr.folha ? G.meu.animacoes || null : null);
    // histórico de versões: guarda a versão anterior antes de atualizar
    var versoes = C.modo === 'atualizar' ? (G.meu.versoes || []).concat([{ revisao: G.meu.parceiro.revisao || 1, data: G.meu.atualizadoEm, parceiro: G.meu.parceiro }]).slice(-12) : [];
    pendente = { id: C.modo === 'atualizar' ? G.meu.id : null, dono: C.modo === 'atualizar' ? G.meu.dono : null, criadoEm: C.modo === 'atualizar' ? G.meu.criadoEm : null,
      parceiro: parc, imagens: imagens, animacoes: animacoes, versoes: versoes, progresso: C.modo === 'atualizar' ? G.meu.progresso : null };
    var cor = (parc.aparencia && parc.aparencia.cores.brilho) || parc.identidade.cores[0] || (retratoC ? NexoImagens.corDominante(retratoC) : '#39e6ff');
    document.documentElement.style.setProperty('--parceiro', cor);
    ir('t-materializar');
    $('#mat-info').classList.remove('on');
    $('#mat-nome').textContent = parc.identidade.nome;
    $('#mat-personalidade').textContent = parc.identidade.personalidade;
    var g = $('#mat-cartuchos'); g.innerHTML = '';
    visualDe({ id: 'pendente-' + Date.now(), parceiro: parc, imagens: imagens, animacoes: animacoes }).then(function (v) {
      $('#mat-anim').textContent = textoCobertura(v.pacote);
      parc.habilidades.forEach(function (h, i) { g.appendChild(cartaoHab(h, i, v)); });
      var desenho = retratoC;
      var go = function (cv) {
        if (animMat) animMat.parar();
        animMat = NexoMaterializacao.materializar($('#mat-canvas'), { retrato: cv, cor: cor }, function () { $('#mat-info').classList.add('on'); });
      };
      if (desenho) go(desenho);
      else if (imagens.retrato) carregarImg(imagens.retrato).then(function (img) { var c = document.createElement('canvas'); c.width = c.height = 512; c.getContext('2d').drawImage(img, 0, 0, 512, 512); go(c); });
      else if (v.pacote && v.pacote.clipes.IDLE) { var c2 = document.createElement('canvas'); c2.width = c2.height = 512; c2.getContext('2d').drawImage(v.pacote.clipes.IDLE.quadros[0], 0, 0, 512, 512); go(c2); }
      else go(NexoAvatar.retrato(v, 512));
    });
  }
  function cartaoHab(h, i, v, detalhado) {
    var d = R.habilidade(h.id), c = el('div', 'cart'), elem = R.elemento(h.elemento || d.elemento);
    var corH = (h.efeito && h.efeito.cor) || elem.cor;
    c.style.borderColor = corH;
    var im = el('img'); im.src = iconeHab(v, i); im.alt = ''; c.appendChild(im);
    c.appendChild(el('b', '', h.nome));
    var ch = el('span', 'chip', elem.nome + ' · ' + d.custo + ' pts'); ch.style.color = corH; c.appendChild(ch);
    if (detalhado) {
      if (h.conceito) c.appendChild(el('small', 'conceito', '“' + h.conceito + '”'));
      c.appendChild(el('small', '', 'Base: ' + d.nome + ' — ' + d.funcao.split(';')[0] + '.'));
      c.appendChild(el('small', '', 'Ponto fraco: ' + d.fraqueza + '.'));
    }
    return c;
  }
  function salvarPendente() {
    if (!pendente) return;
    $('#b-salvar').disabled = true;
    arm.salvar(pendente).then(function (reg) {
      if (animMat) { animMat.parar(); animMat = null; }
      ativar(reg); pendente = null; delete cacheVisual[reg.id];
      return recarregarDados().then(function () { G.meu = G.meus.filter(function (m) { return m.id === reg.id; })[0] || reg; });
    }).then(function () { toast('Parceiro salvo'); abrirParceiro(); }, function (e) { toast('Não consegui salvar: ' + e.message); })
      .then(function () { $('#b-salvar').disabled = false; });
  }

  // ================= Meu parceiro =================
  var NOME_ESTILO = { agressivo: 'agressivo', defensivo: 'defensivo', cauteloso: 'cauteloso', evasivo: 'evasivo', estrategico: 'estratégico', equilibrado: 'equilibrado' };
  var NOME_DIST = { curta: 'curta', media: 'média', longa: 'longa' };
  var NOMES_COND = {}, NOMES_ACAO = {};
  R.CONDICOES.forEach(function (c) { NOMES_COND[c.id] = c.explica; });
  R.ACOES.forEach(function (a) { NOMES_ACAO[a.id] = a.explica; });
  function abrirParceiro() {
    ir('t-parceiro');
    var vazio = !G.meu; $('#parceiro-vazio').hidden = !vazio; $('#parceiro-conteudo').hidden = vazio;
    if (vazio) return;
    var reg = G.meu, p = reg.parceiro;
    $('#perfil-nome').textContent = p.identidade.nome;
    $('#perfil-personalidade').textContent = p.identidade.personalidade;
    var el0 = R.elemento(R.elementoDoParceiro(p)), chips = $('#perfil-chips'); chips.innerHTML = '';
    var c1 = el('span', 'chip', el0 ? el0.nome : '—'); if (el0) c1.style.color = el0.cor; chips.appendChild(c1);
    chips.appendChild(document.createTextNode(' '));
    chips.appendChild(el('span', 'chip', 'versão ' + (p.revisao || 1)));
    var cont = $('#perfil-imagem'); cont.innerHTML = '';
    visualDe(reg).then(function (v) {
      imagemOuPrevia(cont, reg, true);
      var g = $('#perfil-cartuchos'); g.innerHTML = '';
      p.habilidades.forEach(function (h, i) { g.appendChild(cartaoHab(h, i, v, true)); });
    });
    montarAnimacoes(reg);
    var e = p.estrategia, ul = $('#perfil-estrategia'); ul.innerHTML = '';
    ul.appendChild(el('li', '', 'Estilo: ' + NOME_ESTILO[e.estilo] + ' · distância preferida: ' + NOME_DIST[e.distancia || R.ESTILOS[e.estilo].distancia]));
    (e.reacoes || []).forEach(function (r) {
      var qs = Array.isArray(r.quando) ? r.quando : [r.quando];
      ul.appendChild(el('li', '', 'Quando ' + qs.map(function (q) { return NOMES_COND[q]; }).join(' e ') + ' → ' + NOMES_ACAO[r.fazer] + '.'));
    });
    if (e.tracos && Object.keys(e.tracos).length) ul.appendChild(el('li', '', 'Traços: ' + Object.keys(e.tracos).map(function (k) { return k + ' ' + e.tracos[k]; }).join(' · ')));
    if (e.prioridades && e.prioridades.length) ul.appendChild(el('li', '', 'Prioridades: ' + e.prioridades.join(' > ')));
    if (!e.reacoes || !e.reacoes.length) ul.appendChild(el('li', '', 'Sem reações especiais: decide só pelo estilo.'));
    var h = $('#perfil-historico'); h.innerHTML = '';
    var minhas = G.historico.filter(function (x) { return x.meuId === reg.id; }).slice(0, 8);
    if (!minhas.length) h.appendChild(el('li', '', 'Nenhuma luta ainda.'));
    minhas.forEach(function (x) {
      var li = el('li'), res = x.vencedor === x.meuLado ? ['VITÓRIA', 'v'] : (x.vencedor === -1 ? ['EMPATE', 'e'] : ['DERROTA', 'd']);
      var b = el('b', res[1], res[0]); li.appendChild(b);
      li.appendChild(el('span', '', 'vs ' + x.nomes[1 - x.meuLado] + ' · ' + Math.round(x.duracao) + 's'));
      var rv = el('button', 'mini', 'Rever'); rv.onclick = function () { rever(x); }; li.appendChild(rv);
      h.appendChild(li);
    });
    // trocar de parceiro (se tiver mais de um)
    var out = $('#outros-meus'); out.innerHTML = '';
    if (G.meus.length > 1) {
      out.appendChild(el('h3', '', 'Seus outros parceiros'));
      var l = el('div', 'acoes'); out.appendChild(l);
      G.meus.filter(function (m) { return m.id !== reg.id; }).forEach(function (m) {
        var b = el('button', 'btn sec', 'Usar ' + m.parceiro.identidade.nome); b.onclick = function () { ativar(m); abrirParceiro(); }; l.appendChild(b);
      });
    }
  }
  // ---- seção Animações de Meu parceiro ----
  var previaAnim = null;
  function montarAnimacoes(reg) {
    visualDe(reg).then(function (v) {
      var pac = v.pacote, st = $('#anim-status');
      st.textContent = textoCobertura(pac);
      st.style.color = pac ? 'var(--ok)' : 'var(--aviso)';
      var box = $('#anim-estados'); box.innerHTML = '';
      var cob = pac ? NexoAnimacao.cobertura(pac) : { proprios: [], aproximados: [] };
      var escolhido = 'IDLE';
      NexoAnimacao.ESTADOS.forEach(function (e) {
        var b = el('button', cob.proprios.indexOf(e) >= 0 ? 'proprio' : (cob.aproximados.indexOf(e) >= 0 ? 'aprox' : ''), e);
        b.title = NexoAnimacao.META[e].desc;
        b.onclick = function () { escolhido = e; $$('#anim-estados button').forEach(function (x) { x.classList.remove('on'); }); b.classList.add('on'); };
        box.appendChild(b);
      });
      if (previaAnim) previaAnim.parar();
      var cv = $('#anim-previa'), ativo = true, t0 = performance.now();
      previaAnim = { parar: function () { ativo = false; } };
      previas.push(previaAnim);
      (function loop() {
        if (!ativo) return;
        var r = cv.getBoundingClientRect(); cv.width = r.width * 2; cv.height = r.height * 2;
        var g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
        if (pac) {
          var res = NexoAnimacao.resolver(pac, escolhido) ; if (!res.clipe) res = NexoAnimacao.resolver(pac, 'IDLE');
          if (res.clipe) {
            var c = res.clipe, tot = c.duracoes.reduce(function (a, b) { return a + b; }, 0), t = (performance.now() - t0) % tot, i = 0, acc = 0;
            for (; i < c.quadros.length - 1; i++) { acc += c.duracoes[i]; if (t < acc) break; }
            if (res.reverso) i = c.quadros.length - 1 - i;
            g.imageSmoothingEnabled = false; g.drawImage(c.quadros[i], 0, 0, cv.width, cv.height);
          }
        } else { g.fillStyle = '#8ea3c7'; g.font = '600 20px system-ui'; g.textAlign = 'center'; g.fillText('provisório', cv.width / 2, cv.height / 2); }
        requestAnimationFrame(loop);
      })();
    });
  }
  function codigoDe(p) {
    var limpo = JSON.parse(JSON.stringify(p)); delete limpo.pontos; delete limpo.rival;
    if (limpo.aparencia) { limpo.aparencia_jogo = limpo.aparencia; delete limpo.aparencia; }
    (limpo.habilidades || []).forEach(function (h) { delete h.custo; delete h.elemento; });
    return '===NEXO INÍCIO===\n' + JSON.stringify(limpo, null, 2) + '\n===NEXO FIM===';
  }

  // ================= escolha da luta =================
  var E = { modo: 'treino', sel: [], lista: [] };
  function abrirEscolha(modo) {
    E.modo = modo || E.modo; E.sel = [];
    ir('t-escolha');
    $$('.modo').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-modo') === E.modo); });
    var lista = $('#lista-adv'); lista.innerHTML = ''; var extra = $('#escolha-extra'); extra.innerHTML = '';
    var rivais = NexoRivais.RIVAIS.map(function (r) { return { id: 'rival-' + r.identidade.nome, parceiro: r, rival: true }; });
    var opcoes = [], dica = '';
    if (!G.meu && E.modo !== 'espectador') {
      $('#escolha-dica').textContent = 'Crie ou carregue seu parceiro para lutar. Enquanto isso, você pode assistir no modo Espectador.';
      $('#b-comecar').disabled = true; return;
    }
    if (E.modo === 'treino') { opcoes = rivais; dica = 'Escolha um rival para ' + G.meu.parceiro.identidade.nome + ' enfrentar.'; }
    else if (E.modo === 'assincrono') {
      opcoes = G.registrados.map(function (r) { return r; }).concat(G.meus.filter(function (m) { return m.id !== G.meu.id; }));
      dica = arm.modo === 'servidor' ? 'Parceiros registrados por outros jogadores, lutando com a estratégia deixada pelos donos.' : 'Parceiros registrados neste aparelho (modo local). Adicione o de um amigo pelo código.';
      var b = el('button', 'btn sec', 'Adicionar adversário por código'); b.onclick = function () { ir('t-adv'); $('#adv-codigo').value = ''; validarAdv(); }; extra.appendChild(b);
    } else if (E.modo === 'local') { opcoes = rivais.concat(G.registrados).concat(G.meus.filter(function (m) { return m.id !== G.meu.id; })); dica = 'Escolha o lutador do jogador 2. Ele usa os cartuchos do lado esquerdo da tela.'; }
    else { opcoes = (G.meus).concat(G.registrados).concat(rivais); dica = 'Escolha dois lutadores (o primeiro toque é o azul, o segundo o rosa).'; }
    $('#escolha-dica').textContent = dica;
    E.lista = opcoes;
    if (!opcoes.length) lista.appendChild(el('div', 'vazio', 'Nenhum parceiro registrado ainda.'));
    opcoes.forEach(function (reg) {
      var p = reg.parceiro, b = el('button', 'adv');
      var cv = el('canvas'); b.appendChild(cv);
      b.appendChild(el('b', '', p.identidade.nome));
      b.appendChild(el('small', '', NOME_ESTILO[p.estrategia.estilo] + ' · ' + p.habilidades.map(function (h) { return R.habilidade(h.id).nome.split(' ')[0]; }).join(', ')));
      b.onclick = function () { selecionar(reg, b); };
      lista.appendChild(b);
      visualDe(reg).then(function (v) { previas.push(NexoRender.criarPrevia(cv, v)); });
    });
    atualizarComecar();
  }
  function selecionar(reg, botao) {
    if (E.modo === 'espectador') {
      var i = E.sel.indexOf(reg);
      if (i >= 0) E.sel.splice(i, 1); else { E.sel.push(reg); if (E.sel.length > 2) E.sel.shift(); }
    } else E.sel = [reg];
    $$('.adv').forEach(function (b) { b.classList.remove('on', 'espA', 'espB'); });
    $$('.adv').forEach(function (b, k) {
      var r = E.lista[k], idx = E.sel.indexOf(r);
      if (idx >= 0) b.classList.add(E.modo === 'espectador' ? (idx === 0 ? 'espA' : 'espB') : 'on');
    });
    atualizarComecar();
  }
  function atualizarComecar() { $('#b-comecar').disabled = E.modo === 'espectador' ? E.sel.length !== 2 : E.sel.length !== 1; }

  // adicionar adversário por código
  var advRes = null;
  function validarAdv() {
    var t = $('#adv-codigo').value, ul = $('#adv-problemas'); ul.innerHTML = '';
    advRes = t.trim() ? NexoImportador.importarTexto(t, CAT) : null;
    if (advRes) {
      if (advRes.ok) ul.appendChild(el('li', 'ok', advRes.parceiro.identidade.nome + ' pode entrar como adversário.'));
      advRes.problemas.forEach(function (p) { if (p.mensagem) ul.appendChild(el('li', p.nivel === 'bloqueia' ? 'erro' : 'aviso', p.mensagem)); });
    }
    $('#b-adv-salvar').disabled = !(advRes && advRes.ok);
  }

  // ================= batalha =================
  var L = null;
  function comecarLuta(cfg) {
    // cfg: { regs:[A,B], humanos:[bool,bool], modo, semente?, arena?, roteiro?, rever? }
    var semente = cfg.semente || (Math.floor(Math.random() * 1e9) + 1);
    var arenas = Object.keys(NexoArena.MAPAS);
    var arena = cfg.arena || arenas[semente % arenas.length];
    var partes = cfg.regs.map(function (r) { return JSON.parse(JSON.stringify(r.parceiro)); });
    Promise.all(cfg.regs.map(visualDe)).then(function (vis) {
      if (L) encerrarLoop();
      var luta = M.criarLuta({ parceiros: partes, arena: arena, semente: semente, roteiro: cfg.roteiro, nivelIA: cfg.nivelTreino ? [null, cfg.nivelTreino] : null });
      L = { cfg: cfg, luta: luta, vis: vis, semente: semente, arena: arena, vel: 1, acc: 0, ultimo: performance.now(), salvo: false, ativo: true, contagemAnt: null };
      ir('t-luta');
      NexoSom.iniciar(); NexoSom.ambiente(arena);
      L.render = NexoRender.criarRender($('#luta-canvas'), luta, { visuais: vis });
      try { var qSalva = localStorage.getItem('nexo-qualidade'); if (qSalva !== null && !cfg.fixarQualidade) L.render.qualidade(+qSalva); } catch (e) { /* */ }
      PERF.tempos = []; PERF.lento = 0; PERF.folga = 0; PERF.acum = 0; PERF.nq = 0;
      montarHud();
      checarGiro();
      requestAnimationFrame(loop);
    });
  }
  function montarHud() {
    var luta = L.luta;
    [0, 1].forEach(function (lado) {
      var l = luta.lutadores[lado], v = L.vis[lado], h = $('#hud' + lado);
      h.style.setProperty('--c', v.cores[0]);
      h.querySelector('.nome-luta span').textContent = l.nome;
      var ret = h.querySelector('.ret'); ret.innerHTML = '';
      if (v.retrato) { var i = el('img'); i.src = v.retrato; ret.appendChild(i); }
      else { var c = el('canvas'); ret.appendChild(c); requestAnimationFrame(function () { previas.push(NexoRender.criarPrevia(c, v)); }); }
      var en = h.querySelector('.energia'); en.innerHTML = '';
      for (var k = 0; k < 10; k++) en.appendChild(el('s'));
      var cart = $('#cart' + lado); cart.innerHTML = '';
      cart.hidden = !L.cfg.humanos[lado];
      if (L.cfg.humanos[lado]) {
        l.p.habilidades.forEach(function (hb, i) {
          var b = el('button', 'cartucho'); b.style.setProperty('--c', (hb.efeito && hb.efeito.cor) || R.elemento(hb.elemento || R.habilidade(hb.id).elemento).cor);
          var im = el('img'); im.src = iconeHab(v, i); im.alt = ''; b.appendChild(im);
          b.appendChild(el('span', '', hb.nome));
          b.appendChild(el('div', 'rec')); b.appendChild(el('div', 'seg'));
          b.addEventListener('pointerdown', function (ev) { ev.preventDefault(); pedir(lado, i); });
          cart.appendChild(b);
        });
      }
    });
    $('#legenda').hidden = !L.cfg.humanos[0] || !!L.cfg.rever;
    clearTimeout(L.legT); L.legT = setTimeout(function () { $('#legenda').hidden = true; }, 7000);
    $('#fim').hidden = true;
    $('#b-vel').textContent = '1×';
    $('#b-som').textContent = NexoSom.mudo() ? '×' : '♪';
  }
  function pedir(lado, slot) {
    if (!L || L.luta.fim || L.cfg.rever) return;
    if (M.pedirCartucho(L.luta, lado, slot)) { NexoSom.tocar('toque'); vibrar(10); $('#legenda').hidden = true; }
  }
  // Medidor de desempenho (perf-profile): liga no botão FPS da luta ou com ?fps=1 no endereço
  var PERF = { on: /[?&]fps=1/.test(location.search), tempos: [], ult: 0, lento: 0 };
  try { if (localStorage.getItem('nexo-fps') === '1') PERF.on = true; } catch (e) { /* */ }
  function medir(agora) {
    var ms = agora - (PERF.ult || agora); PERF.ult = agora;
    if (ms > 0 && ms < 1000) { PERF.tempos.push(ms); if (PERF.tempos.length > 120) PERF.tempos.shift(); }
    // qualidade automática: a cada ~1 s olha a média; cai um nível se ficar lento 2 vezes seguidas, sobe se sobrar folga por 5 s
    PERF.acum = (PERF.acum || 0) + (ms > 0 && ms < 1000 ? ms : 0); PERF.nq = (PERF.nq || 0) + 1;
    if (PERF.acum >= 1000 && L.render.qualidade && !L.cfg.fixarQualidade) {
      var m = PERF.acum / PERF.nq, q = L.render.qualidade(); PERF.acum = 0; PERF.nq = 0;
      if (m > 22) { PERF.lento += m > 34 ? 2 : 1; PERF.folga = 0; } else if (m < 14) { PERF.folga++; PERF.lento = 0; } else { PERF.lento = 0; PERF.folga = 0; }
      if (PERF.lento >= 2 && q > 0) { L.render.qualidade(q - 1); PERF.lento = 0; PERF.tempos = []; }
      else if (PERF.folga >= 5 && q < 2) { L.render.qualidade(q + 1); PERF.folga = 0; PERF.tempos = []; }
      try { localStorage.setItem('nexo-qualidade', String(L.render.qualidade())); } catch (e) { /* */ }
    }
    if (!PERF.on || PERF.tempos.length < 10 || (PERF.n = (PERF.n || 0) + 1) % 15) return;
    var ord = PERF.tempos.slice().sort(function (a, b) { return a - b; });
    var med = PERF.tempos.reduce(function (a, b) { return a + b; }, 0) / PERF.tempos.length, p95 = ord[Math.floor(ord.length * 0.95)];
    var cv = $('#luta-canvas'), box = $('#perf');
    box.hidden = false;
    box.textContent = ['leve', 'média', 'alta'][L.render.qualidade ? L.render.qualidade() : 2] + ' · ' + Math.round(1000 / med) + ' fps · p95 ' + p95.toFixed(0) + ' ms · ' + cv.width + '×' + cv.height + ' @' + (Math.round((window.devicePixelRatio || 1) * 10) / 10) + 'x · ' + (L.render.contar ? L.render.contar() : '?') + ' part.';
    box.classList.toggle('ruim', med > 22);
  }
  function loop(agora) {
    if (!L || !L.ativo) return;
    medir(agora);
    var dt = Math.min(0.1, (agora - L.ultimo) / 1000); L.ultimo = agora;
    if (!L.pausado && !L.pausaGiro) {
      L.acc += dt * L.vel;
      var n = 0;
      while (L.acc >= M.DT && n < 12) { M.passo(L.luta); L.acc -= M.DT; n++; }
    }
    L.render.desenhar();
    atualizarHud(); vibrarEventos();
    requestAnimationFrame(loop);
  }
  function atualizarHud() {
    var luta = L.luta;
    luta.lutadores.forEach(function (l) {
      var h = $('#hud' + l.lado), f = l.vida / R.BASE.vida;
      h.querySelector('.vida i').style.transform = 'scaleX(' + f + ')';
      h.querySelector('.vida u').style.transform = 'scaleX(' + f + ')';
      h.querySelector('.nome-luta em').textContent = Math.ceil(f * 100) + '%';
      var segs = h.querySelectorAll('.energia s'), on = Math.round(l.energia / 10);
      for (var k = 0; k < segs.length; k++) segs[k].classList.toggle('on', k < on);
      var cart = $('#cart' + l.lado);
      if (!cart.hidden) Array.prototype.forEach.call(cart.children, function (b, i) {
        var hb = l.habs[i], cd = Math.max(0, l.cds['h' + i]);
        b.querySelector('.rec').style.transform = 'scaleY(' + (cd / hb.recarga) + ')';
        b.querySelector('.seg').textContent = cd > 0 ? cd.toFixed(cd < 1 ? 1 : 0) : '';
        b.classList.toggle('sem-energia', l.energia < hb.energia);
        b.classList.toggle('pedido', !!(l.pedido && l.pedido.slot === i));
        b.classList.toggle('usado', l.acao && l.acao.tipo === 'hab' && l.acao.slot === i);
      });
    });
    var c = $('#contagem');
    if (luta.inicio > 0) { var n = Math.ceil(luta.inicio); c.textContent = n; if (L.contagemAnt !== n) { NexoSom.tocar('contagem'); L.contagemAnt = n; } }
    else if (luta.t < 0.6) { c.textContent = 'LUTE!'; if (L.contagemAnt !== 0) { NexoSom.tocar('comecar'); L.contagemAnt = 0; } }
    else c.textContent = '';
    $('#relogio').textContent = Math.max(0, Math.ceil(R.BASE.tempoLimite - luta.t));
    if (luta.fim && luta.tFim > 1.6 && $('#fim').hidden) mostrarFim();
  }
  function ladoJogador() { return L.cfg.humanos[0] ? 0 : (L.cfg.humanos[1] ? 1 : 0); }
  function mostrarFim() {
    var luta = L.luta, v = luta.fim.vencedor, t = $('#fim-titulo'), meu = L.cfg.meuLado;
    if (v === -1) { t.textContent = 'EMPATE'; t.style.color = 'var(--aviso)'; }
    else if (meu === undefined || L.cfg.modo === 'local' || L.cfg.modo === 'espectador' || L.cfg.rever) { t.textContent = luta.lutadores[v].nome.toUpperCase() + ' VENCE'; t.style.color = L.vis[v].cores[0]; }
    else if (v === meu) { t.textContent = 'VITÓRIA'; t.style.color = 'var(--ok)'; }
    else { t.textContent = 'DERROTA'; t.style.color = 'var(--erro)'; }
    var fala = v >= 0 ? luta.lutadores[v].p.identidade.falas : null;
    $('#fim-sub').textContent = (luta.fim.motivo === 'tempo' ? 'Decidido no tempo. ' : '') + (fala && fala.vitoria ? luta.lutadores[v].nome + ': “' + fala.vitoria + '”' : '');
    $('#fim').hidden = false;
    $('#b-relatorio').hidden = false;
    if (!L.salvo && !L.cfg.rever) {
      L.salvo = true;
      var reg = { data: Date.now(), modo: L.cfg.modo, semente: L.semente, arena: L.arena, roteiro: luta.registro.slice(),
        parceiros: L.cfg.regs.map(function (r) { return r.parceiro; }), ids: L.cfg.regs.map(function (r) { return r.id || null; }),
        nomes: luta.lutadores.map(function (l) { return l.nome; }), vencedor: v, duracao: luta.fim.t,
        meuId: meu !== undefined && L.cfg.regs[meu] ? L.cfg.regs[meu].id : null, meuLado: meu, nivelTreino: L.cfg.nivelTreino || null };
      arm.salvarLuta(reg).then(function () { return arm.historico(); }).then(function (h) { G.historico = h; });
      aplicarProgresso(meu);
    }
  }
  // XP, conquistas e Elo só para o parceiro do jogador, só em lutas reais (não replay, não espectador, não 2 jogadores)
  function aplicarProgresso(meu) {
    var gn = $('#fim-ganho'); gn.hidden = true;
    if (meu === undefined || L.cfg.modo === 'espectador' || L.cfg.modo === 'local' || L.cfg.rever) return;
    var dono = L.cfg.regs[meu]; if (!dono || !dono.id || dono.rival) return;
    var pg = progressoDe(dono), l = L.luta.lutadores[meu];
    var ganho = NexoProgresso.avaliar(L.luta, meu, { modo: L.cfg.modo, nivelTreino: L.cfg.nivelTreino, minVida: l.est2.vidaMin, jaTem: pg.conquistas });
    var adv = L.cfg.regs[1 - meu];
    var eloAdv = adv.rival ? NexoProgresso.eloRival(L.cfg.nivelTreino || 3) : ((adv.progresso && adv.progresso.elo) || 1000);
    var r = NexoProgresso.aplicar(pg, ganho, eloAdv, dono.parceiro.revisao || 1);
    if (L.cfg.modo === 'treino' && L.cfg.nivelTreino && ganho.venceu) {
      pg.vencidosTreino = pg.vencidosTreino || {}; pg.vencidosTreino[L.cfg.nivelTreino + ':' + adv.parceiro.identidade.nome] = true;
      if (L.cfg.nivelTreino === (pg.treino || 1) && L.cfg.nivelTreino < 3) pg.treino = L.cfg.nivelTreino + 1;
    }
    var txt = '+' + ganho.xp + ' XP · Elo ' + (r.deltaElo >= 0 ? '+' : '') + r.deltaElo;
    if (r.subiu) txt += ' · NÍVEL ' + r.nivel + '!';
    if (ganho.conquistas.length) txt += ' · Conquista: ' + ganho.conquistas.map(function (id) { return NexoProgresso.CONQUISTAS.filter(function (c) { return c.id === id; })[0].nome; }).join(', ');
    if (r.desbloqueados.length) txt += ' · Desbloqueado: ' + r.desbloqueados.map(function (c) { return c.nome; }).join(', ');
    gn.textContent = txt; gn.hidden = false;
    arm.salvar(dono).then(function (salvo) { if (salvo && G.meu && salvo.id === G.meu.id) ativar(salvo); return recarregarDados(); });
  }
  function encerrarLoop() { if (L) { L.ativo = false; } }
  function revanche() {
    var c = L.cfg; c.semente = 0; c.roteiro = null; c.rever = false; c.arena = null;
    comecarLuta(c);
  }
  function rever(x) {
    var regs = x.parceiros.map(function (p, i) { return { id: x.ids && x.ids[i] ? x.ids[i] : null, parceiro: p, imagens: imagensPorId(x.ids && x.ids[i]) }; });
    comecarLuta({ regs: regs, humanos: [false, false], modo: x.modo, semente: x.semente, arena: x.arena, roteiro: x.roteiro, rever: true, meuLado: x.meuLado });
  }
  function imagensPorId(id) {
    if (!id) return null;
    var r = G.meus.concat(G.registrados).filter(function (m) { return m.id === id; })[0];
    return r ? r.imagens : null;
  }
  // em pé (retrato) no meio da luta: mostra o aviso e PAUSA; deitou de novo, continua
  function checarGiro() {
    var emPe = window.innerHeight > window.innerWidth && !L.girarOk;
    $('#girar').hidden = !emPe; L.pausaGiro = emPe;
  }
  // vibração curta ligada a acontecimentos reais da luta (só no lado do jogador; celulares sem suporte ignoram)
  function vibrar(ms) { try { if (navigator.vibrate && localStorage.getItem('nexo-vibrar') !== '0') navigator.vibrate(ms); } catch (e) { /* */ } }
  function vibrarEventos() {
    var ev = L.luta.eventos, eu = L.cfg.meuLado;
    if (L.evIdx === undefined || L.evIdx > ev.length) L.evIdx = ev.length;
    if (eu === undefined || L.cfg.rever || L.cfg.modo === 'espectador') { L.evIdx = ev.length; return; }
    for (var i = L.evIdx; i < ev.length; i++) {
      var e = ev[i];
      if (e.tipo === 'golpe' && e.lado === eu) vibrar(e.dano >= 100 ? 45 : 20);
      else if (e.tipo === 'queda' && e.lado === eu) vibrar([60, 40, 60]);
      else if (e.tipo === 'bloqueio' && e.lado === eu && e.perfeito) vibrar(12);
    }
    L.evIdx = ev.length;
  }

  function abrirRelatorio() {
    var lado = L.cfg.meuLado !== undefined ? L.cfg.meuLado : ladoJogador();
    var r = NexoRelatorio.gerarRelatorio(L.luta, lado);
    L.relatorio = r;
    ir('t-relatorio'); encerrarLoop();
    var res = $('#rel-res'); res.textContent = r.resultado; res.className = 'rel-res ' + (r.empate ? 'e' : r.venceu ? 'v' : 'd');
    var corpo = $('#rel-corpo'); corpo.innerHTML = '';
    function bloco(titulo, itens) {
      var c = el('div', 'cartao'); c.appendChild(el('h3', '', titulo));
      var ul = el('ul'); itens.forEach(function (i) { ul.appendChild(el('li', '', i)); }); c.appendChild(ul);
      corpo.appendChild(c); corpo.appendChild(el('div')).style.height = '10px';
    }
    bloco('Resultado', r.resumo);
    if (r.momentos.length) bloco('Momentos decisivos', r.momentos);
    bloco('Ações', r.acoes.concat(r.habilidades));
    bloco('Pontos fortes', r.pontosFortes);
    bloco('Vulnerabilidades', r.vulnerabilidades);
    bloco('Oportunidades de melhoria', r.melhorias);
    $('#b-rel-parceiro').hidden = !G.meu;
  }

  // ================= eventos =================
  function ligar() {
    $$('[data-ir]').forEach(function (b) { b.addEventListener('click', function () { ir(b.getAttribute('data-ir')); }); });
    $('#b-criar').onclick = $('#b-criar2').onclick = function () { novoImport('criar'); ir('t-passo1'); };
    $('#b-carregar').onclick = function () {
      if (G.meus.length) { ativar(G.meus[0]); abrirParceiro(); }
      else { novoImport('criar'); ir('t-passo3'); toast('Nenhum parceiro salvo aqui. Cole o código do seu parceiro.'); }
    };
    $('#b-meu').onclick = abrirParceiro;
    $('#b-treino').onclick = abrirTreino;
    $('#b-evolucao').onclick = abrirEvolucao;
    $('#b-treino-comecar').onclick = function () { if (T.sel) comecarLuta({ regs: [G.meu, T.sel], humanos: [true, false], modo: 'treino', meuLado: 0, nivelTreino: T.nivel }); };
    $('#b-lutar').onclick = function () { abrirEscolha('assincrono'); };
    $('#b-perfil-lutar').onclick = function () { abrirEscolha('treino'); };
    $('#b-espectador-inicio').onclick = function () { abrirEscolha('espectador'); };
    $('#b-voltar-p3').onclick = function () { ir(C && C.modo === 'atualizar' ? 't-parceiro' : 't-passo2'); if (C && C.modo === 'atualizar') abrirParceiro(); };

    $('#b-copiar-guia').onclick = $('#b-guia-perfil').onclick = function () { copiar(NexoGuia.gerarGuia(CAT), 'Guia copiado. Agora cole na sua IA.'); };
    $('#ver-guia').addEventListener('toggle', function () { if ($('#ver-guia').open) $('#guia-texto').textContent = NexoGuia.gerarGuia(CAT); });
    var deb = null;
    $('#codigo').addEventListener('input', function () { clearTimeout(deb); deb = setTimeout(validarTexto, 250); });
    $('#b-colar').onclick = function () {
      if (navigator.clipboard && navigator.clipboard.readText) navigator.clipboard.readText().then(function (t) { $('#codigo').value = t; validarTexto(); }, function () { $('#codigo').focus(); toast('Toque e segure no campo para colar'); });
      else { $('#codigo').focus(); toast('Toque e segure no campo para colar'); }
    };
    var entrada = $('#entrada-arquivos'), vagaAtual = null;
    $('#b-imagens').onclick = function () { vagaAtual = null; entrada.multiple = true; entrada.click(); };
    $$('.vaga').forEach(function (v) { v.onclick = function () { vagaAtual = v.getAttribute('data-vaga'); entrada.multiple = false; entrada.click(); }; });
    entrada.onchange = function () { receberArquivos(entrada.files, vagaAtual); entrada.value = ''; };
    $('#b-correcao').onclick = function () {
      copiar(NexoImportador.gerarPedidoCorrecao(problemasImport().filter(function (p) { return p.nivel !== 'info'; }), C.resultado && C.resultado.parceiro, CAT), 'Pedido copiado. Cole na sua IA.');
    };
    $('#b-materializar').onclick = function () { if (!this.disabled) materializar(); };
    var idxExemplo = 0;
    $('#b-exemplo').onclick = function () {
      // alterna entre exemplos: Lume (com folha de movimentos), Sora e Torque (só código, desenhados pela aparência)
      var i = idxExemplo++ % 3;
      C.arquivos = { retrato: null, movimentos: null, icones: [null, null, null] };
      C.prontas = { retrato: null, folha: null, icones: [null, null, null] }; C.problemasImg = [];
      if (i === 0) {
        $('#codigo').value = NexoDemo.CODIGO; validarTexto();
        NexoDemo.gerarImagens().then(function (a) { receberArquivos(a); toast('Exemplo: Lume (com imagens)'); });
      } else {
        $('#codigo').value = NexoDemo.EXEMPLOS[i - 1]; validarTexto();
        toast('Exemplo: ' + (i === 1 ? 'Sora' : 'Torque') + ' (só o código)');
      }
      this.textContent = 'Outro exemplo';
    };
    $('#b-salvar').onclick = salvarPendente;

    $('#b-atualizar').onclick = function () { novoImport('atualizar'); ir('t-passo3'); };
    $('#b-anim-add').onclick = function () { $('#entrada-anim').click(); };
    $('#entrada-anim').onchange = function () {
      var arqs = Array.prototype.slice.call(this.files); this.value = '';
      var zip = arqs.filter(function (f) { return /\.(nexo|zip)$/i.test(f.name); })[0];
      var prep = zip ? NexoPacote.lerPacote(zip).then(function (r) { return r.arquivos; }) : Promise.resolve(arqs);
      prep.then(function (fs) { return importarAnimacoes(fs); }).then(function (pac) {
        G.meu.animacoes = NexoAnimacao.paraArmazenar(pac); delete cacheVisual[G.meu.id];
        return arm.salvar(G.meu);
      }).then(function (reg) { if (reg) ativar(reg); return recarregarDados(); }).then(function () { toast('Animações salvas'); abrirParceiro(); },
        function (e) { toast('Não consegui importar: ' + e.message); });
    };
    $('#b-anim-pedido').onclick = function () {
      visualDe(G.meu).then(function (v) {
        var cob = v.pacote ? NexoAnimacao.cobertura(v.pacote) : { faltando: NexoAnimacao.ESTADOS.slice(), aproximados: [] };
        copiar(NexoAnimacao.pedidoDeAnimacoes(G.meu.parceiro.identidade.nome, cob), 'Pedido de animações copiado. Cole na sua IA.');
      });
    };
    $('#b-copiar-codigo').onclick = function () { copiar(codigoDe(G.meu.parceiro), 'Código copiado'); };

    $$('.modo').forEach(function (b) { b.onclick = function () { abrirEscolha(b.getAttribute('data-modo')); }; });
    $('#b-comecar').onclick = function () {
      if (E.modo === 'espectador') comecarLuta({ regs: E.sel.slice(), humanos: [false, false], modo: 'espectador' });
      else if (E.modo === 'local') comecarLuta({ regs: [G.meu, E.sel[0]], humanos: [true, true], modo: 'local', meuLado: 0 });
      else comecarLuta({ regs: [G.meu, E.sel[0]], humanos: [true, false], modo: E.modo, meuLado: 0 });
    };
    $('#adv-codigo').addEventListener('input', validarAdv);
    $('#b-adv-salvar').onclick = function () {
      arm.adicionarAdversario({ parceiro: advRes.parceiro, imagens: {} }).then(recarregarDados).then(function () { toast('Adversário adicionado'); abrirEscolha('assincrono'); });
    };

    $('#b-fps').onclick = function () { PERF.on = !PERF.on; $('#perf').hidden = !PERF.on; try { localStorage.setItem('nexo-fps', PERF.on ? '1' : '0'); } catch (e) { /* */ } };
    $('#b-som').onclick = function () { this.textContent = NexoSom.alternar() ? '×' : '♪'; };
    $('#b-vel').onclick = function () { L.vel = L.vel === 1 ? 2 : (L.vel === 2 ? 0.5 : 1); this.textContent = (L.vel === 0.5 ? '½' : L.vel) + '×'; };
    $('#b-sair-luta').onclick = $('#b-sair').onclick = function () { encerrarLoop(); ir('t-inicio'); };
    $('#b-revanche').onclick = $('#b-rel-revanche').onclick = function () { revanche(); };
    $('#b-relatorio').onclick = abrirRelatorio;
    $('#b-rever').onclick = function () {
      var c = L.cfg; comecarLuta({ regs: c.regs, humanos: [false, false], modo: c.modo, semente: L.semente, arena: L.arena, roteiro: L.luta.registro.slice(), rever: true, meuLado: c.meuLado });
    };
    $('#b-copiar-rel').onclick = function () { copiar(L.relatorio.texto, 'Relatório copiado. Cole na sua IA.'); };
    $('#b-rel-voltar').onclick = function () { if (G.meu) abrirParceiro(); else ir('t-inicio'); };
    $('#b-rel-parceiro').onclick = abrirParceiro;
    $('#b-girar-ok').onclick = function () { L.girarOk = true; checarGiro(); };
    $('#copia-manual-fechar').onclick = function () { $('#copia-manual').hidden = true; };
    window.addEventListener('resize', function () { if (L && L.ativo) { L.render.redimensionar(); checarGiro(); } });
    window.addEventListener('keydown', function (e) {
      if (!L || !L.ativo) return;
      var k = { '1': [0, 0], '2': [0, 1], '3': [0, 2], '8': [1, 0], '9': [1, 1], '0': [1, 2] }[e.key];
      if (k && L.cfg.humanos[k[0]]) pedir(k[0], k[1]);
    });
    document.addEventListener('visibilitychange', function () { if (L) L.pausado = document.hidden; });
  }

  // ================= início =================
  ligar();
  NexoArmazenamento.iniciar().then(function (a) {
    arm = a;
    var av = $('#aviso-modo'); av.textContent = a.aviso; av.classList.toggle('ok', a.modo === 'servidor');
    return recarregarDados();
  }).then(instalarEmbutidos).then(function () { ir('t-inicio'); }, function (e) { $('#aviso-modo').textContent = 'Erro ao iniciar: ' + e.message; });

  /*
   * Parceiros embutidos no arquivo (construir.py --embutir): na PRIMEIRA abertura neste navegador são importados pelo
   * mesmo importador de sempre (código revalidado) e salvos como parceiros do jogador, já com animações.
   * Uma marca no localStorage evita duplicar; apagar o parceiro não o recria.
   */
  function instalarEmbutidos() {
    var lista = window.NEXO_EMBUTIDOS || [];
    var feitos = []; try { feitos = JSON.parse(localStorage.getItem('nexo-embutidos') || '[]'); } catch (e) { /* */ }
    var pendentes = lista.filter(function (e) { return feitos.indexOf(e.chave) < 0; });
    if (!pendentes.length) return null;
    return pendentes.reduce(function (pr, e) {
      return pr.then(function () {
        var r = NexoImportador.importarTexto(e.codigo, NexoRegras.CATALOGO);
        if (!r.ok) { console.warn('Parceiro embutido recusado', e.chave, r.problemas); return; }
        var reg = { id: null, parceiro: r.parceiro, imagens: {}, animacoes: e.animacoes || null, versoes: [], progresso: null };
        return arm.salvar(reg).then(function (salvo) {
          feitos.push(e.chave); try { localStorage.setItem('nexo-embutidos', JSON.stringify(feitos)); } catch (x) { /* */ }
          if (salvo) ativar(salvo);
        });
      });
    }, Promise.resolve()).then(recarregarDados).then(function () { if (G.meus.length) ativar(G.meus[G.meus.length - 1]); toast('Parceiro pronto: ' + pendentes.map(function (e) { return e.nome; }).join(', ')); });
  }

  // Captura de demonstração: avança a luta em passos fixos e desenha (relógio controlado pelo chamador)
  function quadroDemo(passos) {
    if (!L) return;
    L.ativo = false;
    for (var i = 0; i < passos; i++) M.passo(L.luta);
    L.render.desenhar(); atualizarHud();
    return !!L.luta.fim;
  }
  window.NexoApp = { G: G, get L() { return L; }, comecarLuta: comecarLuta, quadroDemo: quadroDemo, pedir: pedir, PERF: PERF };
})();
