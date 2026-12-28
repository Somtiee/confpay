"""Every sound in the three CONFPAY videos, made here from sine waves and noise. No samples, no recordings."""
import numpy as np, soundfile as sf, os
from scipy.signal import fftconvolve, butter, sosfilt
SR=48000; rng=np.random.default_rng(11); TAU=2*np.pi
n=lambda s:int(round(s*SR)); T=lambda s:np.arange(n(s))/SR
hz=lambda m:440*2**((m-69)/12)
def bp(x,lo,hi,o=2): return sosfilt(butter(o,[lo,hi],"band",fs=SR,output="sos"),x,axis=0)
def lp(x,f,o=2): return sosfilt(butter(o,f,"low",fs=SR,output="sos"),x,axis=0)
def hp(x,f,o=2): return sosfilt(butter(o,f,"high",fs=SR,output="sos"),x,axis=0)
def env(t,a,d,s=0.,r=None):
    e=np.minimum(t/max(a,1e-4),1)*(s+(1-s)*np.exp(-np.maximum(t-a,0)/d)); 
    if r: e*=np.clip((t[-1]-t)/r,0,1)
    return e
def stereo(x,pan=0.): return np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.0
def saw(f,t,cut,det=(0,),spread=.6):
    """A saw made of its harmonics. cut (Hz) may move, which opens and closes the sound."""
    out=np.zeros((len(t),2)); cut=np.broadcast_to(cut,t.shape)
    for i,d in enumerate(det):
        ff=f*2**(d/1200); m=np.zeros(len(t)); ph=rng.random()*TAU
        for k in range(1,min(48,int(16000/ff))+1):
            g=1/(1+(k*ff/cut)**4)
            if g.max()<.002: break
            m+=np.sin(TAU*ff*k*t+ph*k)*g/k
        out+=stereo(m,spread*(2*i/(len(det)-1)-1) if len(det)>1 else 0)
    return out/len(det)**.7
def ir(sec=3.2,dark=5200):
    t=T(sec); w=rng.standard_normal((len(t),2))*np.exp(-t*6.2/sec)[:,None]; w=lp(w,dark,1); w[:n(.012)]*=np.linspace(0,1,n(.012))[:,None]; return w/np.sqrt((w**2).sum(0))
HALL=ir(); ROOM=ir(1.1,7000)
def verb(x,wet=.3,r=None): r=HALL if r is None else r; y=fftconvolve(x,r,axes=0)*1.0; o=np.zeros_like(y); o[:len(x)]=x; return o*(1-wet*.4)+y*wet
class Track:
    def __init__(s,sec): s.x=np.zeros((n(sec),2)); 
    def add(s,x,at,g=1.):
        if x.ndim==1: x=stereo(x)
        a=n(at); 
        if a<0: x=x[-a:]; a=0
        b=min(len(s.x),a+len(x)); s.x[a:b]+=x[:b-a]*g
# --- single sounds -------------------------------------------------------------------------------
def boom(sec=2.6,f0=95,f1=31):
    t=T(sec); f=f1+(f0-f1)*np.exp(-t/.055); b=np.sin(TAU*np.cumsum(f)/SR)*env(t,.002,.62); c=lp(rng.standard_normal(len(t)),900)*np.exp(-t/.05)*.5; return stereo(np.tanh((b+c)*1.5))
def impact(sec=4.):
    t=T(sec); w=rng.standard_normal((len(t),2)); cr=bp(w,180,6500,1)*(np.exp(-t/.35)*.35+np.exp(-t/.04)*.6)[:,None]; o=np.zeros((len(t),2)); b=boom(min(2.6,sec)); o[:len(b)]+=b*1.1; return verb(o+cr*.6,.45)[:len(t)+n(1.5)]
def whoosh(sec=1.1,peak=.7,lo=250,hi=5200,pan=(-.7,.7)):
    t=T(sec); u=t/sec; e=np.where(u<peak,(u/peak)**2.6,np.exp(-(u-peak)/.09*1.1)); w=rng.standard_normal(len(t)); out=np.zeros(len(t)); cs=np.geomspace(lo,hi,7)
    for i,c in enumerate(cs): 
        pos=i/6; out+=bp(w,c*.72,c*1.38)*np.exp(-((np.minimum(u/peak,1.25)-pos)/.22)**2)
    p=np.linspace(*pan,len(t)); x=out*e; return verb(np.stack([x*np.cos((p+1)*np.pi/4),x*np.sin((p+1)*np.pi/4)],1)*.9,.22)
