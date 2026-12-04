#!/usr/bin/env python3
"""Generuje jasny motyw: z ciemnych reguł CSS w public/index.html tworzy blok `:root[data-theme="light"] ...`
Uruchom: python3 tools/mklight.py  (wstawia/aktualizuje <style id="lm"> w index.html)"""
import re,sys,io
P='/home/claude/squad/public/index.html'
INK='14,16,24'
def parse_color(v):
    v=v.strip().lower()
    if v=='white':return (255,255,255,1.0)
    if v=='black':return (0,0,0,1.0)
    m=re.fullmatch(r'#([0-9a-f]{3,8})',v)
    if m:
        h=m.group(1)
        if len(h)in(3,4):h=''.join(c*2 for c in h)
        r,g,b=int(h[0:2],16),int(h[2:4],16),int(h[4:6],16);a=int(h[6:8],16)/255 if len(h)==8 else 1.0
        return (r,g,b,a)
    m=re.fullmatch(r'rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)',v)
    if m:
        a=m.group(4);a=1.0 if a is None else (float(a[:-1])/100 if a.endswith('%') else float(a))
        return (float(m.group(1)),float(m.group(2)),float(m.group(3)),a)
    return None
def lum(c):return c[0]*.299+c[1]*.587+c[2]*.114
def sat(c):return max(c[:3])-min(c[:3])
def fmt(a):
    s=('%.3f'%a).rstrip('0').rstrip('.');return s if s else '0'
COLRE=re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|\bwhite\b|\bblack\b')
def split_top(s,sep):
    out=[];d=0;q=None;cur=''
    for ch in s:
        if q:
            cur+=ch
            if ch==q:q=None
            continue
        if ch in'"\'':q=ch;cur+=ch;continue
        if ch=='(':d+=1
        elif ch==')':d-=1
        if ch==sep and d==0:out.append(cur);cur=''
        else:cur+=ch
    if cur.strip():out.append(cur)
    return out
# ---- mapowania
def map_bg(c):
    r,g,b,a=c
    if sat((r,g,b,a))>40:return None
    l=lum(c)
    if a<.06 and l>200:return 'rgba(%s,.035)'%INK
    if a<.5 and l>200:return 'rgba(%s,%s)'%(INK,fmt(min(.09,a*.8)))
    if a<.5 and l<12:return None            # przyciemnienia/scrimy zostają
    if .25<=a<.75 and l<90:return '#eceef3'   # szklane przyciski
    if a>=.75 and l<8 and a<.95:return 'rgba(255,255,255,%s)'%fmt(min(.9,a))  # dolny pasek
    if a>=.9:
        if l>235:return 'INK'                  # biały przycisk -> czarny
        if l<8:return '#f2f3f7'
        if l<36:return '#ffffff'
        if l<75:return '#e9ebf1'
    return None
def map_fg(c,inbtn):
    r,g,b,a=c
    if sat(c)>45:return None
    l=lum(c)
    if l>235 and a>=.95:return '#0e1016'
    if l>200 and a<.95:return 'rgba(%s,%s)'%(INK,fmt(min(1,a*1.05)))
    if l>170 and a>=.95:return '#4a5062'
    if l>200:return '#0e1016'
    return None
def map_border(c):
    r,g,b,a=c
    if sat(c)>40:return None
    if lum(c)>200 and a<.95:return 'rgba(20,30,60,%s)'%fmt(min(.16,a*1.1))
    if lum(c)>200:return '#dfe2ea'
    if lum(c)<40 and a>=.9:return '#e2e5ec'
    return None
def map_shadow(v):
    def rep(m):
        c=parse_color(m.group(0))
        if not c:return m.group(0)
        if sat(c)>40:return m.group(0)
        if lum(c)<40 and c[3]>=.25:return 'rgba(20,30,60,%s)'%fmt(c[3]*.3)
        if lum(c)>200 and c[3]<.95:return 'rgba(20,30,60,%s)'%fmt(c[3]*.5)
        return m.group(0)
    return COLRE.sub(rep,v)
def grad_neutral(v):
    cs=[parse_color(x) for x in COLRE.findall(v)];cs=[c for c in cs if c]
    return cs and all(sat(c)<=40 for c in cs)
def map_grad(v):
    def rep(m):
        c=parse_color(m.group(0))
        if not c or sat(c)>40:return m.group(0)
        mb=map_bg(c)
        if mb=='INK':return '#0e1016'
        if mb:return mb
        return m.group(0)
    return COLRE.sub(rep,v)
