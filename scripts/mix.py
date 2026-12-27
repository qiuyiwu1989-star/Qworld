"""Turn the private paired Sound exports into short, crossfaded in-game loops."""
from pathlib import Path
import wave,subprocess,os,shutil
ffmpeg=shutil.which('ffmpeg')
if not ffmpeg:
 from imageio_ffmpeg import get_ffmpeg_exe
 ffmpeg=get_ffmpeg_exe()
source=Path('local/audio')
for file in source.iterdir():
 k={11904044:'waltz.wav',846839:'waltz.dat',6528044:'shore.wav',464546:'shore.dat'}.get(file.stat().st_size)
 if k and not (source/k).exists():file.rename(source/k)
for song,n,fade in [('waltz',62,1.8),('shore',34,2.1)]:
 p=source/(song+'.wav')
 assert p.with_suffix('.dat').is_file()
 with wave.open(str(p)) as r:
  assert abs(r.getnframes()/r.getframerate()-n)<.01
 dest='src/audio/'+song+'.mp3'
 # Join the old end and beginning before compression, so the last sample
 # of the loop directly precedes the first sample.
 import math,array
 with wave.open(str(p)) as src:
  rate=src.getframerate()
  assert src.getsampwidth()==2 and src.getnchannels()==2
  data=array.array('h',src.readframes(src.getnframes()))
 frames=round(rate*fade)
 for i in range(frames):
  ratio=math.pi*i/(2*(frames-1))
  for ch in range(2):
   j=i*2+ch
   index=j-frames*2
   sample=data[index]*math.cos(ratio)+data[j]*math.sin(ratio)
   data[index]=max(-32768,min(32767,round(sample)))
 args=[ffmpeg,'-loglevel','error','-y','-f','s16le','-ar',str(rate),'-ac','2','-i','pipe:0','-c:a','libmp3lame','-b:a','160k',dest]
 subprocess.run(args,input=data[frames*2:].tobytes(),check=True)
 subprocess.run([ffmpeg,'-loglevel','error','-y','-i',dest,'-ss','5','-t','5','-ar','16000','-ac','1','local/'+song+'-check.wav'],check=True)
