import json,os,re,subprocess,sys,hashlib,bisect,difflib
import numpy as np, cv2
from PIL import Image,ImageDraw,ImageFont,ImageFilter
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); E=R+"/edit"; CL=os.path.dirname(R)+"/source-recordings"; IDX=json.load(open(R+"/studio/idx.json")); FPS=30
for _d in ("cards","ocr","out","vo"): os.makedirs(E+"/"+_d,exist_ok=True)
cv2.setNumThreads(1)
def font(k,w,s): return ImageFont.truetype(f"{E}/fonts/{k}{w}.ttf",s)
def when(c,t):
    if isinstance(t,(int,float)): return float(t)
    m=re.match(r"^([A-Za-z_0-9?]+?)(#\d+)?([+-][\d.]+)?$",t); n,k,o=m.groups(); L=[x for x in IDX[c]["marks"] if x[0]==n and x[1]>=0]
    if not L: raise KeyError(f"{c}:{t}")
    return max(0,L[int(k[1:]) if k else -1][1]+float(o or 0))
def grab(c,t):
    f=f"{E}/ocr/{c}_{t:.2f}.png"
    if not os.path.exists(f): subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{t:.3f}","-i",f"{CL}/{c}.mp4","-frames:v","1",f],check=True)
    return f
def words(c,t):
    j=f"{E}/ocr/{c}_{t:.2f}.json"
    if os.path.exists(j): return json.load(open(j))
    im=cv2.imread(grab(c,t),0); im=255-im if im.mean()<120 else im; im=cv2.resize(im,None,fx=1.5,fy=1.5,interpolation=cv2.INTER_CUBIC); p=j[:-5]+"_g.png"; cv2.imwrite(p,im)
    o=subprocess.run(["tesseract",p,"-","--psm","11","tsv"],capture_output=True,text=True,env={**os.environ,"OMP_THREAD_LIMIT":"1"}).stdout.split("\n")[1:]; w=[]
    for l in o:
        q=l.split("\t")
        if len(q)>11 and q[11].strip() and float(q[10])>5: w.append([q[11].strip()]+[int(int(v)/1.5) for v in q[6:10]])
    json.dump(w,open(j,"w")); return w
nz=lambda s:re.sub(r"[^a-z0-9]","",s.lower())
def find(c,t,s,nth=0):
    """box of the words s on screen at time t"""
    if not isinstance(s,str): return tuple(s)
    if "^" in s: s,n=s.split("^"); nth=int(n)
    W=words(c,t); T=[nz(x) for x in s.split() if nz(x)]; hit=[]
    for i in range(len(W)):
        k=i; box=[]; ok=True
        for x in T:
            while k<len(W) and not nz(W[k][0]): k+=1
            if k>=len(W) or difflib.SequenceMatcher(None,nz(W[k][0]),x).ratio()<.74 or (box and abs(W[k][2]-box[-1][2])>90): ok=False; break
            box.append(W[k]); k+=1
        if ok: x0=min(b[1] for b in box);y0=min(b[2] for b in box);x1=max(b[1]+b[3] for b in box);y1=max(b[2]+b[4] for b in box); hit.append((x0,y0,x1-x0,y1-y0))
    if not hit: raise LookupError(f"not on screen: {c}@{t:.1f} «{s}»: "+" ".join(w[0] for w in W)[:900])
    return hit[min(nth,len(hit)-1)]
class Shot:
    def __init__(s,clip,a=0,b=None,z=None,c=None,d=None,w=1,zt=.5,at=None,pad=None,film=False,z0=None,maxsp=None,tag=None,q=None,x=None):
        s.clip,s.a,s.b,s.z,s.c,s.d,s.w,s.zt,s.at,s.film,s.z0,s.maxsp,s.tag,s.q,s.x=clip,a,b,z,c or [],d,w,zt,at,film,z0,maxsp,tag,q,x
S=lambda *a,**k:Shot(*a,**k); F=lambda name,**k:Shot(name,film=True,**k)
class Beat:
    def __init__(s,say,*shots,lead=.12,tail=.45,gap=.3,min=0,ch=None,sub=None): s.say=[say] if isinstance(say,str) else say; s.shots=list(shots); s.lead,s.tail,s.gap,s.min,s.ch=lead,tail,gap,min,ch; s.sub=sub
