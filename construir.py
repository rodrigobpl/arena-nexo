#!/usr/bin/env python3
"""Gera dist/index.html (arquivo único, abre direto no navegador) a partir de src/."""
import pathlib
raiz = pathlib.Path(__file__).parent
ORDEM = ["gif.js", "aparencia.js", "regras.js", "arena.js", "ia.js", "motor.js", "rivais.js", "relatorio.js", "progresso.js",
         "nexo-guia.js", "nexo-importador.js", "nexo-imagens.js", "nexo-pacote.js", "nexo-materializacao.js",
         "animacao.js", "avatar.js", "render.js", "som.js", "armazenamento.js", "demo-teste.js", "app.js"]
html = (raiz / "src/app.html").read_text(encoding="utf-8")
scripts = "\n".join(f"<script>\n/* {n} */\n{(raiz / 'src' / n).read_text(encoding='utf-8')}\n</script>" for n in ORDEM)
# --embutir: parceiros prontos (embutir/<nome>/codigo.txt + animacoes.json opcional), instalados na 1ª abertura
import json, sys
embutidos = []
if "--embutir" in sys.argv:
    for d in sorted((raiz / "embutir").glob("*/")):
        cod = d / "codigo.txt"
        if not cod.exists():
            print("AVISO: embutir/%s sem codigo.txt — parceiro ignorado (falta o código do parceiro)" % d.name); continue
        an = d / "animacoes.json"
        embutidos.append({"chave": d.name + "-" + str(int(cod.stat().st_mtime)), "nome": d.name, "codigo": cod.read_text(encoding="utf-8"),
                          "animacoes": json.loads(an.read_text(encoding="utf-8")) if an.exists() else None})
        print("embutido:", d.name, "(com animações)" if an.exists() else "(sem animações)")
if embutidos:
    scripts = "<script>window.NEXO_EMBUTIDOS = " + json.dumps(embutidos, ensure_ascii=False).replace("</", "<\\/") + ";</script>\n" + scripts
(raiz / "dist").mkdir(exist_ok=True)
html = html.replace("<!--SCRIPTS-->", scripts)
saida = raiz / ("dist/NEXO-com-parceiros.html" if embutidos else "dist/index.html")
saida.write_text(html, encoding="utf-8")
print(saida.relative_to(raiz), saida.stat().st_size, "bytes")
