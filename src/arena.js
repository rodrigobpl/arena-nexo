/*
 * NEXO INDEPENDENTE — Arena: mapa em grade, colisão, linha de visão e A* (8 direções)
 * Casa (i,j) ocupa o quadrado [i,i+1] x [j,j+1]. Sem dependências de DOM.
 */
(function (root) {
  'use strict';

  var MAPAS = {
    distrito_prisma: {
      nome: 'Distrito Prisma',
      cor: '#39e6ff', cor2: '#ff4fd8',
      linhas: [
        '............',
        '............',
        '..##....##..',
        '..#......#..',
        '.....##.....',
        '............',
        '............',
        '.....##.....',
        '..#......#..',
        '..##....##..',
        '............',
        '............'
      ],
      inicio: [[1.5, 5.5], [10.5, 6.5]]
    },
    nucleo_vetor: {
      nome: 'Núcleo Vetor',
      cor: '#4dffa6', cor2: '#39e6ff',
      linhas: [
        '............',
        '............',
        '..#..#..#...',
        '............',
        '...#....#...',
        '.....##.....',
        '.....##.....',
        '...#....#...',
        '............',
        '...#..#..#..',
        '............',
        '............'
      ],
      inicio: [[1.5, 6.5], [10.5, 5.5]]
    },
    fabrica_cinetica: {
      nome: 'Fábrica Cinética',
      cor: '#ff9a3d', cor2: '#39e6ff',
      // "o" = fosso de dados: não se atravessa andando, mas tiros e visão passam por cima
      linhas: [
        '............',
        '.##..oo..##.',
        '.#........#.',
        '....#..#....',
        '..o......o..',
        '..o..##..o..',
        '..o..##..o..',
        '..o......o..',
        '....#..#....',
        '.#........#.',
        '.##..oo..##.',
        '............'
      ],
      inicio: [[0.5, 5.5], [11.5, 6.5]]
    },
    jardim_de_dados: {
      nome: 'Jardim de Dados',
      cor: '#4dffa6', cor2: '#ff4fd8',
      linhas: [
        '............',
        '............',
        '..#......#..',
        '....o..o....',
        '...#....o...',
        '.....##.....',
        '.....##.....',
        '...o....#...',
        '....o..o....',
        '..#......#..',
        '............',
        '............'
      ],
      inicio: [[1.5, 1.5], [10.5, 10.5]]
    },
    ponte_neon: {
      nome: 'Ponte Neon',
      cor: '#ff4fd8', cor2: '#ffe14d',
      linhas: [
        '............',
        '.###....###.',
        '............',
        '....#..#....',
        '............',
        '.#...##...#.',
        '.#...##...#.',
        '............',
        '....#..#....',
        '............',
        '.###....###.',
        '............'
      ],
      inicio: [[0.5, 3.5], [11.5, 8.5]]
    }
  };

  function criarArena(id) {
    var m = MAPAS[id] || MAPAS.distrito_prisma;
    var h = m.linhas.length, w = m.linhas[0].length;
    var solido = new Uint8Array(w * h);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) solido[y * w + x] = m.linhas[y][x] === '#' ? 1 : (m.linhas[y][x] === 'o' ? 2 : 0);
    return {
      id: MAPAS[id] ? id : 'distrito_prisma', nome: m.nome, cor: m.cor, cor2: m.cor2,
      w: w, h: h, solido: solido,
      temp: {},          // idx -> barreira {vida, fim, dono, casas[]}
      inicio: m.inicio
    };
  }

  function ehSolido(a, ix, iy) {
    if (ix < 0 || iy < 0 || ix >= a.w || iy >= a.h) return true;
    var i = iy * a.w + ix;
    return a.solido[i] === 1 || !!a.temp[i];
  }
  // bloqueia tiros e visão: paredes e barreiras (fossos não)
  function bloqueiaTiro(a, ix, iy) {
    if (ix < 0 || iy < 0 || ix >= a.w || iy >= a.h) return true;
    var i = iy * a.w + ix;
    return a.solido[i] === 1 || !!a.temp[i];
  }
  function barreiraEm(a, x, y) {
    var ix = Math.floor(x), iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= a.w || iy >= a.h) return null;
    return a.temp[iy * a.w + ix] || null;
  }

  // Amostragem ao longo do segmento; folga > 0 exige corredor livre (para tiros grossos)
  function linhaDeVisao(a, x0, y0, x1, y1, bloq) {
    bloq = bloq || bloqueiaTiro;
    var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy);
    var n = Math.max(1, Math.ceil(d / 0.12));
    for (var k = 1; k < n; k++) {
      var t = k / n;
      if (bloq(a, Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
    }
    return true;
  }
  // bloqueia o passo: paredes, barreiras e fossos de dados
  function bloqueiaPasso(a, ix, iy) {
    if (ix < 0 || iy < 0 || ix >= a.w || iy >= a.h) return true;
    var i = iy * a.w + ix;
    return a.solido[i] !== 0 || !!a.temp[i];
  }

  // Move um círculo (ent.x, ent.y, raio) evitando casas sólidas
  function mover(a, ent, dx, dy, raio) {
    // em passos curtos: empurrões fortes não atravessam obstáculos
    var n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
    for (var i = 0; i < n; i++) {
      ent.x += dx / n; empurrar(a, ent, raio);
      ent.y += dy / n; empurrar(a, ent, raio);
    }
  }
  function empurrar(a, ent, r) {
    var ix0 = Math.floor(ent.x - r), ix1 = Math.floor(ent.x + r);
    var iy0 = Math.floor(ent.y - r), iy1 = Math.floor(ent.y + r);
    for (var iy = iy0; iy <= iy1; iy++) for (var ix = ix0; ix <= ix1; ix++) {
      if (!bloqueiaPasso(a, ix, iy)) continue;
      var cx = Math.max(ix, Math.min(ent.x, ix + 1));
      var cy = Math.max(iy, Math.min(ent.y, iy + 1));
      var ddx = ent.x - cx, ddy = ent.y - cy, d2 = ddx * ddx + ddy * ddy;
      if (d2 >= r * r) continue;
      var d = Math.sqrt(d2);
      if (d < 1e-6) {
        // centro dentro da casa: sai pelo lado mais próximo
        var opc = [[ent.x - ix, -1, 0], [ix + 1 - ent.x, 1, 0], [ent.y - iy, 0, -1], [iy + 1 - ent.y, 0, 1]];
        opc.sort(function (p, q) { return p[0] - q[0]; });
        ent.x += opc[0][1] * (opc[0][0] + r); ent.y += opc[0][2] * (opc[0][0] + r);
      } else {
        ent.x += ddx / d * (r - d); ent.y += ddy / d * (r - d);
      }
    }
  }

  // A* em 8 direções, sem cortar quinas. Devolve pontos (centros de casa) suavizados.
  function caminho(a, x0, y0, x1, y1) {
    var w = a.w, h = a.h;
    var s = livreMaisProxima(a, x0, y0), g = livreMaisProxima(a, x1, y1);
    if (!s || !g) return null;
    var si = s[1] * w + s[0], gi = g[1] * w + g[0];
    if (si === gi) return [[x1, y1]];
    var G = new Float32Array(w * h).fill(Infinity), F = new Float32Array(w * h).fill(Infinity);
    var de = new Int32Array(w * h).fill(-1), fechado = new Uint8Array(w * h);
    var aberto = [si];
    G[si] = 0; F[si] = heur(s[0], s[1], g[0], g[1]);
    var viz = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    var passos = 0;
    while (aberto.length && passos++ < 2000) {
      var bi = 0;
      for (var k = 1; k < aberto.length; k++) if (F[aberto[k]] < F[aberto[bi]]) bi = k;
      var c = aberto[bi]; aberto.splice(bi, 1);
      if (c === gi) break;
      fechado[c] = 1;
      var cx = c % w, cy = (c - cx) / w;
      for (var v = 0; v < 8; v++) {
        var nx = cx + viz[v][0], ny = cy + viz[v][1];
        if (bloqueiaPasso(a, nx, ny)) continue;
        if (viz[v][2] > 1 && (bloqueiaPasso(a, cx + viz[v][0], cy) || bloqueiaPasso(a, cx, cy + viz[v][1]))) continue;
        var n = ny * w + nx;
        if (fechado[n]) continue;
        var ng = G[c] + viz[v][2];
        if (ng < G[n]) {
          G[n] = ng; F[n] = ng + heur(nx, ny, g[0], g[1]); de[n] = c;
          if (aberto.indexOf(n) < 0) aberto.push(n);
        }
      }
    }
    if (de[gi] < 0) return null;
    var pts = [], p = gi;
    while (p !== si && p >= 0) { pts.unshift([(p % w) + 0.5, Math.floor(p / w) + 0.5]); p = de[p]; }
    pts[pts.length - 1] = [x1, y1];
    // suavização: pula pontos visíveis diretamente com folga
    var suave = [], atual = [x0, y0], i = 0;
    while (i < pts.length) {
      var j = pts.length - 1;
      while (j > i && !corredorLivre(a, atual[0], atual[1], pts[j][0], pts[j][1], 0.3)) j--;
      suave.push(pts[j]); atual = pts[j]; i = j + 1;
    }
    return suave;
  }
  function heur(ax, ay, bx, by) {
    var dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
    return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
  }
  function corredorLivre(a, x0, y0, x1, y1, r) {
    var dx = x1 - x0, dy = y1 - y0, d = Math.sqrt(dx * dx + dy * dy) || 1;
    var nx = -dy / d * r, ny = dx / d * r;
    return linhaDeVisao(a, x0, y0, x1, y1, bloqueiaPasso) && linhaDeVisao(a, x0 + nx, y0 + ny, x1 + nx, y1 + ny, bloqueiaPasso) && linhaDeVisao(a, x0 - nx, y0 - ny, x1 - nx, y1 - ny, bloqueiaPasso);
  }
  function livreMaisProxima(a, x, y) {
    var ix = Math.floor(x), iy = Math.floor(y);
    if (!bloqueiaPasso(a, ix, iy)) return [ix, iy];
    for (var r = 1; r < 4; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
      if (!bloqueiaPasso(a, ix + dx, iy + dy)) return [ix + dx, iy + dy];
    }
    return null;
  }
  function dentro(a, x, y, r) {
    return x > r && y > r && x < a.w - r && y < a.h - r && !bloqueiaPasso(a, Math.floor(x), Math.floor(y));
  }

  var api = {
    MAPAS: MAPAS, criarArena: criarArena, ehSolido: ehSolido, bloqueiaTiro: bloqueiaTiro, bloqueiaPasso: bloqueiaPasso, barreiraEm: barreiraEm,
    linhaDeVisao: linhaDeVisao, corredorLivre: corredorLivre, mover: mover, caminho: caminho, dentro: dentro
  };
  root.NexoArena = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
