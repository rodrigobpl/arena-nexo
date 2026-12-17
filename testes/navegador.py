"""Teste ponta a ponta no Chrome (Playwright): celular na horizontal."""
import asyncio, sys
from playwright.async_api import async_playwright
URL = "file:///home/claude/nexo-ind/dist/index.html"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox","--autoplay-policy=no-user-gesture-required"])
        ctx = await b.new_context(viewport={"width":844,"height":390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); erros=[]
        pg.on("pageerror", lambda e: erros.append("pageerror: "+str(e)))
        pg.on("console", lambda m: m.type=="error" and erros.append(m.text))
        await pg.goto(URL); await pg.wait_for_timeout(800)
        await pg.screenshot(path="/tmp/n0.png")
        await pg.click("#b-criar"); await pg.click("#b-copiar-guia"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.click("#b-exemplo"); await pg.wait_for_timeout(2500)
        await pg.screenshot(path="/tmp/n1.png", full_page=True)
        await pg.click("#b-materializar"); await pg.wait_for_timeout(4200)
        await pg.screenshot(path="/tmp/n2.png")
        await pg.click("#b-salvar"); await pg.wait_for_timeout(1200)
        await pg.screenshot(path="/tmp/n3.png", full_page=True)
        await pg.click("#b-perfil-lutar"); await pg.wait_for_timeout(600)
        await pg.click(".adv >> nth=2"); await pg.click("#b-comecar"); await pg.wait_for_timeout(4500)
        await pg.screenshot(path="/tmp/n4.png")
        await pg.click("#cart0 .cartucho >> nth=1"); await pg.wait_for_timeout(2500)
        await pg.screenshot(path="/tmp/n5.png")
        await pg.wait_for_timeout(3000); await pg.screenshot(path="/tmp/n6.png")
        # acelera até o fim
        await pg.evaluate("NexoApp.L.vel=8")
        for i in range(60):
            await pg.wait_for_timeout(1000)
            if await pg.is_visible("#fim"): break
        await pg.screenshot(path="/tmp/n7.png")
        print("fim visivel:", await pg.is_visible("#fim"), await pg.inner_text("#fim-titulo"))
        await pg.click("#b-relatorio"); await pg.wait_for_timeout(500)
        await pg.screenshot(path="/tmp/n8.png", full_page=True)
        await pg.click("#b-rel-revanche"); await pg.wait_for_timeout(4000)
        print("revanche ativa:", await pg.evaluate("NexoApp.L.ativo && NexoApp.L.luta.t>0"))
        print("ERROS:", erros)
        await b.close()
asyncio.run(main())
