/*
 * NEXO INDEPENDENTE — Efeitos sonoros sintetizados (WebAudio, sem arquivos)
 */
(function (root) {
  'use strict';
  var ac = null, mudo = false, ruido = null, ultimo = {};
  try { mudo = localStorage.getItem('nexo_mudo') === '1'; } catch (e) { /* sem armazenamento */ }

  function iniciar() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    ruido = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
    var d = ruido.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  function env(g, t, a, v, r) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
  }
  function osc(tipo, f0, f1, dur, vol) {
    var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    env(g, t, 0.005, vol, dur); o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  }
  function chiado(dur, vol, freq, tipo) {
    var t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = ruido; f.type = tipo || 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    env(g, t, 0.004, vol, dur); s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t); s.stop(t + dur + 0.05);
  }

  var SONS = {
    corte: function () { chiado(0.12, 0.25, 3200, 'highpass'); },
    tiro: function () { osc('square', 900, 220, 0.09, 0.07); },
    tiro_forte: function () { osc('sawtooth', 320, 60, 0.35, 0.12); chiado(0.25, 0.15, 600); },
    impacto: function () { chiado(0.08, 0.3, 900); osc('sine', 180, 60, 0.1, 0.15); },
    impacto_forte: function () { chiado(0.2, 0.4, 500); osc('sine', 120, 40, 0.25, 0.25); },
    bloqueio: function () { osc('triangle', 1400, 900, 0.15, 0.12); osc('sine', 2800, 2000, 0.1, 0.05); },
    esquiva: function () { chiado(0.15, 0.15, 1800); },
    habilidade: function () { osc('triangle', 440, 1320, 0.18, 0.08); },
    raio: function () { chiado(0.3, 0.35, 2500, 'highpass'); osc('sawtooth', 90, 40, 0.3, 0.12); },
    teleporte: function () { osc('sine', 300, 1800, 0.15, 0.09); },
    onda: function () { osc('sine', 220, 50, 0.45, 0.2); chiado(0.35, 0.15, 400, 'lowpass'); },
    fogo: function () { chiado(0.8, 0.18, 700, 'lowpass'); },
    barreira: function () { osc('triangle', 600, 1200, 0.2, 0.08); osc('triangle', 900, 1800, 0.2, 0.05); },
    fim: function () { osc('sawtooth', 440, 55, 0.9, 0.12); },
    contagem: function () { osc('square', 660, 660, 0.12, 0.06); },
    comecar: function () { osc('square', 990, 990, 0.25, 0.08); },
    toque: function () { osc('sine', 880, 1100, 0.06, 0.05); },
    // sons escolhidos pelo criador para cada cartucho
    hab_cristal: function () { osc('triangle', 1600, 2400, 0.18, 0.07); osc('sine', 3200, 2600, 0.25, 0.03); },
    hab_trovao: function () { chiado(0.25, 0.3, 3000, 'highpass'); osc('sawtooth', 120, 50, 0.25, 0.1); },
    hab_sopro: function () { chiado(0.4, 0.2, 900, 'bandpass'); },
    hab_metal: function () { osc('square', 520, 380, 0.15, 0.08); osc('triangle', 1040, 760, 0.2, 0.05); },
    hab_sino: function () { osc('sine', 880, 880, 0.5, 0.08); osc('sine', 1320, 1320, 0.4, 0.04); },
    hab_grave: function () { osc('sine', 90, 40, 0.5, 0.25); },
    hab_chiptune: function () { [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { if (ac) osc('square', f, f, 0.06, 0.05); }, i * 50); }); }
  };

  // Atmosfera: um pad digital contínuo e baixo, com timbre próprio por lugar (sintetizado, sem arquivos)
  var AMBIENTES = {
    hub:              { notas: [110, 164.8], filtro: 700, lfo: 0.08, tipo: 'sine' },
    distrito_prisma:  { notas: [98, 146.8], filtro: 900, lfo: 0.15, tipo: 'triangle' },
    nucleo_vetor:     { notas: [87.3, 130.8], filtro: 600, lfo: 0.22, tipo: 'sawtooth' },
    ponte_neon:       { notas: [130.8, 196], filtro: 1100, lfo: 0.12, tipo: 'triangle' },
    fabrica_cinetica: { notas: [73.4, 110], filtro: 500, lfo: 0.5, tipo: 'square' },
    jardim_de_dados:  { notas: [146.8, 220], filtro: 1300, lfo: 0.06, tipo: 'sine' }
  };
  var amb = null, ambId = null;
  function pararAmbiente() {
    if (!amb) return;
    var t = ac.currentTime, a = amb; amb = null; ambId = null;
    a.g.gain.cancelScheduledValues(t); a.g.gain.setValueAtTime(a.g.gain.value, t); a.g.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    setTimeout(function () { a.nos.forEach(function (n) { try { n.stop(); } catch (e) { /* */ } }); }, 800);
  }
  function ambiente(id) {
    if (!ac) return;
    if (mudo || !AMBIENTES[id]) { pararAmbiente(); return; }
    if (ambId === id) return;
    pararAmbiente();
    var c = AMBIENTES[id], t = ac.currentTime, g = ac.createGain(), f = ac.createBiquadFilter(), nos = [];
    f.type = 'lowpass'; f.frequency.value = c.filtro; f.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(c.tipo === 'sine' ? 0.05 : 0.022, t + 1.5);
    c.notas.forEach(function (fr, i) {
      [0, 1].forEach(function (d) { var o = ac.createOscillator(); o.type = c.tipo; o.frequency.value = fr * (d ? 1.004 : 1); o.connect(f); o.start(t); nos.push(o); });
    });
    var lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = c.lfo; lg.gain.value = c.filtro * 0.5;
    lfo.connect(lg); lg.connect(f.frequency); lfo.start(t); nos.push(lfo);
    f.connect(g); g.connect(ac.destination);
    amb = { g: g, nos: nos }; ambId = id;
  }

  root.NexoSom = {
    iniciar: iniciar,
    tocar: function (nome) {
      if (mudo || !ac || !SONS[nome]) return;
      var agora = performance.now();
      if (ultimo[nome] && agora - ultimo[nome] < 45) return; // evita empilhar
      ultimo[nome] = agora;
      try { SONS[nome](); } catch (e) { /* som é opcional */ }
    },
    mudo: function () { return mudo; },
    ambiente: function (id) { try { ambiente(id); } catch (e) { /* som é opcional */ } },
    alternar: function () { mudo = !mudo; if (mudo && ac) pararAmbiente(); try { localStorage.setItem('nexo_mudo', mudo ? '1' : '0'); } catch (e) { /* */ } return mudo; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
