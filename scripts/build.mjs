import {execFileSync} from 'node:child_process'
import {build} from 'esbuild'
import {mkdirSync,copyFileSync,readFileSync,writeFileSync} from 'node:fs'
import './roadmap.mjs'
mkdirSync('dist',{recursive:true})
const files=['index.html','app.css','favicon.svg']
for(const f of ['visit.html','visit.css'])copyFileSync('src/visit/'+f,'dist/'+f)
const tour=await build({entryPoints:['src/visit/visit.js'],platform:'browser',target:'es2022',bundle:true,minify:true,format:'esm',outfile:'dist/visit.js',legalComments:'eof',metafile:true,write:false,logOverride:{'import-is-undefined':'error'}})
if(Object.keys(tour.metafile.inputs).some(p=>!/^node_modules\/three\/|^src\/(visit\/visit\.js|world\/(navigation|traveller)\.js|rooms\/(kit|furniture)\.js|voyage\/[^/]+\.js)$/.test(p)))throw Error('参观窗口只能包含场景和固定文案。'+Object.keys(tour.metafile.inputs).join(','))
writeFileSync('dist/visit.js',tour.outputFiles[0].contents)
for(const f of files)copyFileSync('src/interface/'+f,'dist/'+f)
writeFileSync('dist/app.css',['app','conversation','archipelago'].map(name=>readFileSync('src/interface/'+name+'.css','utf8')).join('\n'))
for(const f of ['fallback.webp',...Array.from({length:6},(_,i)=>'face-'+i+'.png')])copyFileSync('src/interface/assets/'+f,'dist/'+f)
for(const n of ['shore','waltz'])copyFileSync('src/audio/'+n+'.mp3','dist/'+n+'.mp3')
const result=await build({entryPoints:['src/interface/main.js'],platform:'browser',target:'es2022',bundle:true,minify:true,format:'esm',outfile:'dist/app.js',legalComments:'eof',metafile:true,write:false,logOverride:{'import-is-undefined':'error'}})
const privateSources=Object.keys(result.metafile.inputs).filter(k=>/^(?:local\/|src\/(?:bridge\/|runtime\/(?:store|engine|work)))/.test(k))
if(privateSources.length)throw Error('打包不允许包含本机资料或后端代码')
writeFileSync('dist/app.js',result.outputFiles[0].contents)
const js=readFileSync('dist/app.js')
console.log('客户端 '+Math.round(js.length/1024)+' KB · '+Object.keys(result.metafile.inputs).length+' 个模块')
writeFileSync('dist/Three-LICENSE.txt',readFileSync('src/world/Three-LICENSE.txt'))


// Only the portable reader and its public instructions. Never zip an identity or working directory.
copyFileSync('docs/设备接力.md','dist/README.md')
const toolFiles=['src/device/cli.mjs','src/device/wire.mjs','dist/README.md']
writeFileSync('dist/device.zip',execFileSync('zip',['-jq','-',...toolFiles]))
writeFileSync('dist/release',JSON.parse(readFileSync('package.json','utf8')).version+'\n')
