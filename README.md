# Arena NEXO

**Your digital partner. Your strategy. Autonomous battles.**

▶ **Play in your browser:** https://rodrigobpl.github.io/arena-nexo/

![Battle in the Data Garden arena](docs/screenshots/03-batalha.svg)

## The story behind NEXO

"Nexo" is Portuguese for *link* — the bond between a person and the digital partner who fights for them.

Arena NEXO was born from a simple question: what if your AI assistant was not just a chat window, but a partner with a face, a fighting style and a strategy you taught it — and what if that partner could step into an arena and battle other people's partners on its own?

That is the game. You are the **operator**. You design your partner, decide how it thinks in a fight, choose its abilities, and then watch it execute your strategy in real time. You do not mash buttons. You coach, you tune, you send it back in smarter. When it wins, it wins because your plan was better. When it loses, the post-battle report shows exactly where your strategy leaked energy and missed openings.

It is inspired by the classic operator-and-partner dynamic of network battle games — reimagined as an original game where the partner can be *your* AI: bring a portrait, import its animations, paste a strategy written with the help of your favorite AI assistant, and materialize it in the arena.

## How it works

1. **Create your partner** — copy the built-in creation guide into your AI assistant (or write it yourself), paste back the partner code, import a portrait and a 21-state animation set (GIF per state, PNG sequences, or a 6×9 sprite sheet + manifest). Missing states are approximated from related ones, and the game tells you which.
2. **Program its strategy** — conditional rules (`when` up to 3 conditions) drive actions such as stepping out of the line of fire, waiting, and counter-attacking. Traits (impulsiveness, patience, mobility, risk) and priorities (survive, punish, pressure, position, save energy) shift decision weights only — never health, damage or speed.
3. **Pick ability cartridges** — each cartridge is an authorized effect with up to 2 modifiers (powerful, fast, long, efficient, frequent, light, slow). Every advantage has a trade-off, and costs are computed by the catalog inside a strict **13-point budget**. Numbers written into partner code are discarded; no submitted code is ever executed.
4. **Watch it fight** — knockdown and get-up with invulnerability, perception of charged shots and channeling, arenas with data pits that block bodies but not shots or sight, and an AI that leaves the firing line and punishes openings. During the battle you can tap a cartridge to *request* it — your partner decides if and when to obey.
5. **Progress without power creep** — performance XP, 11 achievements, local Elo, cosmetics, match history with faithful replays, and a post-battle report (wasted energy, missed openings).

![Home screen](docs/screenshots/01-inicio.svg)
![Partner creation guide](docs/screenshots/02-criacao.svg)

## Play

- **In the browser:** https://rodrigobpl.github.io/arena-nexo/ — the full game runs client-side; partners and progress are stored locally in your browser (IndexedDB). No account needed.
- **Locally:** open `dist/index.html` in any modern browser. No build step, no dependencies.
- **With the server:** `node servidor/servidor.js` (Node 18+, zero dependencies), then open `http://localhost:8080`. Server mode adds token accounts with owner verification and server-side validation. Accounts and ownership checks are the only parts that need the server; battles run in the browser.
- **Controls:** on mobile, landscape + tap the cartridges. On desktop, keys `1/2/3` fire player 1 cartridges, `8/9/0` player 2.

## Project layout

| Path | What |
| --- | --- |
| `index.html` | Playable single-file build (GitHub Pages entry) |
| `src/` | Game source (engine, AI, renderer, animation, rules, UI) |
| `dist/index.html` | Same single-file build, ready to open |
| `servidor/` | Optional zero-dependency Node server |
| `testes/` | Automated tests and balance harnesses |
| `embutir/` | Embedded partner animation data |
| `construir.py` | Builds `dist/index.html` from `src/` |

## Tests

Node test suites live in `testes/` (`motor.test.js`, `animacao.test.js`, `v3.test.js`, `servidor.test.js`) plus balance/tournament harnesses. Browser and mobile smoke tests are Python scripts in the same folder.

## Roadmap (honest)

- [x] Partner creation/import, strategy programming, cartridges, arenas
- [x] Autonomous combat AI, progression, Elo, replays, battle reports
- [x] Optional server with token accounts and server-side validation
- [ ] Online multiplayer — **not in the game today**; battles are local (vs AI or same-device)
- [ ] Skeletal animation — partners use sprite/GIF states for now

## License

MIT — see [LICENSE](LICENSE). Arena NEXO is an original game; all characters and assets in this repository are original.

