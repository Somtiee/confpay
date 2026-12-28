import sys,importlib; sys.path.insert(0,"."); m=importlib.import_module(sys.argv[1]); from ed import *; voice(m.BE,m.SPEED,E+"/vo"); n=plan(m.BE); print("total",round(n/30,2),"words",sum(len(t.split()) for b in m.BE for t in b.say))
for b in m.BE: print(round(b.f0/30,1),round(b.n/30,1),b.ch or "",[ (s.clip,round((s.f1-s.f0)/30,1),round(speed(s),1)) for s in b.shots]) if len(sys.argv)<3 else 0