B=Beat
smooth=lambda u:(lambda v:v*v*v*(v*(6*v-15)+10))(max(0.,min(1.,u)))
# ---------- voice
def voice(beats,speed,out,names="af_heart"):
    sys.path.insert(0,R+"/tts"); import soundfile as sf; say=None; import concurrent.futures as cf
    todo=[]
    for b in beats:
        b.wav=[]
        for t in b.say:
            if not t: continue
            f=f"{out}/{hashlib.md5((t+str(speed)+names).encode()).hexdigest()[:12]}.wav"; b.wav.append(f)
            if not os.path.exists(f) and (f,t) not in todo: todo.append((f,t))
    if todo:
        json.dump({f:t for f,t in todo},open(out+"/todo.json","w")); n=3; P=[subprocess.Popen([sys.executable,E+"/vo.py",out+"/todo.json",str(i),str(n),str(speed),names]) for i in range(n)]; [p.wait() for p in P]
    for b in beats: b.vd=[sf.info(f).duration for f in b.wav]
def plan(beats):
    """absolute frames for every beat, sentence and shot"""
    n=0
    for b in beats:
        b.f0=n; t=b.lead; b.st=[]
        for d in b.vd: b.st.append((t,t+d)); t+=d+b.gap
        t=(t-b.gap if b.vd else 0)+b.tail; fixed=sum(s.d or 0 for s in b.shots); D=max(t,b.min,fixed+.0); N=round(D*FPS); b.n=N
        free=D-fixed; tw=sum(s.w for s in b.shots if s.d is None) or 1; acc=0.
        for i,s in enumerate(b.shots):
            d=s.d if s.d is not None else free*s.w/tw; s.f0=n+round(acc*FPS); acc+=d; s.f1=n+round(acc*FPS)
        b.shots[-1].f1=n+N; n+=N; b.f1=n
    return n
def cue(b,sh,p):
    """second, from the shot's start, at which the narration reaches the words p"""
    if isinstance(p,(int,float)): return float(p)
    for t,(a,e) in zip(b.say,b.st):
        if p in t: return round(b.f0/FPS+a+(e-a)*t.index(p)/len(t)-sh.f0/FPS,2)
    raise KeyError(p)
def cards(beats,n=3):
    J=[]
    for b in beats:
        for sh in b.shots:
            if not sh.film: continue
            x=dict(sh.x or {}); q=[0]+[cue(b,sh,p) for p in sh.q or []]
            for k,v in x.items():
                if isinstance(v,str) and v.startswith("@"): x[k]=cue(b,sh,v[1:])
            d=(sh.f1-sh.f0)/FPS; sc=sh.clip.split("/")[0]; a=[sc,round(d,2),q,x]; src=open(E+"/cards.html").read(); fn=re.search(r"S\."+sc+r"=.*",src).group(0); h=hashlib.md5((json.dumps(a)+fn).encode()).hexdigest()[:8]; nm=f"{sc}_{h}"; sh.clip=nm
            if not os.path.exists(f"{E}/cards/{nm}.mp4") and nm not in [j[0] for j in J]: J.append((nm,a))
    J.sort(key=lambda j:-j[1][1]); run=[]
    def one(j): nm,(sc,d,q,x)=j; o=f"{E}/cards/{nm}.tmp.mp4"; r=subprocess.run(["node",E+"/card.mjs","cards.html",sc,o,str(d),json.dumps(q),"",json.dumps(x)],capture_output=True,text=True); print(nm,d,r.stdout,r.stderr[-300:]) if r.stdout or r.returncode else 0; os.rename(o,o.replace(".tmp",""))
    import concurrent.futures as cf
    with cf.ThreadPoolExecutor(n) as ex: list(ex.map(one,J))
    return len(J)
# ---------- drawing
def rr(w,h,r,fill,sc=4):
    m=Image.new("L",(w*sc,h*sc),0); ImageDraw.Draw(m).rounded_rectangle((0,0,w*sc-1,h*sc-1),r*sc,fill=fill); return m.resize((w,h),Image.LANCZOS)
def blit(dst,rgba,x,y,al=1.):
    h,w=rgba.shape[:2]; x,y=int(round(x)),int(round(y)); x0,y0=max(0,x),max(0,y); x1,y1=min(dst.shape[1],x+w),min(dst.shape[0],y+h)
    if x1<=x0 or y1<=y0 or al<=0: return
    s=rgba[y0-y:y1-y,x0-x:x1-x]; a=s[...,3:4].astype(np.float32)*(al/255.); d=dst[y0:y1,x0:x1]; d[:]=(d*(1-a)+s[...,:3]*a+.5).astype(np.uint8)
