"""mix.py: narration, original music and sounds for a planned film."""
import sys,os; sys.path.insert(0,os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),"film"))
from synth import *
from functools import lru_cache
from scipy.signal import resample_poly
import ed
@lru_cache(None)
def P(ms,sec,cut,g): return pad(ms,sec,cut,1.1,1.8,g)
@lru_cache(None)
def PL(m,cut): return verb(pluck(m,.5,cut),.3,ROOM)
@lru_cache(None)
def BL(m): return verb(stereo(bell(m,2.4,.4)),.45)
CH=[((45,57,60,64),(69,72,76,72)),((41,53,57,60),(69,72,77,72)),((48,55,60,64),(67,72,76,72)),((43,55,59,62),(67,71,74,71))]
def music1(sec,sc):
    """Video 1. sc: scene start seconds problem,intro,employer,copilot,payment,employee,close"""
    tr=Track(sec); BAR=60/88*4; k=0; t=0.
    while t<sec-1:
        c,ar=CH[k%4]; L=BAR+1.6; pr=t<sc["intro"]-.1; pay=sc["payment"]<=t<sc["employee"]; cl_=t>=sc["close"]
        if pr: tr.add(P((33,45,52),L,620,1.),t,.42); tr.add(P((57,60),L,900,1.),t,.14)
        else: tr.add(P(c,L,1500 if cl_ else 1050,1.),t,.36 if not pay else .3)
        b=BAR/8
        for i in range(8):
            u=t+i*b
            if u>sec-3: break
            if pr:
                if i%2==0: tr.add(kick(),u,.16 if i%4 else .26)
                if i in(3,6): tr.add(PL(45,700),u,.22)
            else:
                tr.add(PL(ar[i%4]+(12 if i in(2,5) and not pay else 0),1500 if not pay else 850),u,.13)
                if t>sc["employer"]-.1 and not cl_:
                    if i in(0,4): tr.add(kick(),u,.24)
                    if i%2: tr.add(hat(),u,.05)
                if i==0: tr.add(PL(c[0]-0,500),u,.4)
                if i==6 and k%2: tr.add(BL(ar[1]+12),u,.05)
        t+=BAR; k+=1
    tr.add(boom(),.05,.55); tr.add(riser(2.4),sc["intro"]-2.45,.3); tr.add(impact(3.5),sc["intro"]+.05,.32); tr.add(signature(),sc["intro"]+.25,.42)
    tr.add(boom(),sc["payment"],.3); return tr.x
def music2(sec,cuts):
    """Video 2: a calm bed with no drums. It rests and changes a little from chapter to chapter."""
    tr=Track(sec); BAR=60/72*4; t=0.; k=0
    while t<sec-2:
        ci=sum(1 for c in cuts if c<=t+.2); c,ar=CH[(k+ci)%4]; L=BAR+1.8; tr.add(P(c,L,(760,900,680)[ci%3],1.),t,.3)
        if ci%3!=2:
            for i in range(8):
                if (i*3+k+ci)%4!=1: tr.add(PL(ar[i%4]+(12 if (i+k)%7==0 else 0),900),t+i*BAR/8,.075)
        elif k%2==0: tr.add(BL(ar[k//2%4]),t+BAR/2,.045)
        t+=BAR; k+=1
    for c in cuts: tr.add(verb(stereo(bell(81,2.2,.4)),.4),c+.12,.05); tr.add(verb(stereo(bell(76,2.2,.4)),.4),c+.3,.05)
    tr.add(signature(),.4,.35); return tr.x
def voice_track(beats,sec):
    v=np.zeros(n(sec)); 
    for b in beats:
        for f,(a,e) in zip(b.wav,b.st):
            x,sr=sf.read(f); x=resample_poly(x,SR//1000,sr//1000); i=n(b.f0/30+a); v[i:i+len(x)]+=x[:len(v)-i]
    v=hp(v,75); r=np.sqrt(np.mean(v[np.abs(v)>.02]**2)); v=v*(.13/r); d=lp(np.abs(v),8,1); k=np.maximum(d/.11,1)**-.35; v=v*k; return np.tanh(v*1.15)/1.15
def fx(beats,sec,marks=(),quiet=1.):
    tr=Track(sec); ck=click(); cf=confirm(); ws=whoosh(.8); last=-9
    for b in beats:
        for j,s in enumerate(b.shots):
            t0=s.f0/30; D=(s.f1-s.f0)/30
            if s.film:
                if j==0 and t0-last>3: tr.add(ws,max(0,t0-.45),.07*quiet); last=t0
                continue
            a=ed.when(s.clip,s.a); sp=ed.speed(s)
            for (kt,_,_) in ed.Log.of(s.clip).k:
                u=(kt-a)/sp
                if 0<=u<D and sp<4: tr.add(ck,t0+u,.2)
            for c,m in marks:
                if c==s.clip:
                    u=(ed.when(c,m)-a)/sp
                    if 0<=u<D: tr.add(cf,t0+u,.2*quiet)
    return tr.x
def mix(beats,sec,mus,out,marks=(),mg=.5,dk=.55,stem=None):
    v=voice_track(beats,sec); f=fx(beats,sec,marks); m=mus[:len(v)]; m=m/np.sqrt(np.mean(m**2))*.05*mg/.5
    e=lp((np.abs(v)>.012).astype(float),2.2,1); e=np.clip(e*1.3,0,1); g=1-dk*e; fade=np.clip((sec-np.arange(len(v))/SR)/2.2,0,1); m=m*(g*fade)[:,None]
    x=v[:,None]*1.0+m+f; sf.write(out+".raw.wav",x/max(1,np.abs(x).max()/.98),SR,subtype="PCM_16")
    import subprocess,re
    l=subprocess.run(["ffmpeg","-hide_banner","-i",out+".raw.wav","-af","ebur128=peak=true","-f","null","-"],capture_output=True,text=True).stderr; I=float(re.findall(r"I:\s+(-?[\d.]+) LUFS",l)[-1])
    subprocess.run(["ffmpeg","-v","error","-y","-i",out+".raw.wav","-af",f"volume={-15-I:.2f}dB,alimiter=limit=0.84:level=false:attack=3:release=60","-ar","48000",out],check=True); os.remove(out+".raw.wav"); sf.write(out.replace(".wav","-voice.wav"),v/np.abs(v).max()*.89,SR,subtype="PCM_16")
    if stem: sf.write(out.replace(".wav","-music.wav"),(m/np.abs(m).max()*.89).astype(np.float32),SR,subtype="PCM_16")
    print("mixed",round(sec,2),"was",I)
