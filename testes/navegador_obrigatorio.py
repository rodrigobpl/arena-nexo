"""Teste obrigatório no navegador: importa Sora pela tela de criação (sem imagens), adiciona Torque por código,
luta no duelo assíncrono e captura quadros da batalha."""
import asyncio, json, subprocess
from playwright.async_api import async_playwright
COD = json.loads(subprocess.check_output(["node", "-e",
  "var T=require('./testes/personagens_teste.js');console.log(JSON.stringify([T.codigo(T.SORA),T.codigo(T.TORQUE)]))"]).decode())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width":844,"height":390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        pg = await ctx.new_page(); er=[]
        pg.on("pageerror", lambda e: er.append(str(e))); pg.on("console", lambda m: m.type=="error" and er.append(m.text))
        await pg.goto("file:///home/claude/nexo-ind/dist/index.html"); await pg.wait_for_timeout(600)
        await pg.click("#b-criar"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.fill("#codigo", COD[0]); await pg.wait_for_timeout(700)
        print("validação:", (await pg.inner_text("#problemas")).replace("\n"," | "))
        await pg.click("#b-materializar"); await pg.wait_for_timeout(4200); await pg.screenshot(path="/tmp/o1.png")
        await pg.click("#b-salvar"); await pg.wait_for_timeout(1500); await pg.screenshot(path="/tmp/o2.png", full_page=True)
        await pg.click("#b-perfil-lutar"); await pg.click("[data-modo=assincrono]"); await pg.wait_for_timeout(300)
        await pg.click("#escolha-extra .btn"); await pg.fill("#adv-codigo", COD[1]); await pg.wait_for_timeout(400)
        await pg.click("#b-adv-salvar"); await pg.wait_for_timeout(800)
        await pg.screenshot(path="/tmp/o3.png")
        await pg.click(".adv >> nth=0"); await pg.click("#b-comecar"); await pg.wait_for_timeout(3600)
        for i in range(10):
            await pg.screenshot(path="/tmp/q%02d.png" % i); await pg.wait_for_timeout(420)
        await pg.click("#cart0 .cartucho >> nth=2"); await pg.wait_for_timeout(300)
        for i in range(10, 16):
            await pg.screenshot(path="/tmp/q%02d.png" % i); await pg.wait_for_timeout(350)
        await pg.evaluate("NexoApp.L.vel=6")
        for i in range(40):
            await pg.wait_for_timeout(1000)
            if await pg.is_visible("#fim"): break
        await pg.screenshot(path="/tmp/o4.png")
        print("fim:", await pg.inner_text("#fim-titulo"), "| erros:", er)
        await b.close()
asyncio.run(main())
