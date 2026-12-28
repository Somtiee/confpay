# film.py module out.mp4 [audio|video|all] : renders the planned film in parallel parts
import sys,importlib,os,subprocess,time; sys.path.insert(0,"."); m=importlib.import_module(sys.argv[1]); from ed import *; out=sys.argv[2]; what=sys.argv[3] if len(sys.argv)>3 else "all"; t0=time.time(); voice(m.BE,m.SPEED,E+"/vo"); N=plan(m.BE); sec=N/30; print("seconds",round(sec,2),"cards",cards(m.BE),round(time.time()-t0)); w=E+"/work_"+sys.argv[1]; os.makedirs(w,exist_ok=True)
def srt(p):
    f=lambda s:"%02d:%02d:%02d,%03d"%(s//3600,s//60%60,s%60,round(s*1000)%1000); k=1
    with open(p,"w") as o:
        for b in m.BE:
            for t,a,e in subs(b): o.write(f"{k}\n{f(b.f0/30+a)} --> {f(b.f0/30+e)}\n{t}\n\n"); k+=1
srt(w+"/subtitles.srt")
if what in("all","audio"):
    import mix; sc={b.ch:b.f0/30 for b in m.BE if b.ch}; mus=m.music(mix,sec,sc,m.BE); mix.mix(m.BE,sec,mus,w+"/mix.wav",m.MARKS,getattr(m,"MG",.5),getattr(m,"DK",.55),stem=True); print("audio",round(time.time()-t0))
if what in("all","video"):
    import concurrent.futures as cf
    tgt=getattr(m,"PART",600); parts=[]; i=0
    while i<len(m.BE):
        j=i+1
        while j<len(m.BE) and (m.BE[j].f0-m.BE[i].f0<tgt or not(m.BE[j].shots[0].film)): j+=1
        parts.append((i,j)); i=j
    def go(p): f=f"{w}/p{p[0]:03d}.mp4"; render(m.BE,m.TH,p[0],p[1],f,extra=getattr(m,"extra",None),crf=getattr(m,"CRF","18")); return f
    with cf.ProcessPoolExecutor(4) as ex: fs=list(ex.map(go,parts))
    open(w+"/l.txt","w").write("".join(f"file '{f}'\n" for f in fs)); subprocess.run(["ffmpeg","-v","error","-y","-f","concat","-safe","0","-i",w+"/l.txt","-c","copy",w+"/video.mp4"],check=True); print("video",len(parts),round(time.time()-t0))
if os.path.exists(w+"/video.mp4") and os.path.exists(w+"/mix.wav"): subprocess.run(["ffmpeg","-v","error","-y","-i",w+"/video.mp4","-i",w+"/mix.wav","-c:v","copy","-c:a","aac","-b:a",getattr(m,"AB","256k"),"-ac","2","-movflags","+faststart","-metadata",f"title={m.TITLE}",out],check=True); print("done",os.path.getsize(out)/1e6)