def bgr(im): a=np.array(im.convert("RGBA")); return a[...,[2,1,0,3]].copy()
def label(txt,size=27,bg=(27,92,255),fg=(255,255,255),k="F",w=600,px=22,py=13,r=14):
    f=font(k,w,size); L=txt.split("\n"); ws=max(f.getlength(l) for l in L); lh=int(size*1.28); W,H=int(ws+2*px),int(lh*len(L)+2*py-size*.2); pad=18; im=Image.new("RGBA",(W+2*pad,H+2*pad),(0,0,0,0)); sh=Image.new("L",im.size,0); sh.paste(rr(W,H,r,110),(pad,pad+5)); sh=sh.filter(ImageFilter.GaussianBlur(7)); im.putalpha(sh); im.paste(Image.new("RGBA",(W,H),bg+(255,)),(pad,pad),rr(W,H,r,255)); d=ImageDraw.Draw(im)
    for i,l in enumerate(L): d.text((pad+px,pad+py+i*lh-size*.08),l,font=f,fill=fg)
    return bgr(im),pad,W,H
def cursor():
    s=8; P=[(0,0),(0,17.2),(4.1,13.5),(6.9,20),(9.8,18.8),(7,12.4),(12.4,12.4)]; im=Image.new("RGBA",(24*s,30*s),(0,0,0,0)); sh=Image.new("L",im.size,0); q=[((x+3)*s,(y+3)*s) for x,y in P]; ImageDraw.Draw(sh).polygon([(x+.6*s,y+1.4*s) for x,y in q],fill=150); im.putalpha(sh.filter(ImageFilter.GaussianBlur(9))); d=ImageDraw.Draw(im); d.polygon(q,fill=(12,13,16,255)); d.line(q+[q[0],q[1]],fill=(255,255,255,255),width=int(1.35*s),joint="curve"); return bgr(im.resize((int(24*1.75),int(30*1.75)),Image.LANCZOS)),int(3*1.75)
CUR,CO=cursor()
class Log:
    c={}
    def __init__(s,n):
        st=IDX[n]["st"]; s.m=[];s.k=[]
        for l in open(f"{CL}/{n}.jsonl"):
            e=json.loads(l); t=e["t"]-st
            if t<0: continue
            if e["e"] in("m","start"): s.m.append((t,e["x"],e["y"]))
            if e["e"]=="c": s.k.append((t,e["x"],e["y"])); s.m.append((t,e["x"],e["y"]))
        s.t=[x[0] for x in s.m]
    @classmethod
    def of(k,n):
        if n not in k.c: k.c[n]=k(n)
        return k.c[n]
    def pos(s,t):
        i=bisect.bisect_right(s.t,t)-1
        if i<0: return None
        p=s.m[i]; idle=t-p[0]; j=s.t[i+1]-t if i+1<len(s.t) else 9
        return p[1],p[2],max(0.,min(1.,1-(idle-.9)/.3),1-j/.2 if j<.2 else 0)
class Theme:
    def __init__(s,dark,win,sub_y,chap=False):
        s.dark=dark; s.x,s.y,s.w,s.h=win; s.sub_y=sub_y; s.chap=chap; s.r=18
        yy,xx=np.mgrid[0:1080,0:1920].astype(np.float32); base=np.array([9,8,7] if dark else [246,243,241],np.float32); im=np.repeat(base[None,None],1080,0).repeat(1920,1)
        g=np.exp(-(((xx-960)/900)**2+((yy+80)/520)**2)); g2=np.exp(-(((xx-300)/760)**2+((yy-1150)/420)**2)); col=np.array([150,62,20],np.float32) if dark else np.array([-2,-14,-30],np.float32); im+=(g*.62+g2*.38)[...,None]*col; rng=np.random.default_rng(1); im+=rng.normal(0,.7,(1080,1920,1)); im=np.clip(im,0,255)
        sh=Image.new("L",(1920,1080),0); sh.paste(rr(s.w,s.h,s.r,190 if dark else 70),(s.x,s.y+16)); sh=np.array(sh.filter(ImageFilter.GaussianBlur(30)),np.float32)[...,None]/255; im=im*(1-sh)+np.array([0,0,0] if dark else [60,45,38],np.float32)*sh
        ed=Image.new("L",(1920,1080),0); ed.paste(rr(s.w+4,s.h+4,s.r+2,255),(s.x-2,s.y-2)); e=np.array(ed,np.float32)[...,None]/255; im=im*(1-e)+np.array([58,44,36] if dark else [222,214,208],np.float32)*e; s.bg=np.clip(im,0,255).astype(np.uint8); s.mask=(np.array(rr(s.w,s.h,s.r,255),np.float32)/255)[...,None]; s.cor=[(slice(0,s.r),slice(0,s.r)),(slice(0,s.r),slice(-s.r,None)),(slice(-s.r,None),slice(0,s.r)),(slice(-s.r,None),slice(-s.r,None))]
