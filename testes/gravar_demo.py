"""Grava a demonstração: Rubi (21 GIFs importados) x Nova (código v3: traços, regras compostas, cartuchos com modificadores)
na arena Jardim de Dados. Luta real e determinística (semente 128 + 3 toques do jogador em cartuchos), capturada passo a passo."""
import asyncio, glob, json, os, subprocess, sys
from playwright.async_api import async_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = sys.argv[1] if len(sys.argv) > 1 else '/tmp/demo_quadros'
os.makedirs(SAIDA, exist_ok=True)
GIFS = sorted(glob.glob(os.path.join(RAIZ, 'testes/assets/rubi/*.gif')))
COD = json.loads(subprocess.check_output(["node", "-e", """
var T=require('./testes/personagens_teste.js'),PV=require('./testes/personagens_v3.js');var r=JSON.parse(JSON.stringify(T.TORQUE));r.identidade.nome='Rubi';
console.log(JSON.stringify([T.codigo(r),PV.codigo(PV.NOVA)]))"""], cwd=RAIZ).decode())
ROT = [{"t": 300, "lado": 0, "slot": 0}, {"t": 900, "lado": 0, "slot": 2}, {"t": 1260, "lado": 0, "slot": 1}]
async def criar(pg, cod, arquivos=None):
    await pg.click("#b-criar2" if await pg.is_visible("#b-criar2") else "#b-criar")
    await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
    await pg.fill("#codigo", cod); await pg.wait_for_timeout(500)
    if arquivos: await pg.set_input_files("#entrada-arquivos", arquivos); await pg.wait_for_timeout(2500)
    await pg.click("#b-materializar"); await pg.wait_for_timeout(3800); await pg.click("#b-salvar"); await pg.wait_for_timeout(1200)
    await pg.click("#t-parceiro [data-ir=t-inicio]"); await pg.wait_for_timeout(400)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        ctx = await b.new_context(viewport={"width": 960, "height": 540}, device_scale_factor=2, has_touch=True)
        pg = await ctx.new_page(); er = []
        pg.on("pageerror", lambda e: er.append(str(e)))
        await pg.goto("file://" + RAIZ + "/dist/index.html"); await pg.wait_for_timeout(600)
        await criar(pg, COD[1]); await criar(pg, COD[0], GIFS)
        await pg.evaluate("""(rot)=>{ window.__t = performance.now(); const orig = performance.now.bind(performance); performance.now = () => window.__t;
          const G = NexoApp.G, rubi = G.meus.find(m=>m.parceiro.identidade.nome==='Rubi'), nova = G.meus.find(m=>m.parceiro.identidade.nome==='Nova');
          NexoApp.comecarLuta({ regs:[rubi, nova], humanos:[true,false], modo:'assincrono', meuLado:0, semente:128, arena:'jardim_de_dados', roteiro: rot }); }""", ROT)
        for _ in range(100):
            await pg.wait_for_timeout(30)
            if await pg.evaluate("!!(NexoApp.L && NexoApp.L.render)"): break
        await pg.evaluate("NexoApp.L.ativo=false")
        print("início em quadro", await pg.evaluate("NexoApp.L.luta.quadro"))
        n = 0; fim = 0
        while True:
            acabou = await pg.evaluate("()=>{ window.__t += 1000/30; return NexoApp.quadroDemo(2); }")
            await pg.screenshot(path=os.path.join(SAIDA, "q%05d.jpg" % n), type="jpeg", quality=82); n += 1
            if acabou: fim += 1
            if fim > 110 or n > 2400: break
        info = await pg.evaluate("()=>{const l=NexoApp.L.luta;return {t:l.fim.t,v:l.fim.vencedor,est:l.lutadores.map(x=>({nome:x.nome,esq:x.est2.esquivasOk,bloq:x.est2.bloqueios,contra:x.est2.contraAtaques,quedas:x.est2.quedas,habs:x.est2.habUsos,pedidos:x.est2.pedidos,cob:+x.est2.tempoCobertura.toFixed(1)}))}}")
        print("quadros:", n, "| luta:", json.dumps(info, ensure_ascii=False), "| erros:", er)
        await b.close()
asyncio.run(main())
