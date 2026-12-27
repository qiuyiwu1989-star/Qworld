import test from 'node:test'
import assert from 'node:assert/strict'
import {serviceEnv} from '../scripts/service-env.mjs'

test('启动器保留显式关闭书架的选择，不传递无关的父进程选项',()=>{
 const example={PATH:'/usr/bin',HOME:'/Users/sample',USER:'sample',TMPDIR:'/tmp'}
 const fixed={...example,LANG:'zh_CN.UTF-8',TERM:'dumb'}
 const parent={...example,TERM:'unknown',USER_OPTION:'example',NODE_OPTIONS:'--version'}
 for(const value of [undefined,'0',1,'other'])assert.deepEqual(serviceEnv({...parent,YIVERSE_LIBRARY_MCP_DISABLED:value}),fixed)
 const disabled={YIVERSE_LIBRARY_MCP_DISABLED:'1'}
 assert.deepEqual(serviceEnv({...parent,...disabled}),{...fixed,...disabled})
 assert.notEqual(serviceEnv(parent),parent)
})