def riser(sec=2.9):
    t=T(sec); u=t/sec; w=rng.standard_normal((len(t),2)); x=np.zeros((len(t),2))
    for i,c in enumerate(np.geomspace(300,9000,8)): x+=bp(w,c*.7,c*1.4)*np.exp(-((u-i/7)/.2)**2)[:,None]
    x*=(u**2.4)[:,None]*.55; f=hz(50)*2**(u**1.6*1.0); ph=TAU*np.cumsum(f)/SR; tone=sum(np.sin(ph*k)/k for k in range(1,7)); trem=.6+.4*np.sin(TAU*np.cumsum(4+12*u**2)/SR); return x+stereo(tone*trem*u**2*.16)
def bell(m,sec=2.6,b=1.):
    t=T(sec); f=hz(m); x=sum(a*np.sin(TAU*f*r*t+rng.random()*6)*np.exp(-t/d) for r,a,d in ((1,1,1.0),(2.0,.38*b,.55),(3.01,.2*b,.3),(4.2,.1*b,.16),(6.8,.05*b,.07))); return x*np.minimum(t/.004,1)
def signature(oct=0):
    """The four notes that belong to CONFPAY."""
    tr=Track(5.2)
    for i,(m,at) in enumerate(((69,0),(74,.16),(76,.32),(81,.56))): tr.add(stereo(bell(m+12*oct,2.8+.4*i),(-.35,.35,-.15,.1)[i]),at,.26+.05*i)
    t=T(3.8); tr.add(saw(hz(50),t,700*np.exp(-t/1.2)+150,(-7,0,7))*env(t,.08,1.6,0,.6)[:,None],.56,.16); return verb(tr.x,.42)
def click():
    t=T(.09); return stereo((np.sin(TAU*1850*t)*np.exp(-t/.006)*.6+bp(rng.standard_normal(len(t)),1800,6500)*np.exp(-t/.004)*.7+np.sin(TAU*240*t)*np.exp(-t/.014)*.5))*.5
def confirm():
    tr=Track(2.2); 
    for m,at in ((76,0),(81,.11),(88,.22)): tr.add(stereo(bell(m,1.5,.6)),at,.22)
    return verb(tr.x,.25)
def tick(m=93):
    t=T(.12); return stereo(np.sin(TAU*hz(m)*t)*np.exp(-t/.016)*np.minimum(t/.001,1))*.25
def shimmer(sec=2.2):
    tr=Track(sec); 
    for i in range(26): tr.add(stereo(bell(int(rng.choice([81,86,88,93,98,100])),.9,.3),rng.uniform(-.9,.9)),float(rng.random()**.8*(sec-.9)),.05)
    return verb(tr.x,.5)
def swell(sec=1.6): t=T(sec); u=t/sec; return stereo(lp(rng.standard_normal(len(t)),420)*np.sin(np.pi*u)**2*1.2+np.sin(TAU*52*t)*np.sin(np.pi*u)**2*.5)
def pad(ms,sec,cut=1400,a=.6,r=1.2,g=1.):
    t=T(sec); c=cut*(.55+.45*np.sin(np.pi*np.minimum(t/sec,1)))+120; x=sum(saw(hz(m),t,c,(-9,-3,4,10),.8) for m in ms); e=np.minimum(t/a,1)*np.clip((sec-t)/r,0,1); return x*e[:,None]*g/len(ms)**.6
def pluck(m,sec=.5,cut=1800,g=1.): t=T(sec); return saw(hz(m),t,cut*np.exp(-t/.09)+160,(-5,5),.35)*env(t,.003,.22,0,.05)[:,None]*g
def kick(): t=T(.42); f=46+120*np.exp(-t/.022); return stereo(np.tanh(np.sin(TAU*np.cumsum(f)/SR)*np.exp(-t/.16)*1.7)+hp(rng.standard_normal(len(t)),2500)*np.exp(-t/.003)*.12)
def hat(d=.025): t=T(.12); return stereo(hp(rng.standard_normal(len(t)),7500)*np.exp(-t/d),rng.uniform(-.4,.4))
def clap(): t=T(.3); e=sum(np.exp(-np.maximum(t-o,0)/.012)*(t>=o) for o in (0,.011,.023))+np.exp(-t/.07)*.5; return verb(stereo(bp(rng.standard_normal(len(t)),900,4200)*e),.25,ROOM)
def duck(sec,beats,depth=.55,rel=.24):
    g=np.ones(n(sec)); t=np.arange(n(sec))/SR
    for b in beats: 
        i=n(b); j=min(len(g),i+n(.5)); u=t[:j-i]; g[i:j]=np.minimum(g[i:j],1-depth*np.exp(-u/rel*1.6))
    return g[:,None]
def save(p,x,peak=.89): os.makedirs(os.path.dirname(p) or ".",exist_ok=True); x=x/max(1e-6,np.abs(x).max())*peak; sf.write(p,x,SR,subtype="PCM_24")
