"""v3 no navegador (celular horizontal, toque): núcleo digital com 4 destinos, Centro de treinamento com níveis,
XP/conquistas/Elo após a luta, Histórico e evolução (versões, cosméticos, ranking, replay) e luta em arena nova."""
import asyncio, json, os, subprocess
from playwright.async_api import async_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COD = json.loads(subprocess.check_output(["node", "-e", "var T=require('./testes/personagens_teste.js');console.log(JSON.stringify([T.codigo(T.SORA)]))"], cwd=RAIZ).decode())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 844, "height": 390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); er = []
        pg.on("pageerror", lambda e: er.append(str(e))); pg.on("console", lambda m: m.type == "error" and er.append(m.text))
        await pg.goto("file://" + RAIZ + "/dist/index.html"); await pg.wait_for_timeout(700)
        await pg.click("#b-criar"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.fill("#codigo", COD[0]); await pg.wait_for_timeout(500)
        await pg.click("#b-materializar"); await pg.wait_for_timeout(3800); await pg.click("#b-salvar"); await pg.wait_for_timeout(1000)
        await pg.click("#t-parceiro [data-ir=t-inicio]"); await pg.wait_for_timeout(900)
        print("núcleo:", (await pg.inner_text("#inicio-tem")).replace("\n", " | "))
        await pg.screenshot(path="/tmp/v3_hub.png", full_page=True)
        await pg.tap("#b-treino"); await pg.wait_for_timeout(700)
        niveis = await pg.eval_on_selector_all(".nivel", "e=>e.map(x=>x.textContent+(x.disabled?'[bloq]':''))")
        print("níveis antes:", niveis)
        await pg.screenshot(path="/tmp/v3_treino.png", full_page=True)
        venceu = False
        for tentativa in range(4):
            await pg.tap("#treino-lista .adv >> nth=%d" % tentativa); await pg.tap("#b-treino-comecar"); await pg.wait_for_timeout(1500)
            await pg.evaluate("NexoApp.L.vel=3")
            for i in range(60):
                await pg.wait_for_timeout(700)
                if await pg.is_visible("#fim"): break
            tit = await pg.inner_text("#fim-titulo"); ganho = await pg.inner_text("#fim-ganho")
            print("treino nv1 vs", tentativa, ":", tit, "|", ganho)
            if tentativa == 0: await pg.screenshot(path="/tmp/v3_fim.png")
            if tit == "VITÓRIA": venceu = True; break
            await pg.tap("#b-sair"); await pg.wait_for_timeout(600); await pg.tap("#b-treino"); await pg.wait_for_timeout(500)
        await pg.tap("#b-sair"); await pg.wait_for_timeout(800)
        await pg.tap("#b-treino"); await pg.wait_for_timeout(500)
        print("níveis depois:", await pg.eval_on_selector_all(".nivel", "e=>e.map(x=>x.textContent+(x.disabled?'[bloq]':''))"))
        await pg.click("#t-treino [data-ir=t-inicio]"); await pg.wait_for_timeout(500)
        await pg.tap("#b-evolucao"); await pg.wait_for_timeout(700)
        print("evolução:", (await pg.inner_text("#t-evolucao")).replace("\n", " | ")[:900])
        await pg.screenshot(path="/tmp/v3_evo.png", full_page=True)
        # cosmético disponível? ativa o primeiro liberado
        bt = await pg.query_selector("#evo-cosm button:not([disabled])")
        if bt: await bt.click(); await pg.wait_for_timeout(700); print("cosmético ativado:", await pg.evaluate("JSON.stringify(NexoApp.G.meu.progresso.cosmetico)"))
        # replay a partir do histórico
        await pg.click("#evo-hist .mini >> nth=0"); await pg.wait_for_timeout(1500)
        print("replay:", await pg.evaluate("NexoApp.L.cfg.rever"), "arena:", await pg.evaluate("NexoApp.L.arena"))
        # luta em arena nova (fábrica) pelo modo espectador, para conferir fossos
        await pg.evaluate("NexoApp.comecarLuta({regs:[NexoApp.G.meu,{id:'rival-x',parceiro:NexoRivais.RIVAIS[2],rival:true}],humanos:[false,false],modo:'espectador',arena:'fabrica_cinetica',semente:42})")
        await pg.wait_for_timeout(6000); await pg.screenshot(path="/tmp/v3_fabrica.png")
        await pg.evaluate("NexoApp.comecarLuta({regs:[NexoApp.G.meu,{id:'rival-y',parceiro:NexoRivais.RIVAIS[4],rival:true}],humanos:[false,false],modo:'espectador',arena:'jardim_de_dados',semente:7})")
        await pg.wait_for_timeout(6000); await pg.screenshot(path="/tmp/v3_jardim.png")
        print("erros JS:", er)
        await b.close()
asyncio.run(main())
