from synth import *; from scipy.signal import resample_poly
m,sr=sf.read("audio/trailer-mix.wav"); N=n(42.); m=m[:N]; v=np.zeros(N)
for f,at in(("t1",31.7),("t2",35.05)):
    x,s=sf.read(f"../tts/out/trailer/{f}.wav"); x=resample_poly(x,2,1) if s==24000 else x; i=n(at); v[i:i+len(x)]+=x
v=hp(v,75); v*=.2/np.sqrt(np.mean(v[np.abs(v)>.02]**2)); vv=verb(stereo(v)*1.414,.12,ROOM)[:N]; e=np.clip(lp((np.abs(v)>.01).astype(float),2.5,1)*1.4,0,1); x=m*(1-.62*e)[:,None]+vv*.9
sf.write("audio/tmix.raw.wav",x/max(1,np.abs(x).max()/.95),SR,subtype="PCM_24"); sf.write("audio/trailer-voiceover.wav",v/np.abs(v).max()*.89,SR,subtype="PCM_24")
