"""/smoke-check + /perf-profile em celular SIMULADO (Chrome): vários tamanhos de tela na horizontal, toque,
CPU desacelerada 4x (aprox. Android médio) e 6x (aparelho fraco). Mede FPS real do laço do jogo com o medidor embutido.
NÃO substitui o teste em aparelho real — ver docs/qa/qa-plan-v4.md.
Uso: python3 testes/smoke_celular.py [arquivo.html]"""
import asyncio, json, os, sys
from playwright.async_api import async_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARQ = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, "dist/index.html")
TELAS = [("Android pequeno", 740, 360, 3), ("iPhone 13/14", 844, 390, 3), ("Android grande", 915, 412, 2.6), ("Tablet", 1180, 820, 2)]
async def medir(pg, segundos):
    await pg.evaluate("NexoApp.PERF.tempos=[]"); await pg.wait_for_timeout(segundos * 1000)
    t = await pg.evaluate("NexoApp.PERF.tempos.slice()")
    t.sort(); med = sum(t) / len(t)
    return round(1000 / med), round(t[int(len(t) * 0.95)]), len(t)
async def main():
    res = []; falhas = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        for nome, w, h, dpr in TELAS:
            ctx = await b.new_context(viewport={"width": w, "height": h}, device_scale_factor=dpr, has_touch=True, is_mobile=True)
            await ctx.add_init_script("window.__vib=0; navigator.vibrate=function(){window.__vib++;return true};")
            pg = await ctx.new_page(); er = []
            pg.on("pageerror", lambda e: er.append(str(e)))
            await pg.goto("file://" + ARQ + "?fps=1"); await pg.wait_for_timeout(700); await pg.evaluate("localStorage.removeItem('nexo-qualidade')")
            await pg.evaluate("""()=>{ const R=NexoRivais.RIVAIS; NexoApp.comecarLuta({regs:[{id:'r0',parceiro:R[0],rival:true},{id:'r1',parceiro:R[3],rival:true}],humanos:[true,false],modo:'assincrono',meuLado:0,semente:11,arena:'fabrica_cinetica'}); }""")
            await pg.wait_for_timeout(4500)
            cdp = await ctx.new_cdp_session(pg)
            linha = {"tela": nome, "px": "%dx%d @%gx" % (w, h, dpr)}
            # alvos de toque: botões da luta e cartuchos com pelo menos 44 px
            alvos = await pg.evaluate("""()=>[...document.querySelectorAll('#t-luta .ctrl button, #cart0 button')].filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return [b.id||b.textContent.trim().slice(0,8), Math.round(r.width), Math.round(r.height)]})""")
            pequenos = [a for a in alvos if min(a[1], a[2]) < 44]
            # cartuchos dentro da tela
            fora = await pg.evaluate("""()=>[...document.querySelectorAll('#cart0 button')].filter(b=>{const r=b.getBoundingClientRect();return r.right>innerWidth||r.bottom>innerHeight||r.left<0}).length""")
            # toque real num cartucho chega ao motor
            antes = await pg.evaluate("NexoApp.L.luta.lutadores[0].est2.pedidos.feitos")
            await pg.tap("#cart0 button >> nth=0"); await pg.wait_for_timeout(300)
            depois = await pg.evaluate("NexoApp.L.luta.lutadores[0].est2.pedidos.feitos")
            linha["toque"] = "ok" if depois > antes else "FALHOU"
            await pg.evaluate("NexoApp.L.luta.lutadores.forEach(l=>{l.vida=1e6})")  # luta não acaba durante a medição
            for taxa in (1, 4, 6):
                await cdp.send("Emulation.setCPUThrottlingRate", {"rate": taxa})
                await pg.wait_for_timeout(6000 if taxa > 1 else 1000)   # tempo para a qualidade automática se ajustar
                fps, p95, n = await medir(pg, 4)
                q = await pg.evaluate("['leve','média','alta'][NexoApp.L.render.qualidade()]")
                linha["cpu%dx" % taxa] = "%d fps (p95 %d ms, qualidade %s)" % (fps, p95, q)
            await cdp.send("Emulation.setCPUThrottlingRate", {"rate": 1})
            linha["alvos<44px"] = pequenos; linha["cartuchos fora da tela"] = fora; linha["erros"] = er
            if pequenos or fora or er or depois <= antes: falhas += 1
            # retrato: deve pedir para girar
            linha["vibrações"] = await pg.evaluate("window.__vib")
            await pg.set_viewport_size({"width": h, "height": w}); await pg.wait_for_timeout(500)
            linha["retrato pede para girar"] = await pg.is_visible("#girar")
            t1 = await pg.evaluate("NexoApp.L.luta.t"); await pg.wait_for_timeout(1000); t2 = await pg.evaluate("NexoApp.L.luta.t")
            linha["retrato pausa"] = t1 == t2
            await pg.set_viewport_size({"width": w, "height": h}); await pg.wait_for_timeout(800)
            linha["volta ao deitar"] = (await pg.evaluate("NexoApp.L.luta.t")) > t2
            if not linha["retrato pausa"] or not linha["volta ao deitar"] or not linha["vibrações"]: falhas += 1
            await ctx.close(); res.append(linha)
        await b.close()
    for l in res: print(json.dumps(l, ensure_ascii=False))
    print("FALHAS:", falhas)
asyncio.run(main())
