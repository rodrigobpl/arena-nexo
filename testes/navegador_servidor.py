"""Dois jogadores no modo servidor: A cria e atualiza; B luta contra A no duelo assíncrono. Também testa espectador e ao vivo local."""
import asyncio, subprocess, time, os
from playwright.async_api import async_playwright
PORTA = "8765"
async def criar_exemplo(pg):
    await pg.click("#b-criar"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
    await pg.click("#b-exemplo"); await pg.wait_for_timeout(2000)
    await pg.click("#b-materializar"); await pg.wait_for_timeout(3800); await pg.click("#b-salvar"); await pg.wait_for_timeout(1200)
async def main():
    env = dict(os.environ, PORTA=PORTA, DADOS="/tmp/nexo-e2e.json")
    if os.path.exists("/tmp/nexo-e2e.json"): os.remove("/tmp/nexo-e2e.json")
    srv = subprocess.Popen(["node", "servidor/servidor.js"], env=env); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
            erros = []
            A = await (await b.new_context(viewport={"width":844,"height":390}, has_touch=True)).new_page()
            B = await (await b.new_context(viewport={"width":844,"height":390}, has_touch=True)).new_page()
            for pg in (A, B):
                pg.on("pageerror", lambda e: erros.append(str(e)))
                pg.on("console", lambda m: m.type == "error" and erros.append(m.text))
            await A.goto("http://localhost:" + PORTA); await A.wait_for_timeout(800)
            print("A modo:", await A.inner_text("#aviso-modo"))
            await criar_exemplo(A)
            print("A salvou:", await A.inner_text("#perfil-nome"))
            # A atualiza com código alterado (estratégia agressiva)
            await A.click("#b-atualizar")
            cod = await A.evaluate("NexoDemo.CODIGO.replace('\"estilo\": \"estrategico\"','\"estilo\": \"agressivo\"')")
            await A.fill("#codigo", cod); await A.wait_for_timeout(600)
            await A.click("#b-materializar"); await A.wait_for_timeout(3800); await A.click("#b-salvar"); await A.wait_for_timeout(1200)
            print("A após atualizar:", await A.inner_text("#perfil-chips"), "|", (await A.inner_text("#perfil-estrategia")).split("\n")[0])
            # B entra, vê A no assíncrono e luta
            await B.goto("http://localhost:" + PORTA); await B.wait_for_timeout(800)
            await criar_exemplo(B)
            await B.evaluate("document.querySelector('#b-perfil-lutar').click()"); await B.wait_for_timeout(400)
            await B.click("[data-modo=assincrono]"); await B.wait_for_timeout(600)
            nomes = await B.eval_on_selector_all(".adv b", "els=>els.map(e=>e.textContent)")
            print("B vê no assíncrono:", nomes)
            await B.click(".adv >> nth=0"); await B.click("#b-comecar"); await B.wait_for_timeout(1500)
            await B.evaluate("NexoApp.L.vel=10")
            for i in range(40):
                await B.wait_for_timeout(1000)
                if await B.is_visible("#fim"): break
            print("B luta assíncrona terminou:", await B.inner_text("#fim-titulo"))
            # B tenta editar o parceiro de A pela API -> 403
            r = await B.evaluate("""async()=>{const l=await (await fetch('/api/parceiros')).json();const a=l.parceiros.find(x=>x.dono!==localStorage.getItem('nexo_conta'));
              const t=localStorage.getItem('nexo_token');const r=await fetch('/api/parceiros/'+a.id,{method:'PUT',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:JSON.stringify({parceiro:a.parceiro,imagens:{}})});return r.status}""")
            print("B editando parceiro de A:", r)
            # espectador
            await B.click("#b-sair"); await B.wait_for_timeout(300)
            await B.evaluate("document.querySelector('[data-ir=t-inicio]').click()")
            await B.click("#b-espectador-inicio"); await B.wait_for_timeout(500)
            await B.click(".adv >> nth=2"); await B.click(".adv >> nth=5"); await B.click("#b-comecar"); await B.wait_for_timeout(5000)
            print("espectador: cartuchos ocultos", await B.is_hidden("#cart0"), await B.is_hidden("#cart1"))
            await B.screenshot(path="/tmp/esp.png")
            await B.click("#b-sair-luta"); await B.wait_for_timeout(300)
            # ao vivo local
            await B.evaluate("document.querySelector('#b-perfil-lutar').click()"); await B.wait_for_timeout(300)
            await B.click("[data-modo=local]"); await B.wait_for_timeout(400)
            await B.click(".adv >> nth=1"); await B.click("#b-comecar"); await B.wait_for_timeout(4200)
            await B.click("#cart1 .cartucho >> nth=0"); await B.click("#cart0 .cartucho >> nth=2"); await B.wait_for_timeout(1500)
            ped = await B.evaluate("NexoApp.L.luta.lutadores.map(l=>l.est2.pedidos)")
            print("ao vivo, pedidos dos dois jogadores:", ped)
            await B.screenshot(path="/tmp/aovivo.png")
            print("ERROS:", erros)
            await b.close()
    finally:
        srv.terminate()
asyncio.run(main())