BGP={'background','background-color'}
def process_decls(decls):
    """zwraca listę zmienionych deklaracji + info (saturated bg?)"""
    out=[];info={'colbg':False,'whitebg':False,'radius':0,'hasbg':False}
    items=[]
    for d in split_top(decls,';'):
        if ':' not in d:continue
        k,v=d.split(':',1);k=k.strip().lower();v=v.strip();items.append((k,v))
    for k,v in items:
        imp=''
        vv=v
        if vv.endswith('!important'):imp=' !important';vv=vv[:-10].strip()
        if k in BGP:
            if re.search(r'var\(--(acc|g1|g2|g3|c1|c2)',vv):info['colbg']=True
            if 'gradient' in vv or 'url(' in vv:
                cs=[parse_color(x) for x in COLRE.findall(vv)];cs=[c for c in cs if c]
                if any(sat(c)>40 for c in cs) or 'url(' in vv:info['colbg']=True
            else:
                c=parse_color(vv)
                if c:
                    if sat(c)>40 and c[3]>.5:info['colbg']=True
                    if c[3]>=.9 and lum(c)>235 and sat(c)<10:info['whitebg']=True
        if k=='border-radius':
            m=re.match(r'([\d.]+)px',vv)
            if m:info['radius']=float(m.group(1))
            if vv.startswith('50%') or (m and float(m.group(1))>=99):info['round']=True
    return items,info
def css_blocks(css):
    """tokenizuje na (prelude, body, depth) – płasko, z zachowaniem @media"""
    i=0;n=len(css);res=[]
    def scan(i,stack):
        buf=''
        while i<n:
            ch=css[i]
            if css.startswith('/*',i):
                j=css.find('*/',i+2);i=(j+2) if j>=0 else n;continue
            if ch in'"\'':
                j=i+1
                while j<n and css[j]!=ch:
                    if css[j]=='\\':j+=1
                    j+=1
                buf+=css[i:j+1];i=j+1;continue
            if css.startswith('url(',i) and css[i+4] not in '"\'':
                j=css.find(')',i);buf+=css[i:j+1];i=j+1;continue
            if ch=='{':
                prelude=buf.strip();buf=''
                if prelude.startswith('@media') or prelude.startswith('@supports'):
                    res.append(('open',prelude));i=scan(i+1,stack+[prelude]);res.append(('close',None));continue
                # zwykła reguła lub keyframes/font-face
                depth=1;j=i+1;q=None
                while j<n and depth:
                    c=css[j]
                    if css.startswith('url(',j) and css[j+4] not in '"\'':
                        k=css.find(')',j);j=k+1;continue
                    if c in'"\'':
                        k=j+1
                        while k<n and css[k]!=c:
                            if css[k]=='\\':k+=1
                            k+=1
                        j=k+1;continue
                    if c=='{':depth+=1
                    elif c=='}':depth-=1
                    j+=1
                res.append(('rule',prelude,css[i+1:j-1]));i=j;continue
            if ch=='}':return i+1
            buf+=ch;i+=1
        return i
    scan(0,[])
    return res
