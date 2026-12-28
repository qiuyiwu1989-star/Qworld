import test from 'node:test'
import assert from 'node:assert/strict'
import {serviceEnv} from '../scripts/service-env.mjs'
import {startingProviders} from '../server.mjs'
import {localProbe} from '../src/bridge/qwen.js'

test('启动器保留显式关闭书架的选择，不传递无关的父进程选项',()=>{
 const example={PATH:'/usr/bin',HOME:'/Users/sample',USER:'sample',TMPDIR:'/tmp'}
 const fixed={...example,LANG:'zh_CN.UTF-8',TERM:'dumb'}
 const parent={...example,TERM:'unknown',USER_OPTION:'example',NODE_OPTIONS:'--version'}
 for(const value of [undefined,'0',1,'other'])assert.deepEqual(serviceEnv({...parent,YIVERSE_LIBRARY_MCP_DISABLED:value}),fixed)
 const disabled={YIVERSE_LIBRARY_MCP_DISABLED:'1'}
 assert.deepEqual(serviceEnv({...parent,...disabled}),{...fixed,...disabled})
 assert.notEqual(serviceEnv(parent),parent)
})

test('冷启动首屏按本机千问的真实状态显示，其他客户端仍在核对',()=>{
 const initial=startingProviders()
 const {checkedAt,...local}=initial.find(p=>p.name==='qwen')
 assert.deepEqual(local,localProbe())
 assert.ok(Number.isSafeInteger(checkedAt))
 const rest=initial.filter(p=>p.name!=='qwen')
 assert.equal(rest.length,2)
 assert.ok(rest.every(p=>p.checking&&!p.ready))
 const old=process.env.YIVERSE_QWEN_DISABLED
 try{
  process.env.YIVERSE_QWEN_DISABLED='1'
  assert.equal(startingProviders().find(p=>p.name==='qwen').ready,false)
 }finally{
  if(old===undefined)delete process.env.YIVERSE_QWEN_DISABLED
  else process.env.YIVERSE_QWEN_DISABLED=old
 }
})
