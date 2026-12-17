"""Sistema universal de animações no navegador:
1) cria Rubi pela tela de criação com 21 GIFs; 2) adiciona Brisa (folha+manifesto, arte olhando para a esquerda) pela página Meu parceiro;
3) luta com depuração e confere: quadro de impacto da espada aparece no MESMO passo em que o motor aplica o golpe."""
import asyncio, glob, json, os, subprocess, sys
from playwright.async_api import async_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GIFS = sorted(glob.glob(os.path.join(RAIZ, 'testes/assets/rubi/*.gif')))
BRISA = [os.path.join(RAIZ, 'testes/assets/brisa/folha.png'), os.path.join(RAIZ, 'testes/assets/brisa/animacoes.json')]
COD = json.loads(subprocess.check_output(["node", "-e", """
var T=require('./testes/personagens_teste.js');var r=JSON.parse(JSON.stringify(T.TORQUE));r.identidade.nome='Rubi';r.identidade.aparencia='Cavaleiro de armadura vermelha, elmo quadrado com crista dourada, visor laranja.';
r.aparencia_jogo.cores={primaria:'#9c1f2e',secundaria:'#d8d8e6',detalhe:'#ffd166',brilho:'#ff6a3d'};
var b=JSON.parse(JSON.stringify(T.SORA));b.identidade.nome='Brisa';b.aparencia_jogo.cores={primaria:'#1f8a70',secundaria:'#bff3e6',detalhe:'#ffe14d',brilho:'#7df9ff'};
console.log(JSON.stringify([T.codigo(r),T.codigo(b)]))"""], cwd=RAIZ).decode())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, has_touch=True)
        pg = await ctx.new_page(); er = []
        pg.on("pageerror", lambda e: er.append(str(e))); pg.on("console", lambda m: m.type == "error" and er.append(m.text))
        await pg.goto("file://" + RAIZ + "/dist/index.html"); await pg.wait_for_timeout(600)
        # 1) Rubi com GIFs
        await pg.click("#b-criar"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.fill("#codigo", COD[0]); await pg.wait_for_timeout(500)
        await pg.set_input_files("#entrada-arquivos", GIFS); await pg.wait_for_timeout(2500)
        print("Rubi:", (await pg.inner_text("#problemas")).replace("\n", " | "))
        await pg.screenshot(path="/tmp/a1.png", full_page=True)
        await pg.click("#b-materializar"); await pg.wait_for_timeout(4000)
        await pg.screenshot(path="/tmp/a2.png")
        await pg.click("#b-salvar"); await pg.wait_for_timeout(1500)
        print("Meu parceiro:", await pg.inner_text("#anim-status"))
        await pg.screenshot(path="/tmp/a3.png", full_page=True)
        # 2) Brisa: cria só com código e depois adiciona animações em Meu parceiro (folha + manifesto)
        await pg.click("#t-parceiro [data-ir=t-inicio]"); await pg.click("#b-criar2"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.fill("#codigo", COD[1]); await pg.wait_for_timeout(500)
        await pg.click("#b-materializar"); await pg.wait_for_timeout(3800); await pg.click("#b-salvar"); await pg.wait_for_timeout(1200)
        print("Brisa antes:", await pg.inner_text("#anim-status"))
        await pg.set_input_files("#entrada-anim", BRISA); await pg.wait_for_timeout(2500)
        print("Brisa depois:", await pg.inner_text("#anim-status"))
        olhava = await pg.evaluate("NexoApp.G.meu && NexoApp.G.meu.animacoes ? 'ok' : 'sem'")
        await pg.screenshot(path="/tmp/a4.png", full_page=True)
        # 3) luta Brisa x Rubi com verificação de sincronia
        await pg.click("#b-perfil-lutar"); await pg.click("[data-modo=assincrono]"); await pg.wait_for_timeout(500)
        await pg.click(".adv >> nth=0"); await pg.click("#b-comecar"); await pg.wait_for_timeout(1500)
        await pg.evaluate("""()=>{ const L=NexoApp.L; L.render.op.depurar=true; window.__sinc={ok:0,erro:0,det:[]}; let idx=L.luta.eventos.length;
          (function v(){ const L2=NexoApp.L; if(!L2||!L2.ativo) return; const ev=L2.luta.eventos;
            for(;idx<ev.length;idx++){ const e=ev[idx]; if(e.tipo==='corte' && e.n===undefined){ const l=L2.luta.lutadores[e.lado]; const est=NexoAnimacao.estadoDoLutador(l);
                const an=L2.render.animEst[e.lado]; const clip=NexoAnimacao.resolver(an.animador?an.animador.pacote:{clipes:{}}, 'SWORD_ATTACK').clipe;
                if(clip){ const r=an.animador.atualizar(l,0); const ok=r && r.atual.estado==='SWORD_ATTACK' && r.atual.i===clip.eventos.impacto; window.__sinc[ok?'ok':'erro']++; if(!ok) window.__sinc.det.push([r&&r.atual.estado,r&&r.atual.i,clip.eventos.impacto,l.estado,l.t]); } } }
            if(ev.length<idx) idx=ev.length; requestAnimationFrame(v); })(); }""")
        await pg.wait_for_timeout(3500)
        for i in range(8):
            await pg.screenshot(path="/tmp/b%02d.png" % i); await pg.wait_for_timeout(450)
        await pg.evaluate("NexoApp.L.vel=3")
        for i in range(40):
            await pg.wait_for_timeout(1000)
            if await pg.is_visible("#fim"): break
        print("sincronia espada (quadro de impacto no instante do golpe):", await pg.evaluate("window.__sinc"))
        print("fim:", await pg.inner_text("#fim-titulo"), "| erros:", er)
        await b.close()
asyncio.run(main())
