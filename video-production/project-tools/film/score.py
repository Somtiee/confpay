from synth import *; import sys
O="audio/"; D=42.
M=Track(D+4); F=Track(D+4)
# 0-5 darkness
t=T(16.2); c=140+500*np.clip((t-1)/14,0,1)**1.6+120*np.sin(TAU*t/8); M.add(saw(hz(26),t,c,(-8,0,8),.5)*np.minimum(t/3,1)[:,None]*np.clip((16.0-t)/.15,0,1)[:,None],0,.34); M.add(saw(hz(38),t,c*.8,(-6,6),.9)*np.minimum(t/5,1)[:,None]*np.clip((16.0-t)/.15,0,1)[:,None],0,.14); M.add(pad([57,62],6,500,3,2),1.5,.10)
for p in (.5,1.5,2.5,3.5,4.5): F.add(boom(1.2,62,36),p,.42); F.add(verb(tick(86),.6),p,.55); F.add(verb(tick(93),.6),p+.25,.2)
F.add(whoosh(1.3,.8,160,2600),.45,.34)
F.add(whoosh(1.1,.72),4.15,.5); F.add(boom(2),5.0,.55)
# 5-13 the ledger
beat=.5; k=5.
while k<12.99:
    i=round((k-5)/.25); q=[38,38,41,38,45,38,43,41][i%8]; M.add(pluck(q,.4,700+1500*(k-5)/8),k,.30+.10*((i%4)==0)); 
    if k>=7: F.add(hat(.018),k+.125,.05+.02*rng.random()); F.add(hat(.03),k,.045)
    k+=.25
for b in np.arange(9.8,13,.5): M.add(kick(),b,.5)
for i in range(90): F.add(stereo(tick(int(rng.choice([86,88,93,98,100])))[:,0]*1.4,rng.uniform(-.9,.9)),5+float(rng.random())*7.6,.12*rng.random()+.03)
M.add(pad([50,57,62,65],4.6,1100,1.2,1.2),5,.15); M.add(pad([46,53,58,62],3.6,1500,.8,.8),9.7,.18)
F.add(whoosh(1.7,.76,200,6500,(-1,.1)),8.55,.85); F.add(boom(2.4),9.8,.8); F.add(shimmer(2.6),9.8,.8)
# 13-16 the riser, then a breath
F.add(riser(2.88),13.0,1.15); F.add(whoosh(1.0,.7),12.5,.5)
for i,b in enumerate(np.concatenate([np.arange(13,14.5,.25),np.arange(14.5,15.5,.125),np.arange(15.5,15.85,.0625)])): F.add(tick(74+int(i*.55)),b,.32+.012*i); 
# 16 the logo
F.add(impact(),16,1.25); F.add(shimmer(3),16.05,.9); F.add(signature(),16.35,1.15); F.add(whoosh(2.0,.5,500,7000,(-.8,.8)),17.2,.30)
tb=T(3.2); M.add(np.tanh(saw(hz(34),tb,260+1500*np.exp(-tb/.5),(-12,-4,4,12),.8)*1.6)*env(tb,.02,1.3,0,.5)[:,None],16,.40)
M.add(pad([46,53,58,62,69],3.0,2100,.05,1.),16,.34); M.add(pad([41,53,57,60,69],2.7,1900,.5,.9),18.4,.32)
F.add(riser(1.5),19.5,.55)
# 21-31 five lines
chords=[(38,[50,57,62,65]),(34,[46,53,58,65]),(41,[53,57,60,69]),(36,[48,55,64,67]),(31,[43,55,58,65])]; beats=[]
for i,(b,ch) in enumerate(chords):
    a=21+2*i; F.add(impact(2.4),a,.62); F.add(whoosh(.9,.82,300,6500,((-.9,.9) if i%2 else (.9,-.9))),a+1.22,.6); M.add(pad(ch,2.1,2300,.03,.2),a,.30)
    for j in range(8): M.add(pluck(b+(12 if j in (3,6) else 0),.32,1500),a+j*.25,.44); M.add(pluck(ch[(j*2+1)%4]+12,.3,2600),a+j*.25+.125,.13)
    for j in range(4): M.add(kick(),a+j*.5,.95); beats.append(a+j*.5); F.add(hat(.05),a+j*.5+.25,.13)
    for j in range(8): F.add(hat(),a+j*.25,.06)
    for j in (1,3): M.add(clap(),a+j*.5,.26)
F.add(shimmer(1.8),27.0,.6)
# 31-42 the end
F.add(impact(),31,1.05); M.add(pad([38,50,57,62,66,69],5.0,1700,.05,1.8),31,.34); M.add(pad([38,45,57,62,64,69],7.0,1300,1.4,3.6),35,.34); t=T(9.5); M.add(saw(hz(26),t,190,(-6,6),.4)*env(t,.5,20,0,4.)[:,None],31,.24)
F.add(whoosh(1.2,.75),34.1,.45); F.add(signature(),35.05,1.25); F.add(boom(3,70,30),35.05,.55); F.add(whoosh(2.0,.5,500,7000,(-.8,.8)),37.4,.22); F.add(shimmer(2.6),37.6,.45)
m=verb(M.x,.20)[:len(M.x)]; m*=duck(D+4,beats,.42); f=F.x
def fin(x): x=hp(x,26)[:n(D)]; x[-n(1.6):]*=np.linspace(1,0,n(1.6))[:,None]**1.3; return x
m,f=fin(m),fin(f); g=.8/np.abs(m+f).max(); 
import os; os.makedirs(O,exist_ok=True); sf.write(O+"trailer-music.wav",np.tanh(m*g*1.5)/1.2,SR,subtype="PCM_24"); sf.write(O+"trailer-sfx.wav",np.tanh(f*g*1.5)/1.2,SR,subtype="PCM_24"); mix=np.tanh((m+f)*g*1.9); sf.write(O+"trailer-mix.wav",mix*.9,SR,subtype="PCM_24")
for nme,fn in dict(boom=boom,impact=impact,whoosh=whoosh,riser=riser,signature=signature,click=click,confirm=confirm,tick=tick,shimmer=shimmer,swell=swell,kick=kick,hat=hat).items(): save(f"{O}sfx/{nme}.wav",fn(),.7)
for a in range(0,42,3): r=mix[n(a):n(a+3)]; print(a,round(20*np.log10(np.sqrt((r**2).mean())+1e-9),1),end=" | ")
