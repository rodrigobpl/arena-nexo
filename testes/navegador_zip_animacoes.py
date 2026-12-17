import asyncio, json, os, subprocess, time
from playwright.async_api import async_playwright
RAIZ='/home/claude/nexo-v3'; import sys; ZIP=sys.argv[1]
COD=json.loads(subprocess.check_output(["node","-e","var T=require('./testes/personagens_teste.js');console.log(JSON.stringify(T.codigo(T.SORA)))"],cwd=RAIZ).decode())
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
        ctx=await b.new_context(viewport={"width":844,"height":390},device_scale_factor=2,has_touch=True)
        pg=await ctx.new_page(); er=[]
        pg.on("pageerror",lambda e:er.append(str(e))); pg.on("console",lambda m:m.type=="error" and er.append(m.text))
        await pg.goto("file://"+RAIZ+"/dist/index.html"); await pg.wait_for_timeout(600)
        await pg.click("#b-criar"); await pg.click("#t-passo1 [data-ir=t-passo2]"); await pg.click("#t-passo2 [data-ir=t-passo3]")
        await pg.fill("#codigo",COD); await pg.wait_for_timeout(400)
        await pg.click("#b-materializar"); await pg.wait_for_timeout(3800); await pg.click("#b-salvar"); await pg.wait_for_timeout(1200)
        t0=time.time()
        await pg.set_input_files("#entrada-anim",ZIP)
        for i in range(120):
            await pg.wait_for_timeout(500)
            st=await pg.inner_text("#anim-status")
            if "21 de 21" in st or "Não consegui" in st: break
        print("tempo de importação: %.1fs"%(time.time()-t0)); print("status:",st)
        await pg.wait_for_timeout(800)
        await pg.screenshot(path="/tmp/vel/meu.png",full_page=True)
        # quadros normalizados de cada estado
        await pg.evaluate("""()=>{}""")
        img=await pg.evaluate("""async()=>{ const v=NexoApp.G.meu; const pac=await NexoAnimacao.deArmazenado(v.animacoes); const T=110, E=NexoAnimacao.ESTADOS;
          const c=document.createElement('canvas'); c.width=T*7; c.height=T*E.length; const g=c.getContext('2d'); g.fillStyle='#223'; g.fillRect(0,0,c.width,c.height);
          E.forEach((e,r)=>{ const cl=pac.clipes[e]; if(!cl) return; cl.quadros.slice(0,6).forEach((q,i)=>{ g.drawImage(q,(i+1)*T,r*T,T,T); }); g.fillStyle='#ff0'; g.font='11px sans-serif'; g.fillText(e,2,r*T+12);
            g.strokeStyle='rgba(0,255,0,.5)'; g.beginPath(); g.moveTo(T,r*T+T*pac.base); g.lineTo(7*T,r*T+T*pac.base); g.stroke(); });
          return c.toDataURL('image/png'); }""")
        import base64; open('/tmp/vel/estados.png','wb').write(base64.b64decode(img.split(',')[1]))
        await pg.click("#b-perfil-lutar"); await pg.wait_for_timeout(500); await pg.click(".adv >> nth=1"); await pg.click("#b-comecar"); await pg.wait_for_timeout(5500)
        for i in range(4):
            await pg.screenshot(path="/tmp/vel/luta%d.png"%i); await pg.wait_for_timeout(1300)
        print("erros:",er); await b.close()
asyncio.run(main())