def reader(sh,n):
    if sh.film: p=f"{E}/cards/{sh.clip}.mp4"; a=float(sh.a or 0); vf="fps=30"; ss=a; dur=n/FPS+.2; sp=1
    else:
        p=f"{CL}/{sh.clip}.mp4"; ss=when(sh.clip,sh.a); need=n/FPS; b=when(sh.clip,sh.b) if sh.b is not None else ss+need; dur=max(.05,b-ss); sp=max(1.,dur/need); vf=f"setpts=(PTS-STARTPTS)/{sp:.6f},fps=30"
    q=subprocess.Popen(["ffmpeg","-v","error","-threads","1","-ss",f"{ss:.3f}","-t",f"{dur:.3f}","-i",p,"-vf",vf,"-pix_fmt","bgr24","-f","rawvideo","-"],stdout=subprocess.PIPE,bufsize=1920*1080*3); last=None
    for i in range(n):
        b=q.stdout.read(1920*1080*3) if q else b""
        if len(b)==1920*1080*3: last=np.frombuffer(b,np.uint8).reshape(1080,1920,3)
        elif q: q.kill(); q=None
        if last is None: raise RuntimeError(f"no picture {sh.clip} {ss}")
        yield last,ss+min(i/FPS*sp,dur),sp
    if q: q.kill()
def speed(sh):
    if sh.film: return 1
    a=when(sh.clip,sh.a); return max(1,((when(sh.clip,sh.b)-a) if sh.b is not None else 0)/((sh.f1-sh.f0)/FPS))
def ocrt(sh):
    a=when(sh.clip,sh.a); n=(sh.f1-sh.f0)/FPS; e=when(sh.clip,sh.b) if sh.b is not None else a+n
    if sh.at is not None: return when(sh.clip,sh.at) if isinstance(sh.at,str) else a+sh.at
    return max(a,min(e,a+n*speed(sh))-.25)
def resolve(sh):
    """zoom and call-out boxes in source pixels"""
    if sh.film or hasattr(sh,"Z"): return
    T=ocrt(sh); f=lambda s:find(sh.clip,T,s)
    def z(v):
        if v is None: return None
        if isinstance(v,tuple) and isinstance(v[0],(int,float)) and len(v)==3: return v
        s,k=(v if isinstance(v,tuple) else (v,1.6)); x,y,w,h=f(s); return (x+w/2,y+h/2,k)
    sh.Z=z(sh.z); sh.Z0=z(sh.z0); sh.C=[]
    for c in sh.c:
        s,l=c[0],c[1]; t=c[2] if len(c)>2 else .7; m=c[3] if len(c)>3 else 14; bx=s
        if isinstance(s,list): B=[f(v) for v in s]; x0=min(b[0] for b in B); y0=min(b[1] for b in B); bx=(x0,y0,max(b[0]+b[2] for b in B)-x0,max(b[1]+b[3] for b in B)-y0)
        else: bx=f(s)
        sh.C.append(((bx[0]-m,bx[1]-m*.8,bx[2]+2*m,bx[3]+1.6*m),l,t,len(c)>4))
def cam(sh,t,D):
    Z=sh.Z; Z0=sh.Z0 or (960,540,1.)
    if Z is None: k=1+.012*smooth(t/max(D,1)); return (Z0[0],Z0[1],Z0[2]*k)
    u=smooth((t-sh.zt)/1.1); k=(1/Z0[2])*(1-u)+(1/Z[2])*u; s=1/k; v=u if Z0[2]==Z[2] else (1/Z0[2]-k)/((1/Z0[2]-1/Z[2]) or 1); return (Z0[0]+(Z[0]-Z0[0])*v,Z0[1]+(Z[1]-Z0[1])*v,s*(1+.01*t/max(D,1)))
