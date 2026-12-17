"""Gera assets de TESTE para o importador universal (não são arte final do NEXO):
 - testes/assets/rubi/*.gif : um GIF por estado (21 estados), personagem olhando para a DIREITA
 - testes/assets/brisa/folha.png + animacoes.json : folha com manifesto, personagem olhando para a ESQUERDA
Desenho em PIL com esqueleto simples; cada estado tem quadros e durações próprios."""
import math, json, os
from PIL import Image, ImageDraw
AQUI = os.path.dirname(os.path.abspath(__file__))

def pose(est, f, n):
    t = f / max(1, n)
    p = dict(cx=0.0, lean=0.0, crouch=0.0, th1=0.25, sh1=-0.3, th2=-0.2, sh2=-0.2, ar1=0.5, fa1=1.0, ar2=-0.2, fa2=0.8, weapon='sword', glow=0.0, flat=0.0)
    s = math.sin(t * 2 * math.pi)
    if est in ('WALK', 'RETREAT'):
        k = -1 if est == 'RETREAT' else 1
        p.update(th1=0.45 * s, th2=-0.45 * s, sh1=-0.6 * max(0, math.cos(t * 2 * math.pi)), sh2=-0.6 * max(0, -math.cos(t * 2 * math.pi)), ar2=-0.4 * s, lean=0.05 * k, crouch=0.02 * abs(math.cos(2 * t * 2 * math.pi)))
    elif est in ('RUN', 'DASH'):
        p.update(th1=0.9 * s, th2=-0.9 * s, sh1=-1.4 * max(0, math.cos(t * 2 * math.pi)), sh2=-1.4 * max(0, -math.cos(t * 2 * math.pi)), ar2=-0.9 * s, fa2=1.4, lean=0.3, crouch=0.04)
    elif est == 'IDLE':
        p.update(crouch=0.02 + 0.015 * s)
    elif est == 'DODGE':
        p.update(lean=0.6, th1=1.0, sh1=-1.3, th2=-0.8, sh2=-1.0, crouch=0.12, cx=-0.25 * math.sin(t * math.pi))
    elif est == 'TURN':
        p.update(flat=math.sin(t * math.pi))
    elif est in ('GUARD', 'PARRY'):
        p.update(ar1=1.3, fa1=-0.5, weapon='shield', lean=-0.05, glow=0.5 if est == 'PARRY' else 0)
    elif est == 'SWORD_ATTACK':
        if f < n // 2: p.update(ar1=-2.3 * (f + 1) / (n // 2), fa1=-0.4, lean=-0.15, crouch=0.06)
        else: p.update(ar1=1.2 + 0.4 * (f - n // 2), fa1=0.0, lean=0.35, th1=0.7, th2=-0.6, crouch=0.05)
    elif est == 'CANNON_CHARGE':
        p.update(ar1=1.5, fa1=0.0, weapon='cannon', glow=t)
    elif est == 'CANNON_FIRE':
        p.update(ar1=1.5 - 0.3 * t, fa1=-0.2 * (1 - t), weapon='cannon', glow=1 - t, lean=-0.1 * (1 - t))
    elif est.startswith('SPECIAL'):
        g = {'SPECIAL_START': t, 'SPECIAL_ACTIVE': 1, 'SPECIAL_RECOVERY': 1 - t}[est]
        p.update(ar1=-2.8 * g + 0.5 * (1 - g), fa1=0.1, ar2=-2.5 * g, weapon='none', glow=g)
    elif est == 'HIT':
        p.update(lean=-0.4 * (1 - t), ar2=-1.0, ar1=-0.5)
    elif est == 'KNOCKBACK':
        p.update(lean=-0.6 * (1 - t * 0.5), cx=-0.2 * t, ar2=-1.4, ar1=-0.8, th1=-0.3, th2=0.3)
    elif est in ('FALL', 'DEFEAT'):
        p.update(flat=0.0, lean=-1.45 * min(1, t * 1.3), crouch=0.25 * min(1, t * 1.3), ar1=-0.6, ar2=-1.2)
    elif est == 'GET_UP':
        p.update(lean=-1.45 * (1 - t), crouch=0.25 * (1 - t))
    elif est == 'VICTORY':
        p.update(ar1=-2.9, fa1=-0.2, crouch=0.03 * abs(s))
    return p

def desenhar(est, f, n, S, cores, estilo):
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    p = pose(est, f, n); H = S * 0.78; ox = S / 2 + p['cx'] * S; base = S * 0.95
    hipY = base - H * (0.48 - p['crouch'])
    def rot(x, y, ang, cx, cy):
        dx, dy = x - cx, y - cy; c, s_ = math.cos(ang), math.sin(ang)
        return (cx + dx * c - dy * s_, cy + dx * s_ + dy * c)
    lean = p['lean']; L = lambda x, y: rot(x, y, lean, ox, hipY)
    w = max(3, int(S * (0.09 if estilo == 'pesado' else 0.065)))
    def membro(x, y, a1, l1, a2, l2, cor, larg):
        k = (x + math.sin(a1) * l1, y + math.cos(a1) * l1); e = (k[0] + math.sin(a1 + a2) * l2, k[1] + math.cos(a1 + a2) * l2)
        d.line([L(x, y), L(*k), L(*e)], fill='#0a0a14', width=larg + 4, joint='curve'); d.line([L(x, y), L(*k), L(*e)], fill=cor, width=larg, joint='curve'); return e, a1 + a2
    membro(ox - 3, hipY, p['th2'], H * 0.23, p['sh2'], H * 0.24, cores['escuro'], w)
    membro(ox - 4, hipY - H * 0.3, p['ar2'], H * 0.17, p['fa2'], H * 0.15, cores['escuro'], w - 1)
    tw = H * (0.28 if estilo == 'pesado' else 0.18)
    corpo = [L(ox - tw / 2, hipY), L(ox + tw / 2, hipY), L(ox + tw * 0.6, hipY - H * 0.31), L(ox - tw * 0.55, hipY - H * 0.31)]
    d.polygon(corpo, fill=cores['corpo'], outline='#0a0a14')
    d.line([L(ox - tw * 0.3, hipY - H * 0.2), L(ox + tw * 0.4, hipY - H * 0.2)], fill=cores['detalhe'], width=3)
    membro(ox + 3, hipY, p['th1'], H * 0.23, p['sh1'], H * 0.24, cores['claro'], w)
    hx, hy = L(ox + 2, hipY - H * 0.42); r = H * (0.1 if estilo == 'pesado' else 0.085)
    if estilo == 'pesado':
        d.rectangle([hx - r, hy - r, hx + r, hy + r], fill=cores['corpo'], outline='#0a0a14', width=2)
        d.polygon([(hx - r * 0.4, hy - r), (hx, hy - r * 2.2), (hx + r * 0.6, hy - r)], fill=cores['detalhe'])
        d.rectangle([hx, hy - r * 0.3, hx + r * 0.9, hy + r * 0.1], fill=cores['brilho'])
    else:
        d.ellipse([hx - r, hy - r, hx + r, hy + r], fill='#f0c8a0', outline='#0a0a14', width=2)
        d.polygon([(hx - r * 1.2, hy - r * 0.2), (hx - r * 0.2, hy - r * 1.4), (hx + r * 1.1, hy - r * 0.8), (hx + r * 0.4, hy - r * 0.3), (hx - r * 2.4, hy + r * 1.8)], fill=cores['cabelo'], outline='#0a0a14')
        d.ellipse([hx + r * 0.3, hy - r * 0.3, hx + r * 0.65, hy + r * 0.05], fill=cores['brilho'])
    e, ang = membro(ox + 4, hipY - H * 0.3, p['ar1'], H * 0.17, p['fa1'], H * 0.15, cores['claro'], w - 1)
    if p['weapon'] == 'sword':
        tip = (e[0] + math.sin(ang) * H * 0.4, e[1] + math.cos(ang) * H * 0.4); d.line([L(*e), L(*tip)], fill=cores['brilho'], width=4)
    elif p['weapon'] == 'shield':
        cx_, cy_ = L(e[0] + 6, e[1]); d.ellipse([cx_ - H * 0.12, cy_ - H * 0.22, cx_ + H * 0.12, cy_ + H * 0.22], outline=cores['brilho'], width=3)
    elif p['weapon'] == 'cannon':
        tip = (e[0] + math.sin(ang) * H * 0.14, e[1] + math.cos(ang) * H * 0.14); d.line([L(*e), L(*tip)], fill='#556', width=w + 3)
    if p['glow'] > 0:
        gx, gy = L(*e); rr = 3 + p['glow'] * H * 0.08; d.ellipse([gx - rr, gy - rr, gx + rr, gy + rr], fill=cores['brilho'])
    if p['flat'] > 0:  # virada: estreita no meio
        im = im.resize((max(2, int(S * (1 - 0.8 * p['flat']))), S)).resize((S, S)) if False else im
    return im

ESTADOS = ['IDLE','WALK','RUN','RETREAT','DASH','DODGE','TURN','GUARD','PARRY','SWORD_ATTACK','CANNON_CHARGE','CANNON_FIRE','SPECIAL_START','SPECIAL_ACTIVE','SPECIAL_RECOVERY','HIT','KNOCKBACK','FALL','GET_UP','VICTORY','DEFEAT']
QUADROS = dict(IDLE=6, WALK=8, RUN=6, RETREAT=8, DASH=4, DODGE=5, TURN=3, GUARD=4, PARRY=3, SWORD_ATTACK=8, CANNON_CHARGE=5, CANNON_FIRE=4, SPECIAL_START=5, SPECIAL_ACTIVE=4, SPECIAL_RECOVERY=4, HIT=3, KNOCKBACK=4, FALL=5, GET_UP=5, VICTORY=6, DEFEAT=5)

def rubi():
    pasta = os.path.join(AQUI, 'assets', 'rubi'); os.makedirs(pasta, exist_ok=True)
    cores = dict(corpo='#9c1f2e', claro='#d8d8e6', escuro='#5a1018', detalhe='#ffd166', brilho='#ff6a3d', cabelo='#222')
    for e in ESTADOS:
        n = QUADROS[e]; fr = [desenhar(e, i, n, 120, cores, 'pesado') for i in range(n)]
        dur = [140 if e in ('IDLE', 'VICTORY') else 80] * n
        # GIF com transparência: converte para paleta preservando alfa
        pal = [im.convert('RGBA') for im in fr]
        pal[0].save(os.path.join(pasta, e.lower() + '.gif'), save_all=True, append_images=pal[1:], duration=dur, loop=0, disposal=2, transparency=0, optimize=False)
    return pasta

def brisa():
    pasta = os.path.join(AQUI, 'assets', 'brisa'); os.makedirs(pasta, exist_ok=True)
    cores = dict(corpo='#1f8a70', claro='#bff3e6', escuro='#0f4a3c', detalhe='#ffe14d', brilho='#7df9ff', cabelo='#7df9ff')
    escolhidos = ['IDLE', 'WALK', 'RUN', 'DODGE', 'GUARD', 'SWORD_ATTACK', 'CANNON_CHARGE', 'CANNON_FIRE', 'SPECIAL_START', 'HIT', 'FALL', 'VICTORY', 'DEFEAT']
    Q = 100; maxn = max(QUADROS[e] for e in escolhidos)
    folha = Image.new('RGBA', (Q * maxn, Q * len(escolhidos)), (0, 0, 0, 0)); man = {'quadro': {'largura': Q, 'altura': Q}, 'folha': 'folha.png', 'olha': 'esquerda', 'estados': {}}
    for li, e in enumerate(escolhidos):
        n = QUADROS[e]
        for i in range(n):
            im = desenhar(e, i, n, Q, cores, 'leve').transpose(Image.FLIP_LEFT_RIGHT)  # arte olhando para a esquerda
            folha.paste(im, (i * Q, li * Q))
        man['estados'][e] = {'linha': li, 'quadros': n, 'duracao': 90, **({'eventos': {'impacto': n // 2}} if e == 'SWORD_ATTACK' else {})}
    folha.save(os.path.join(pasta, 'folha.png')); json.dump(man, open(os.path.join(pasta, 'animacoes.json'), 'w'), indent=1)
    return pasta

if __name__ == '__main__':
    print(rubi()); print(brisa())