def main():
    s=open(P,encoding='utf-8').read()
    # usuń poprzedni blok
    s=re.sub(r'<style id="lm">.*?</style>\s*','',s,flags=re.S)
    m=re.search(r'<style[^>]*>(.*?)</style>',s,re.S)
    css=m.group(1)
    blocks=css_blocks(css)
    # 1) zbierz klasy z nasyconym tłem (białe napisy zostają)
    keep=set()
    for b in blocks:
        if b[0]!='rule' or b[1].startswith('@'):continue
        items,info=process_decls(b[2])
        if info['colbg']:
            for sel in split_top(b[1],','):
                parts=re.split(r'[\s>+~]+',sel.strip())
                last=parts[-1]
                cls=re.findall(r'\.([\w-]+)',last)
                if len(cls)==1 and not re.search(r'\[|:not|:is',last):keep.add(cls[0])
    keep-={'on','act','sel','active','h','l','f','w','me','mini'}
    out=[];depth=0
    wrapstack=[]
    LIGHT=':root[data-theme="light"] '
    def emit(prelude,decls):
        if prelude.startswith('@'):return None
        items,info=process_decls(decls)
        decl=[];isbtn=info['whitebg']
        for k,v in items:
            imp='';vv=v
            if vv.endswith('!important'):imp=' !important';vv=vv[:-10].strip()
            nv=None
            if k in BGP:
                if 'gradient' in vv:
                    if grad_neutral(vv):nv=map_grad(vv)
                elif 'url(' not in vv:
                    c=parse_color(vv)
                    if c:
                        mb=map_bg(c)
                        if mb and mb.startswith('rgba(14,16,24') and info['radius']>=14 and c[3]<.12:mb='#ffffff'
                        if mb=='INK':nv='#0e1016'
                        elif mb:nv=mb
            elif k in('color','fill','stroke','caret-color','-webkit-text-fill-color'):
                c=parse_color(vv)
                if c:
                    if isbtn and k=='color' and sat(c)<40 and lum(c)<60:nv='#ffffff'
                    else:
                        # tekst biały na nasyconym tle zostaje
                        skip=False
                        for sel in split_top(prelude,','):
                            parts=re.split(r'\s+',re.sub(r'\s*([>+~])\s*',r' \1 ',sel.strip()))
                            first=[p for p in parts if p and p not in '>+~']
                            if info['colbg']:skip=True
                            elif len(first)>1:
                                if any(cl in keep for cl in re.findall(r'\.([\w-]+)',first[0])):skip=True
                        if not skip:nv=map_fg(c,isbtn)
            elif k.startswith('--'):
                c=parse_color(vv)
                if c and sat(c)<=40:
                    if c[3]>=.9 and lum(c)<80:
                        mb=map_bg(c);nv={'INK':'#0e1016'}.get(mb,mb)
                    elif lum(c)>200:
                        nv='#0e1016' if c[3]>=.95 else 'rgba(%s,%s)'%(INK,fmt(c[3]))
            elif k.startswith('border') or k.startswith('outline'):
                if re.search(r'color|border$|border-(top|bottom|left|right)$|outline$',k) or k in('border','outline'):
                    nv=COLRE.sub(lambda mm:(lambda c:(map_border(c) or mm.group(0)) if c else mm.group(0))(parse_color(mm.group(0))),vv)
                    if nv==vv:nv=None
            elif k in('box-shadow','text-shadow','filter','-webkit-filter') and k!='filter':
                nv=map_shadow(vv)
                if nv==vv:nv=None
            if nv is None and (k in BGP or k in('box-shadow','border','border-color','border-top','border-bottom','color','backdrop-filter','-webkit-backdrop-filter')) and vv.lower().split()[0] in('none','transparent','inherit','initial','unset','currentcolor','0','0px') and 'gradient' not in vv:
                decl.append('%s:%s%s'%(k,vv,imp));continue
            if nv is not None and nv!=vv:decl.append('%s:%s%s'%(k,nv,imp))
        extra=[]
        if True:
            for k,v in items:
                if k in BGP and 'url(' not in v and not any(d.startswith(k+':') for d in decl):
                    vv=v if v.endswith('!important') else v
                    decl.append('%s:%s'%(k,vv))
        if info.get('round'):
            decl=[d.replace('background:#ffffff','background:#eceef3').replace('background-color:#ffffff','background-color:#eceef3') for d in decl]
        card=any(d.startswith('background') and d.split(':',1)[1].split('!')[0].strip()=='#ffffff' for d in decl) and info['radius']>=14
        if card:decl=[d for d in decl if not d.startswith('box-shadow')]
        if card:extra.append('box-shadow:0 1px 2px rgba(20,30,60,.05),0 8px 22px rgba(20,30,60,.06)')
        if False and any(d.startswith('background') and ('#ffffff' in d) for d in decl) and info['radius']>=14 and not any(d.startswith('box-shadow') for d in decl):
            extra.append('box-shadow:0 1px 2px rgba(20,30,60,.05),0 8px 22px rgba(20,30,60,.06)')
        if re.search(r'\.(chs|chl|hm|dv)\b',prelude):decl=[d.replace('#f2f3f7','#ffffff') for d in decl]
        if not decl and not extra:return None
        def pre(x):
            x=x.strip()
            if x.startswith(':root'):return None
            if x=='html' or x.startswith('html:') or x.startswith('html '):return ':root[data-theme="light"]'+x[4:]
            return LIGHT+x
        if re.search(r'\.(chs|chl|hm|dv)\b',prelude):decl=[d.replace('#f2f3f7','#ffffff') for d in decl]
        sels=','.join(y for y in (pre(x) for x in split_top(prelude,',')) if y)
        if not sels:return None
        return '%s{%s}'%(sels,';'.join(decl+extra))
    res=[]
    for b in blocks:
        if b[0]=='open':
            res.append(b[1]+'{')
        elif b[0]=='close':
            res.append('}')
        else:
            if b[1].startswith('@'):continue
            r=emit(b[1],b[2])
            if r:res.append(r)
    txt=''.join(res)
    # usuń puste @media
    while True:
        t2=re.sub(r'@(?:media|supports)[^{}]*\{\}','',txt)
        if t2==txt:break
        txt=t2
    open('/tmp/lm_gen.css','w').write(txt)
    print('reguł:',txt.count('{'),'bajtów:',len(txt),'keep:',sorted(keep)[:40])
    block='<style id="lm">'+txt+'\n/*ręczne*/\n'+open('/home/claude/squad/tools/light-manual.css').read()+'</style>\n'
    # wstaw po pierwszym </style>
    idx=s.index('</style>')+len('</style>')
    s=s[:idx]+'\n'+block+s[idx:]
    open(P,'w',encoding='utf-8').write(s)
open('/home/claude/squad/tools/light-manual.css','a').close()
main()