def subs(b,maxc=92):
    """caption chunks: text, from, to (seconds from the beat's start)"""
    o=[]
    for t,(a,e) in zip([x for x in (b.sub or b.say) if x],b.st):
        parts=[t]
        while any(len(p)>maxc for p in parts):
            q=[]
            for p in parts:
                if len(p)<=maxc: q.append(p); continue
                m=[i+1 for i,ch in enumerate(p) if ch in ",:;." and 18<i<len(p)-18] or [i for i,ch in enumerate(p) if ch==" "]; k=min(m,key=lambda i:abs(i-len(p)/2)); q+=[p[:k].strip(),p[k:].strip()]
            parts=q
        L=sum(len(p)+6 for p in parts); x=a
        for i,p in enumerate(parts): y=x+(e-a)*(len(p)+6)/L; o.append((p,x,y+(.25 if i==len(parts)-1 else 0))); x=y
    return o
class Sub:
    c={}
    @classmethod
    def img(k,t,dark,full,W=1500):
        key=(t,dark,full)
        if key not in k.c:
            f=font("F",600 if full else 500,38); ws=t.split(); L=[""]
            if f.getlength(t)>W:
                best=min(range(1,len(ws)),key=lambda i:max(f.getlength(" ".join(ws[:i])),f.getlength(" ".join(ws[i:])))); L=[" ".join(ws[:best])," ".join(ws[best:])]
            else: L=[t]
            lh=50; w=int(max(f.getlength(l) for l in L))+48; h=lh*len(L)+26; im=Image.new("RGBA",(w,h),(0,0,0,0))
            if full: im.paste(Image.new("RGBA",(w,h),(8,9,12,178)),(0,0),rr(w,h,14,255))
            d=ImageDraw.Draw(im); col=(255,255,255,255) if dark or full else (16,18,24,255)
            for i,l in enumerate(L): d.text((w/2,13+i*lh+lh/2),l,font=f,fill=col,anchor="mm")
            k.c[key]=bgr(im)
        return k.c[key]
