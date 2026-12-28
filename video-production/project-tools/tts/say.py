"""say.py lines.json outdir voice speed  : one wav per line, with exact pronunciation of our terms."""
import json, sys, os, re, soundfile as sf, numpy as np
from kokoro_onnx import Kokoro
D=os.path.dirname(os.path.abspath(__file__)); k=Kokoro(D+"/model/kokoro-v1.0.onnx",D+"/model/voices-v1.0.bin")
SP={"payroll":"pˈAˌɹOl","Payroll":"pˈAˌɹOl","CONFPAY":"kˈɑnfpˌA","cUSDCMock":"sˈi jˌuˌɛsdˌisˈi mˈɑk","cUSDC":"sˈi jˌuˌɛsdˌisˈi","USDC":"jˌuˌɛsˌdiˈsi","Zama":"zˈɑmə","FHE":"ˌɛfˌAʧˈi","BNB":"bˌiˌɛnbˈi","ERC-7984":"ˌiˌɑɹsˈi sˈɛvənti nˈIn ˈATi fˈɔɹ","MetaMask":"mˈɛTəmˌæsk","BscScan":"bˌiˌɛssˈi skˌæn","CSV":"sˌiˌɛsvˈi","AI":"ˌAˈI","Femi":"fˈɛmi","Amara":"əmˈɑɹə","Kenji":"kˈɛnʤi","Baobab":"bˈAəbˌæb","Tunde":"tˈundA","Gmail":"ʤˈimˌAl"}
def ph(text,lang):
    parts=re.split("("+"|".join(sorted(map(re.escape,SP),key=len,reverse=True))+")",text); out=""
    for p in parts:
        if p in SP: out+=SP[p]
        elif p.strip():
            q=k.tokenizer.phonemize(p,lang); lead=" " if p[0].isspace() else ""; tail=" " if p[-1].isspace() else ""; out+=lead+q.strip()+tail
    return out
def norm(p):  # espeak spelling to the one Kokoro was trained on
    for a,b in (("eɪ","A"),("aɪ","I"),("aʊ","W"),("ɔɪ","Y"),("oʊ","O"),("tʃ","ʧ"),("dʒ","ʤ"),("ː",""),("ɚ","əɹ"),("ɐ","ə"),("r","ɹ"),("ɬ","l"),("ʔ","t"),("̃","")): p=p.replace(a,b)
    return p
def say(text,voice,speed,lang="en-us"):
    a,sr=k.create(norm(ph(text,lang)),voice=voice,speed=speed,is_phonemes=True); return a,sr
if __name__=="__main__":
    L=json.load(open(sys.argv[1])); o=sys.argv[2]; os.makedirs(o,exist_ok=True)
    for i,t in L.items():
        a,sr=say(t,sys.argv[3],float(sys.argv[4])); sf.write(f"{o}/{i}.wav",a,sr); print(i,round(len(a)/sr,2))
