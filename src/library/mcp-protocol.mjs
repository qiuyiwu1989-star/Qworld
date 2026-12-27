// MCP resources and a single search tool backed by a fixed, in-memory library. URIs are identifiers,
// never successfully or unsuccessfully opened as paths. All responses are allowlisted.
const current = '2026-07-28'
const legacy = '2025-11-25'
const versions = [current, legacy]
const meta = 'io.modelcontextprotocol/'
const info = {name:'yiverse-library', version:'1.1.0', title:'懿世界 · 只读书架'}
const capabilities = {resources:{},tools:{}}
const prefix = 'yiverse://shelf/'
const mimeType = 'application/json'
const templates = [
  {name:'search',title:'检索公开资料',uriTemplate:prefix + 'search{?query,kind,limit,expand}',
   description:'query 必填，限定 120 字。kind 可选。limit 取 1 至 10。expand=true 时，原句无匹配才尝试关键词。',mimeType},
  {name:'cite',title:'查证引文',uriTemplate:prefix + 'cite/{id}{?query}',
   description:'以条目 id 取一段引文。可选 query 用于定位正文。field 为 text 表示书章原文，summary 表示条目摘要。',mimeType},
  {name:'item',title:'查看公开条目',uriTemplate:prefix + 'item/{id}',mimeType}
]
const errors = new Map([
  [-32700,'Parse error'],[-32600,'Invalid Request'],[-32601,'Method not found'],
  [-32602,'Invalid params'],[-32603,'Internal error'],[-32002,'Resource not found'],
  [-32022,'Unsupported protocol version']
])
export function rpcError(id,code,data) {
  return {jsonrpc:'2.0', id, error:{code,message:errors.get(code),...(data ? {data} : {})}}
}
function success(id,result,modern,cacheable=true) {
  const cache = cacheable ? {ttlMs:0,cacheScope:'private'} : {}
  return {jsonrpc:'2.0',id,result:modern ?
    {resultType:'complete',...cache,_meta:{[meta+'serverInfo']:info},...result} : result}
}
const object = p => !!p && typeof p === 'object' && !Array.isArray(p)
const only = (p,keys) => Object.keys(p).every(key => keys.includes(key))
const identifier = id => typeof id === 'string' && /^[a-z][a-z0-9-]{0,99}$/.test(id)
const pageSize = 24
const cursorAt = resource => Buffer.from(resource.uri).toString('base64url')
function card(item) {
  const {id,kind,title,summary,source,url} = item
  return {id,kind,title,summary,source,url,catalog:item.catalog === true}
}
function checkQuery(query) {
  if (typeof query !== 'string' || query.length > 120 || !query.isWellFormed()) return false
  const q = query.normalize('NFKC')
  return /[\p{L}\p{N}]/u.test(q) &&
    !/[\p{Cc}\p{Cf}\u2028\u2029\\/@#=]|\.{2}|%[a-f\d]{2}|\b1[3-9]\d{9}\b/iu.test(q) &&
    !/(?:https?|file|mailto|data|javascript):|www\.|(?:^|\s)\.env\b|(?:^|[^\w])[\w-]+\.(?:com|cn|dev|net|org|io|invalid)\b/iu.test(q) &&
    !/\b(?:api[_-]?key|access[_-]?token|token|password|secret|bearer|authorization|cookie)\b|(?:sk-|ghp_|github_pat_|xox[bp]-)[a-z0-9_-]{6,}|密钥|私钥|密码|口令/iu.test(q)
}
const toolName = 'search_library'
function searchTool(kinds) {
  return {
    name:toolName, title:'检索公开书架',
    description:'只查本机公开索引。返回来源和短引文，field=text 表示书章正文，summary 表示摘要。原句无匹配时可主动启用关键词拓展。请勿传入私人信息。',
    annotations:{readOnlyHint:true, destructiveHint:false, idempotentHint:true, openWorldHint:false},
    inputSchema:{
      type:'object', additionalProperties:false, required:['query'],
      properties:{
        query:{type:'string',minLength:1,maxLength:120,description:'公开主题或关键词，最多 120 字。不接收路径、网址或凭据。'},
        kind:{type:'string',enum:Object.keys(kinds).sort(),description:'可选的资料分类。'},
        limit:{type:'integer',minimum:1,maximum:10,default:5},
        expand:{type:'boolean',default:false,description:'直接检索无结果时，允许按关键词拓展并标出 matched。'}
      }
    },
    outputSchema:{
      type:'object', additionalProperties:false, required:['mode','items'],
      properties:{
        mode:{type:'string',enum:['exact','related','none']},
        items:{type:'array',maxItems:10,items:{
          type:'object',additionalProperties:false,
          required:['id','kind','title','summary','source','url','catalog','field','excerpt'],
          properties:{
            id:{type:'string'},kind:{type:'string'},title:{type:'string'},summary:{type:'string'},
            source:{type:'string'},url:{type:'string'},catalog:{type:'boolean'},matched:{type:'string'},
            field:{type:'string',enum:['text','summary']},excerpt:{type:'string',maxLength:156}
          }
        }}
      }
    }
  }
}
function toolError(text) {
  return {content:[{type:'text',text}],isError:true}
}
function parseUri(uri) {
  if (typeof uri !== 'string' || uri.length > 2000 || !uri.startsWith(prefix) ||
    /[\x00-\x20\x7f\\#]|\.\.|%(?![a-f\d]{2})/i.test(uri) || !uri.isWellFormed()) return
  const [path, search, ...extra] = uri.slice(prefix.length).split('?')
  if (extra.length || search === '') return
  const args = Object.create(null)
  for (const [name,value] of new URLSearchParams(search)) {
    if (!['query','kind','limit','expand'].includes(name) || Object.hasOwn(args,name) || value.includes('\uFFFD')) return
    args[name] = value
  }
  return {path,args}
}
function shelf(library) {
  const kinds = {}
  for (const {kind} of library.items) kinds[kind]=(kinds[kind] || 0)+1
  const resources = [
    {uri:prefix+'catalog',name:'catalog',title:'公开书架目录',mimeType},
    ...library.items.map(({id,title,kind,source}) => ({
      uri:prefix+'item/'+id, name:id, title, description:kind+' · '+source, mimeType
    }))
  ]
  const cursors = new Map()
  for (let n=pageSize;n<resources.length;n+=pageSize) cursors.set(cursorAt(resources[n]),n)
  function list(cursor) {
    const start = cursor === undefined ? 0 : cursors.get(cursor)
    if (start === undefined) return
    const end = start + pageSize
    const batch = {resources:resources.slice(start,end)}
    if (resources[end]) batch.nextCursor = cursorAt(resources[end])
    return batch
  }
  function search(args) {
    const {query,kind,limit=5,expand=false} = args
    if (!only(args,['query','kind','limit','expand']) || !checkQuery(query) ||
        (kind !== undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds,kind))) ||
        !Number.isInteger(limit) || limit<1 || limit>10 || typeof expand !== 'boolean') return
    const options = {kind, limit}
    const exact = library.search(query,options)
    if (exact.length) return {mode:'exact',items:exact.map(card)}
    const related = expand ? library.related(query,options) : []
    return {mode:related.length ? 'related' : 'none',
      items:related.map(({item,term}) => ({...card(item),matched:term}))}
  }
  function verified(id,query) {
    const ref = library.cite(id,query)
    if (!library.verify(ref)) throw new Error()
    return ref
  }
  function call(args) {
    const result = search(args)
    if (!result) return toolError('请只传公开关键词 query（1 至 120 字）、目录中的 kind、整数 limit（1 至 10）及布尔值 expand。请移除路径、网址、凭据和其他字段。')
    const items = result.items.map(item=>{
      const {field,excerpt} = verified(item.id,item.matched || args.query)
      return {...item,field,excerpt}
    })
    const structuredContent = {mode:result.mode,items}
    return {content:[{type:'text',text:JSON.stringify(structuredContent)}],structuredContent,isError:false}
  }
  function read(uri) {
    const parsed = parseUri(uri)
    if (!parsed) return
    const {path,args} = parsed
    if (path === 'catalog' && !Object.keys(args).length)
      return {total:library.items.length, kinds, scope:'仅公开资料。检索结果标出是否拓展关键词，目录链接可按标题定位。'}
    if (path === 'search') {
      if (args.limit!==undefined && !/^(?:[1-9]|10)$/.test(args.limit)) return
      if (args.expand!==undefined && !['true','false'].includes(args.expand)) return
      return search({...args,limit:Number(args.limit ?? '5'),expand:args.expand==='true'})
    }
    const [route,id,...rest] = path.split('/')
    if (!identifier(id) || rest.length || !['item','cite'].includes(route)) return
    if (!only(args,route==='cite' ? ['query'] : []) ||
      (args.query !== undefined && !checkQuery(args.query))) return
    const item = library.get(id)
    if (!item) return null
    if (route === 'item') return card(item)
    return {...verified(id,args.query),catalog:item.catalog === true}
  }
  return {list,read,call,tool:searchTool(kinds)}
}

export function createProtocol(library) {
  const resources = shelf(library)
  // This state is only consulted for 2025-11-25 handshake clients. Modern
  // calls stand on their own even when they share a transport with older calls.
  let phase = 'new'
  function handle(message) {
    if (!object(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
      !message.method || 'result' in message || 'error' in message) return rpcError(null,-32600)
    const {id,method,params={}} = message
    if (!Object.hasOwn(message,'id')) {
      if (method==='notifications/initialized' && phase==='offered' && object(params)) phase='ready'
      return
    }
    if (!Number.isSafeInteger(id) && !(typeof id==='string' && id.length <= 256 && id.isWellFormed())) return rpcError(null,-32600)
    const invalid = () => rpcError(id,-32602)
    if (!object(params)) return invalid()
    const {_meta={},...p} = params
    if (!object(_meta)) return invalid()
    const version = _meta[meta+'protocolVersion']
    const caps = _meta[meta+'clientCapabilities']
    const modern = version !== undefined || caps !== undefined
    if (modern) {
      if (typeof version !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(version) || !object(caps)) return invalid()
      if (version !== current) return rpcError(id,-32022,{supported:versions,requested:version})
    } else if (method==='initialize') {
      if (phase!=='new' || typeof p.protocolVersion!=='string' || !object(p.capabilities) ||
        !object(p.clientInfo) || typeof p.clientInfo.name!=='string' || typeof p.clientInfo.version!=='string') return invalid()
      phase='offered'
      return success(id,{protocolVersion:legacy,capabilities,serverInfo:info},false)
    } else if (method==='ping' && phase!=='new') {
      return success(id,{},false)
    } else if (phase!=='ready') return invalid()
    if (method==='server/discover' && modern) {
      return only(p,[]) ? success(id,{supportedVersions:versions,capabilities},true) : invalid()
    }
    if (method==='tools/list') {
      return only(p,[]) ? success(id,{tools:[resources.tool]},modern) : invalid()
    }
    if (method==='tools/call') {
      if (!only(p,['name','arguments']) || p.name!==toolName ||
          (p.arguments!==undefined && !object(p.arguments))) return invalid()
      return success(id,resources.call(p.arguments ?? {}),modern,false)
    }
    if (method==='resources/list' && only(p,['cursor'])) {
      const result = resources.list(p.cursor)
      return result ? success(id,result,modern) : invalid()
    }
    if (method==='resources/templates/list' && only(p,[])) return success(id,{resourceTemplates:templates},modern)
    if (method==='resources/read' && only(p,['uri'])) {
      const data = resources.read(p.uri)
      if (data === null && !modern) return rpcError(id,-32002)
      return data ? success(id,{contents:[{uri:p.uri,mimeType,text:JSON.stringify(data)}]},modern) : invalid()
    }
    if (['resources/list','resources/templates/list','resources/read'].includes(method)) return invalid()
    return rpcError(id,-32601)
  }
  return request => {
    try { return handle(request) }
    catch { return rpcError(request?.id ?? null, -32603) }
  }
}