def render(beats,th,i0,i1,out,extra=None,crf="18",only=None):
    """frames of beats i0..i1 to out. only=[frames] writes stills instead"""
    enc=None if only is not None else subprocess.Popen(["ffmpeg","-y","-v","error","-f","rawvideo","-pix_fmt","bgr24","-s","1920x1080","-r","30","-i","-","-c:v","libx264","-preset","medium","-tune","animation","-threads","2","-crf",crf,"-g","60","-bf","2","-pix_fmt","yuv420p","-color_primaries","bt709","-color_trc","bt709","-colorspace","bt709","-vf","scale=out_color_matrix=bt709:out_range=tv",out],stdin=subprocess.PIPE,env={**os.environ,"SANDBOX_FFMPEG_FASTER_PRESETS":"0"})
    M=beats[-1].f1; prev=None; prevf=None
    for b in beats[i0:i1]:
        cap=subs(b)
        for sh in b.shots:
            resolve(sh); n=sh.f1-sh.f0; D=n/FPS; full=sh.film
            if not full:
                L=Log.of(sh.clip); lab=[label(l) if l else None for _,l,_,_ in sh.C]
            wanted=None if only is None else [f-sh.f0 for f in only if sh.f0<=f<sh.f1]
            if wanted==[]: continue
            rd=reader(sh,n if wanted is None else max(wanted)+1); sptag=None
            for i,(src,ts,sp) in enumerate(rd):
                if wanted is not None and i not in wanted: continue
                t=i/FPS; F_=sh.f0+i
                if full: fr=src.copy()
                else:
                    cx,cy,s=cam(sh,t,D); k=th.w/1920*s; vw,vh=1920/s,1080/s; x0=max(0,min(1920-vw,cx-vw/2)); y0=max(0,min(1080-vh,cy-vh/2)); M_=np.float32([[k,0,-x0*k],[0,k,-y0*k]]); w=cv2.warpAffine(src,M_,(th.w,th.h),flags=cv2.INTER_CUBIC if k>.95 else cv2.INTER_AREA if False else cv2.INTER_LINEAR if k>1 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
                    P=lambda x,y:((x-x0)*k,(y-y0)*k)
                    for (bx,l,ct,below),lb in zip(sh.C,lab):
                        a=smooth((t-ct)/.35)*(1-smooth((t-D+.18)/.18))
                        if a<=0: continue
                        gx,gy=P(bx[0],bx[1]); gw,gh=bx[2]*k,bx[3]*k; X0,Y0,X1,Y1=[int(v) for v in(gx,gy,gx+gw,gy+gh)]
                        if a>0 and len(sh.C)==1:
                            keep=w[max(0,Y0):max(0,Y1),max(0,X0):max(0,X1)].copy(); w=cv2.convertScaleAbs(w,alpha=1-.3*a) ; w[max(0,Y0):max(0,Y0)+keep.shape[0],max(0,X0):max(0,X0)+keep.shape[1]]=keep
                        ov=w.copy(); r=min(12,int(gh/2)); c_=(255,92,27) if not th.dark else (255,140,96)
                        for p,q in(((X0+r,Y0),(X1-r,Y0)),((X0+r,Y1),(X1-r,Y1)),((X0,Y0+r),(X0,Y1-r)),((X1,Y0+r),(X1,Y1-r))): cv2.line(ov,p,q,c_,4,cv2.LINE_AA)
                        for p,g in(((X0+r,Y0+r),180),((X1-r,Y0+r),270),((X1-r,Y1-r),0),((X0+r,Y1-r),90)): cv2.ellipse(ov,p,(r,r),g,0,90,c_,4,cv2.LINE_AA)
                        w=cv2.addWeighted(ov,a,w,1-a,0) if a<1 else ov
                        if lb:
                            im,pd,lw,lh=lb; lx=min(max(12,gx),th.w-lw-12); ly=gy-lh-16
                            if ly<10 or below: ly=gy+gh+16
                            if ly+lh>th.h-8: ly=max(10,gy-lh-16)
                            blit(w,im,lx-pd,ly-pd+(1-a)*10,a)
                    for (kt,kx,ky) in L.k:
                        u=(ts-kt)/(.55*max(1,min(sp,3)))
                        if 0<=u<1:
                            p=P(kx,ky); ov=w.copy(); c_=(255,92,27) if not th.dark else (255,170,130); cv2.circle(ov,(int(p[0]),int(p[1])),int(8+40*(1-(1-u)**3)),c_,3 if u>.25 else -1,cv2.LINE_AA); w=cv2.addWeighted(ov,.75*(1-u),w,1-.75*(1-u),0)
                    p=L.pos(ts)
                    if p and p[2]>0: q=P(p[0],p[1]); blit(w,CUR,q[0]-CO,q[1]-CO,p[2])
                    if sp>1.45 or sh.tag:
                        if sptag is None: sptag=label(sh.tag or f"Sped up  ×{sp:.0f}" if sp>=1.95 or sh.tag else "Sped up",22,(20,22,28),(255,255,255),w=500,px=16,py=9,r=11)
                        im,pd,lw,lh=sptag; blit(w,im,th.w-lw-18-pd,th.h-lh-18-pd,.94*smooth(t/.25))
                    fr=th.bg.copy(); sub=fr[th.y:th.y+th.h,th.x:th.x+th.w]; o4=[sub[c].copy() for c in th.cor]; sub[:]=w
                    for c,o in zip(th.cor,o4): m=th.mask[c]; sub[c]=(sub[c]*m+o*(1-m)).astype(np.uint8)
                # dissolve from the shot before
                j=i; X=9
                if prev is not None and j<X and only is None: a=smooth((j+1)/(X+1)); fr=cv2.addWeighted(fr,a,prev,1-a,0)
                base=fr
                if i==n-1 and only is None: prevf=fr.copy()
                tb=(F_-b.f0)/FPS
                if extra: fr=extra(fr,F_,M,b,sh,th)
                for tx,a0,a1 in cap:
                    if a0<=tb<a1: im=Sub.img(tx,th.dark,full); blit(fr,im,960-im.shape[1]/2,(th.sub_y if not full else 1000)-im.shape[0]/2,min(1,(tb-a0)/.12))
                if only is not None: cv2.imwrite(f"{out}/{F_:06d}.jpg",cv2.resize(fr,(960,540),interpolation=cv2.INTER_AREA),[1,90])
                else: enc.stdin.write(fr.tobytes())
            prev=prevf
    if enc: enc.stdin.close(); enc.wait()
