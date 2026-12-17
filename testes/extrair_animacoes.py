"""Converte um ZIP/GIFs de animações no pacote normalizado do NEXO (o mesmo que o jogo salva) e grava em JSON.
Uso: python3 testes/extrair_animacoes.py <arquivo.zip> <saida/animacoes.json>"""
import asyncio, json, os, subprocess, sys
from playwright.async_api import async_playwright
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
async def main(zipf, saida):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
        pg = await (await b.new_context()).new_page()
        await pg.goto("file://" + RAIZ + "/dist/index.html"); await pg.wait_for_timeout(500)
        inp = await pg.evaluate_handle("()=>{const i=document.createElement('input');i.type='file';i.id='x';document.body.appendChild(i);return i;}")
        await pg.set_input_files("#x", zipf)
        js = await pg.evaluate("""async()=>{ const f=document.getElementById('x').files[0];
          const r=await NexoPacote.lerPacote(f); const anim=r.arquivos.filter(a=>/\\.(gif|png|webp|json)$/i.test(a.name));
          const imp=await NexoAnimacao.importarArquivos(anim); const pac=NexoAnimacao.montarPacote(imp.brutos,{origem:'importado',olha:imp.olha});
          const cob=NexoAnimacao.cobertura(pac); return {arm: NexoAnimacao.paraArmazenar(pac), cob, avisos: pac.avisos}; }""")
        json.dump(js["arm"], open(saida, "w"))
        print("estados próprios:", len(js["cob"]["proprios"]), "| avisos:", js["avisos"], "| tamanho: %.1f MB" % (os.path.getsize(saida) / 1e6))
        await b.close()
asyncio.run(main(sys.argv[1], sys.argv[2]))
