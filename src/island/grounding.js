// A model has no access to the personal ledger. A real status answer must
// come from the read-only tool. If scope is unclear, ask before reading.
const hasWork=/手[帐账头上]|任务|工作|活儿|活计|委托|进[度展]|手里.{0,6}(?:事|活)|走到哪|做到哪|做完|验收|完成|采纳|待办|交付|受阻|搁着|等[着了]?我|拍板|审[查阅稿]|卡[住在着]|未做|待[审批]|催一下|哪几件|哪些事|还[没剩]/
const advance=/(?:手头|大家|大伙|活儿|伙伴|委托|任务|案子|项目|工作|稿子|手[帐账]).{0,24}(?:做到哪|走到哪|进[度展](?:如何|怎样|怎么样|到哪)|有什么进[度展]|卡在|等我|卡住|到哪一步|完成了没|还有多少)|(?:还有哪些|还有什么|有没有|有多少).{0,20}(?:卡在我|等我(?:看|过目|点头|决定|拍板)|要我(?:看|过目|点头|决定|拍板))/
export const declineRecords=s=>/(?:不要|不用|先别|别|无需|不必|不准).{0,7}(?:查|看|读|翻|打开|提取|调取|用|访问|展示|透露|提到|显示|说出).{0,12}(?:手[帐账]|工作|我的|进度|项目|委托|任务|记录|历史|稿子|标题)/.test(s)
export function statusRoute(message,action){
 if(declineRecords(message))return action==='进度'?'追问':''
 if(action==='进度')return hasWork.test(message)?'进度':'追问'
 // Route obvious requests for live information away from free generation.
 if(!['闲聊','追问'].includes(action)||/假设|例如|举例|模拟|假如|写一|帮我写|怎么做|怎么问|如果|别去看|不要看|[「“]/.test(message))return ''
 return advance.test(message)?'进度':''
}

// Prevent unbacked assertions when the free-form lane slipped past intent
// selection. A rejected reply is neither shown as a result nor kept.
export function inventedReport(text){
 return /(?:^|[。！？\n])[^。！？\n]{0,14}(?:我(?:们)?|小邱|范德|Kimi|Claude|iMac|M5|这边|系统)(?:这边|刚|已经|现已|在|帮你|替你|为你|又|才|刚才|刚刚|已|查了下){1,5}(?:查[了到过看完]|核对|检[查索]|读[取过了]|调[出取]|翻[开了看过]|盘点|看[到过了完])[^。！？\n]{0,28}(?:手[帐账]|委托|待办|项目|工作记录|任务|进度|团队|交接)|(?:你|岛主|手[帐账]|目前|现在)(?:这里|那边|手上|手头|名下|这边|里|中|的|还有|有|已有|尚有|共有|现在){1,5}\s*[零一两二三四五六七八九十\d]+\s*[件份项个张]\s*(?:待|委托|任务|稿子|草稿|受阻|未[交完])/iu.test(text)
}
export const companionSpot=s=>/(?:喜欢|爱去|最常去|想去|想待|想坐|最想待).{0,12}(?:哪[里儿个一]|什么地[方点])|(?:岛上|小岛).{0,14}(?:休息|透气|发呆|坐坐|坐会|坐一会|歇会|歇一会)/.test(s)
export const fromLife=s=>/(?:我|今天|昨天|上午|下午|刚才|早上|刚刚|刚在).{0,30}(?:看[见到]|遇[到见上]|瞧见|路过|碰到|听[说到见]|发现|吃到|经过|去了|去过|拍了|走过|偶遇)/.test(s)&&!/虚构|编个故事|想象|假设|写.{0,7}小说/.test(s)
export const twoSides=s=>/各站|各执|正反|站两边|一正一反|相反|辩论|辩一辩|支持.{0,12}反对|反对.{0,12}支持/.test(s)
export const measurable=s=>/(?:每天|所有|一定|百分之|保证|每次|永远|从不|省出?|(?:减少|节省|增加|提升|提高|降低|缩短).{0,6}[一二两三四五六七八九十\d%]|[%％]|[一二两三四五六七八九十\d]+(?:倍|小时|分钟|万人|秒钟))/.test(s)

// For an opening based on an actual observation, keep a single clean account.
// Do not force a quotation when the author wants redaction or a different voice.
export function witnessedOpening(message){
 if(!fromLife(message)||!/(?:起|来|写|发|想|弄|给).{0,10}(?:开头|个头|开个头|开场白|起头)/.test(message))return
 if(/(?:别|不要|不用|不想|不许|不能|不要再|不必|去掉|避开|不准|禁止|隐藏|隐去|省略|删|调整|只写|换|改|匿名|化名|保密|脱敏|引用|一字不改|第三人称|标题|反问|设问|写成|只要|别提|重点|续写|原文|条款|押韵|必须|保留|不要动)/.test(message.replace(/(?:别|不要|不用)(?:太|过分)?(?:煽情|夸张|渲染|感伤|矫情)/g,'')))return
 const parts=message.split(/[。！？!?；\n]/).map(t=>t.trim()).filter(Boolean)
 if(parts.length>2)return
 const fact=parts.find(t=>fromLife(t))
 if(!fact)return
 const cut=fact.replace(/[，,]\s*(?:我|能不能|打算|准备|考虑|想要|想|请|麻烦|能否|给我|帮我|帮忙|让我|我要|要|写|拟|来){1,4}.{0,15}(?:想发|发|写|分享|起|开头|开场白).{0,65}$/,'').trim()
 if(cut.length<6||cut.length>145||!fromLife(cut)||/(?:朋友圈|发条|开头|起个头|帮我|小红书|微博|你能|能否|请写|开场白|公众号|[“”「」〈〉]|https?:\/\/|\d{7})/.test(cut))return
 if(parts.some(t=>t!==fact&&!/(?:开头|起个头|帮我|写|口吻|语气)/.test(t)))return
 return cut+'。'
}
export const curiousLine='请续写。给一个温和、朴素、不夸张的疑问句，内容聚焦原文。只包含原文里提到的事物。比如“楼下那家书店开了五年。”可以问“五年里，有多少人在这里买了第一本书？”'
