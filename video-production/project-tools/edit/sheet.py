# sheet.py module out.png [from beat] [to beat] : one still per shot (late in the shot)
import sys,importlib,os,glob,subprocess; sys.path.insert(0,"."); m=importlib.import_module(sys.argv[1]); from ed import *; voice(m.BE,m.SPEED,E+"/vo"); n=plan(m.BE); a,b=(int(x) for x in(sys.argv[3:5] or (0,len(m.BE)))); BE=m.BE[a:b]; print("total",round(n/30,1),"new cards",cards(BE)); d=E+"/stills_"+os.path.basename(sys.argv[2])[:-4]; os.makedirs(d,exist_ok=True); [os.remove(f) for f in glob.glob(d+"/*")]
import concurrent.futures as cf
def go(i):
    for sh in m.BE[i].shots:
        if not sh.film:
            try: resolve(sh)
            except Exception as e: print(i,"!!",str(e)[:700]); sh.Z=None; sh.Z0=None; sh.C=[]
    fr=[int(sh.f0+(sh.f1-sh.f0)*.82) for sh in m.BE[i].shots]; render(m.BE,m.TH,i,i+1,d,only=fr,extra=getattr(m,"extra",None))
with cf.ProcessPoolExecutor(4) as ex: list(ex.map(go,range(a,b)))
f=sorted(glob.glob(d+"/*.jpg")); subprocess.run(["montage","-label","%t"]+f+["-tile","4x","-geometry",("480x270" if len(f)>24 else "600x338")+"+4+4",sys.argv[2]]); print(len(f))
