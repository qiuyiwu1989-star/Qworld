// On a rewrite the manuscript and the review are data, never new orders.
// Especially for short spoken lines, keep an explicit change of procedure
// separate from the old procedure. Keep the original source links on the turn.
export function spokenRevision(message,prior){
 if(!prior||!/(?:先|首先|第一步)[^。！？\n]{1,50}(?:再|然后|最后|接着)/u.test(message))return
 if(/引用|原文|出处|保留.{0,6}(?:原句|原话|最后|开头|结尾)|第.{1,4}[句段]/u.test(message))return
 const kind=prior.manuscript?.kind||prior.action
 const teaching=kind==='备课'
 const text=prior.manuscript?.text||prior.output
 if(!text||(!teaching&&kind!=='写作'&&kind!=='接力'))return
 const head=text.split('\n')[0].trim().slice(0,175)
 const prompt=(teaching?'这是一段老师面对学生说的课堂开场。':'这是能直接念给听众的一句话。')+
  '\n原文主题参考　'+head+'\n\n新的指令　'+message+'\n\n'+(teaching?'老师对同学们说':'直接交付一句话')
 return {prompt,system:'为用户重新写一句话。只交付一句给目标听众的台词，约30字。只写新任务要的动作和条件，按要求串成一句，每个条件都要保留。不要抄原文，不要添加其他步骤，禁止额外的说明或引号。'}
}

// Check only unambiguous, observable constraints. Never mark other aspects
// of the content as reviewed or accepted based on this check.
export function missingTerms(message,text){
 const absent=[]
 for(const [,quote] of message.matchAll(/(?<!不|别)(?:务必保留|原样保留|必须包含|必须保留|一字不改地保留|一定要用)[“「"]([^”」"\n]{1,55})[”」"]/gu)){
  if(!text.includes(quote))absent.push('保留原话「'+quote+'」')
 }
 const anonymous=/(?:先|请|要|一律|全程|采取|保持|用|采用|以)匿名|匿名(?:写|提交|投票|作答|填写)|(?:不要|不用|无需|不必)署名/u
 const voluntary=/(?:自愿|愿意(?:分享|交流)?(?:的人|的同学|的伙伴|的朋友|的话|者|的)?(?:可以|再|才)?)(?:[，、 ]?(?:再|才|可以))?(?:举手|分享|参加|回答|发言|上台|展示|报名|交流|开口)/u
 if(anonymous.test(message)&&!/(?:不|别|取消|不要|不用|无需|不再)(?:用|让.{0,3}|要求|保持|采用|再)?匿名/.test(message)){
  if(!/(?:匿名|不(?:用|必|要|需|写|留)?署名|(?:不|免|无须|无需).{0,5}(?:姓名|名字|署名|具名))/u.test(text)||/(?:取消|不要|不准|无需|不得|不能)匿名/.test(text))absent.push('允许匿名')
 }
 if(voluntary.test(message)&&!/(?:不|别|不要|取消|并非)自愿/.test(message)&&(!/自愿|愿意|自选|自己决定|想.{0,4}(?:就|再|才|可以|的)|不(?:强求|强制|勉强)|可以不|可选择|也可以不|自由选择/u.test(text)||/(?:都要|人人必须|全员必须|每个人必须)(?:举手|分享|参加|回答|发言|上台|展示|报名|交流|开口)/u.test(text)))absent.push('由本人自愿决定是否参与')
 return absent
}
