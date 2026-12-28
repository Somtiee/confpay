import sys,json,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+"/../tts"); import soundfile as sf, numpy as np; from say import say
j,i,n,sp,v=sys.argv[1:]; L=list(json.load(open(j)).items())[int(i)::int(n)]
for f,t in L:
    a,sr=say(t,v,float(sp)); a=np.asarray(a,np.float32); k=np.where(np.abs(a)>.012)[0]; a=a[max(0,k[0]-int(.03*sr)):k[-1]+int(.09*sr)]; m=int(.012*sr); a[:m]*=np.linspace(0,1,m); a[-m*3:]*=np.linspace(1,0,m*3); sf.write(f+".tmp.wav",a,sr); os.rename(f+".tmp.wav",f)
