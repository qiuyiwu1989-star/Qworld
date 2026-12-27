// A single utterance goes in via stdin. This process has no API, microphone,
// path arguments or inherited user settings and exits after the transcript.
const {OfflineRecognizer}=require('../../local/offline/speech/node_modules/sherpa-onnx-node')
const path=require('node:path')
const dir=path.resolve(__dirname,'../../local/offline/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17')
const audio=require('node:fs').readFileSync(0)
if(audio.length<12800||audio.length>640000||audio.length%2)process.exit(1)
const samples=new Float32Array(audio.length/2)
for(let i=0;i<samples.length;i++)samples[i]=audio.readInt16LE(i*2)/32768
audio.fill(0)
const recognizer=new OfflineRecognizer({
 featConfig:{sampleRate:16000,featureDim:80},
 modelConfig:{senseVoice:{model:path.join(dir,'model.int8.onnx'),language:'zh',useInverseTextNormalization:1},
  tokens:path.join(dir,'tokens.txt'),numThreads:2,provider:'cpu',debug:0},
 decodingMethod:'greedy_search'
})
const stream=recognizer.createStream()
stream.acceptWaveform({sampleRate:16000,samples})
recognizer.decode(stream)
const result=recognizer.getResult(stream)
samples.fill(0)
process.stdout.write(JSON.stringify({text:(result.text||'').replace(/<\|[^<>]*\|>/g,'').trim()}))
