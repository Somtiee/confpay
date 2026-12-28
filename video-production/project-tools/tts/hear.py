"""hear.py file.wav...  : what a listener understands."""
import sys, glob, os, numpy as np, soundfile as sf, sherpa_onnx, subprocess, tempfile
D=os.path.dirname(os.path.abspath(__file__)); m=glob.glob(D+"/asr/sherpa-onnx-whisper-*")[0]; b=glob.glob(m+"/*-encoder.int8.onnx")[0].replace("-encoder.int8.onnx","")
r=sherpa_onnx.OfflineRecognizer.from_whisper(encoder=b+"-encoder.int8.onnx",decoder=b+"-decoder.int8.onnx",tokens=b+"-tokens.txt",num_threads=3)
def hear(p,a=None,d=None):
    c=["ffmpeg","-v","error"]+(["-ss",str(a),"-t",str(d)] if a is not None else [])+["-i",p,"-ac","1","-ar","16000","-f","f32le","-"]; x=np.frombuffer(subprocess.run(c,capture_output=True).stdout,np.float32); s=r.create_stream(); s.accept_waveform(16000,x); r.decode_stream(s); return s.result.text.strip()
if __name__=="__main__":
    for p in sys.argv[1:]: print(os.path.basename(p),"|",hear(p))