---

# Arena NEXO (Português)

**Seu parceiro digital. Sua estratégia. Batalhas autônomas.**

▶ **Jogue no navegador:** https://rodrigobpl.github.io/arena-nexo/

## A história por trás do NEXO

"Nexo" é a ligação entre uma pessoa e o parceiro digital que luta por ela.

A Arena NEXO nasceu de uma pergunta simples: e se o seu assistente de IA não fosse só uma janela de chat, mas um parceiro com rosto, estilo de luta e uma estratégia que você ensinou — e se esse parceiro pudesse entrar numa arena e batalhar sozinho contra os parceiros de outras pessoas?

É esse o jogo. Você é o **operador**. Você cria seu parceiro, decide como ele pensa numa luta, escolhe as habilidades dele e assiste ele executar sua estratégia em tempo real. Você não aperta botão desesperado. Você treina, ajusta e manda ele de volta mais esperto. Quando ele ganha, ganhou porque seu plano era melhor. Quando perde, o relatório pós-luta mostra exatamente onde sua estratégia vazou energia e perdeu aberturas.

É inspirado na dinâmica clássica de operador e parceiro dos jogos de batalha em rede — reinventada como um jogo original em que o parceiro pode ser a *sua* IA: traga um retrato, importe as animações, cole uma estratégia escrita com ajuda do seu assistente de IA favorito e materialize ele na arena.

## Como funciona

1. **Crie seu parceiro** — copie o guia de criação do jogo no seu assistente de IA (ou escreva você mesmo), cole o código do parceiro de volta, importe um retrato e 21 estados de animação (GIF por estado, sequência de PNG ou folha 6×9 + manifesto). Estados que faltam são aproximados dos parecidos, e o jogo avisa quais.
2. **Programe a estratégia** — regras condicionais (`quando` até 3 condições) mandam em ações como sair da linha de tiro, esperar e contra-atacar. Traços (impulsividade, paciência, mobilidade, risco) e prioridades (sobreviver, punir, pressionar, posicionar, economizar energia) mudam só os pesos de decisão — nunca vida, dano ou velocidade.
3. **Escolha os cartuchos de habilidade** — cada cartucho é um efeito autorizado com até 2 modificadores (potente, rápido, longo, eficiente, frequente, leve, lento). Toda vantagem tem uma troca, e os custos são calculados pelo catálogo dentro de um orçamento rígido de **13 pontos**. Números escritos no código do parceiro são descartados; nenhum código enviado é executado.
4. **Assista ele lutar** — derrubar e levantar com invulnerabilidade, percepção de tiros carregados e canalização, arenas com fossos de dados que bloqueiam corpos mas não tiros nem visão, e uma IA que sai da linha de tiro e pune aberturas. Durante a luta você pode tocar num cartucho pra *pedir* — seu parceiro decide se e quando obedece.
5. **Progressão sem vantagem de poder** — XP por desempenho, 11 conquistas, Elo local, cosméticos, histórico com replay fiel e relatório pós-luta (energia desperdiçada, aberturas perdidas).

## Como jogar

- **No navegador:** https://rodrigobpl.github.io/arena-nexo/ — o jogo inteiro roda no navegador; parceiros e progresso ficam salvos localmente (IndexedDB). Sem conta.
- **Local:** abra `dist/index.html` em qualquer navegador moderno. Sem build, sem dependências.
- **Com servidor:** `node servidor/servidor.js` (Node 18+, sem dependências) e abra `http://localhost:8080`. O modo servidor adiciona contas por token com verificação de dono e validação no servidor. Conta e verificação de dono são as únicas partes que precisam do servidor; as batalhas rodam no navegador.
- **Controles:** no celular, tela na horizontal e toque nos cartuchos. No computador, teclas `1/2/3` (jogador 1) e `8/9/0` (jogador 2).

## Roteiro (honesto)

- [x] Criação/importação de parceiro, estratégia, cartuchos, arenas
- [x] IA de combate autônoma, progressão, Elo, replays, relatórios
- [x] Servidor opcional com contas por token e validação no servidor
- [ ] Multiplayer online — **não existe no jogo hoje**; batalhas são locais (contra a IA ou no mesmo aparelho)
- [ ] Animação esquelética — por enquanto parceiros usam sprite/GIF

Licença MIT — veja [LICENSE](LICENSE). Arena NEXO é um jogo original; todos os personagens e assets deste repositório são originais.
