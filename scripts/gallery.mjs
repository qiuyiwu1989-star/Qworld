// Only curate reviewed footage from an isolated island, with no access to personal work.
import {copyFileSync,readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.umask(0o077)
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const pages=[
 ['island-spring','风铃岛','先认识一个伙伴','点地面走过去，或直接点居民的名字。可以先和他聊几句，点对话里的头像就能看分工。','点伙伴的名字 → 看分工','03'],
 ['real-meet','当面聊','见面就说想做的事','“下周要讲 AI 教育，先请范德从我的书里找依据，Claude 写一个让学生主动提问的开场，再让 Kimi 挑错。”这段实操就从这句话开始。','点伙伴的名字，或按 / 键开口','05'],
 ['real-mail','等回信','去海边走走，等一封回信','伙伴忙的时候可以继续逛。Kimi 的名签旁亮起「回信」，点下方「有回信」就能回到这次谈话。','我去逛逛，等你回信 → 有回信','19'],
 ['real-team','一起做','初稿里还有什么没想到','Claude 想让学生和同桌交换问题。Kimi 提醒，有的孩子怕问得笨，可能把最困惑的那句话藏起来。两位伙伴这次都用本机千问。','先读两份意见 → 看出处','25'],
 ['real-proof','查原文','回到书里核对','范德找到了《AI 教育》里孩子跟 AI 说“我没想法”的那一段。先读上下文，再判断它能不能支持今天的做法。','看出处 → 在书架里看','31'],
 ['real-reply','当面改稿','这次让孩子自己决定','你说“先匿名写，愿意的人再分享”。执笔人把新要求放进一句能直接念的开场白。分别收下两稿，就能再回去看这次修改。','接着聊 → 收进手帐 → 打开这一稿','28'],
 ['journey-webkit-gathered','广场集合','带着问题来见面','广场上能集合六位常住伙伴。选几位搭档，看看每个人关注的问题。单纯集合不会调用模型。','岛民 → 组建小队 → 广场集合','23'],
 ['island-search','红枫书屋','为一堂课找例子','搜“自主提问”。没有整句时，会标出实际命中的关键词。打开章节核对上下文，再选择要交给谁的材料。','书架 → 书章 → 交给范德核对','10'],
 ['journey-webkit-council','议事厅','让不同意见都留下来','先写一份自己的判断。每位伙伴分别回答，初判只留在你的手帐。点击桌旁的成员，回看每一席的发言。','手帐 → 议事厅 → 开圆桌','27'],
 ['crew-plaza','广场新伙伴','新伙伴也能来广场了','广场左侧的手帐伙伴是演练岗位阿榆。转正后，他既能独自来见你，也能与常住居民一起集合。点名字看职责，点「开始圆桌」让这支小队讨论。','岛民 → 组建小队 → 广场集合','23'],
 ['crew-table','新成员','给新岗位留一个座位','示例岗位“阿榆”独自完成试岗并获采纳，转正后加入圆桌。新岗位有手帐造型的客席，可以点开看发言。','岛民 → 登记新岗位 → 试做一份','16'],
 ['crew-direction','组织网络','看一份稿子怎样传下去','这次演练里，Claude 岗交给阿榆一份草稿。点箭头回到当时挑选的稿件，再打开阿榆的接续单。两边都保留原记录。','手帐 → 我的组织网络 → 跨单交接','54'],
 ['voyage-reading','问津岛','在灯塔下读一章','点图书灯塔找资料，或坐到露天读书会。读完后，去右边的小屋写下今天想留下的一句话。','手帐 → 码头与邻岛 → 问津岛','31'],
 ['voyage-makers','工匠岛','把想法带进工坊','风车工坊里可以试工具。任务完成后，决定要采纳哪一稿。只有你确认的作品才会进入正式成果展。','手帐 → 码头与邻岛 → 工匠岛','37'],
 ['voyage-memories-night','拾光岛','在天文台看这周的自己','翻旅行相册，整理记忆，回看改变过的判断。天文台用实际发生的事生成里程碑。散步和演练都不计分。','手帐 → 码头与邻岛 → 拾光岛','49'],
 ['journey-webkit-home','我的家','给今天留一件小事','回家给窗台添一盆花。把最想弄清楚的一件事写进心愿，它会留在手帐首页，等你下次再来。','回家 → 换布置 → 写进手帐','09'],
 ['island-moon','月下风铃岛','慢下来，听一会儿海','昼夜跟随本机时间，也能自己切换。海浪声和岛上小曲互相独立，第一次上岛保持安静。','右上角设置 → 声音和朗读','42'],
 ['island-buildboard','建设手帐','去试一项，记下哪里不顺','每一项都有做法和目标。试用意见只留在本机。遇到卡点，整理成一份能复现的改进单，改好后再亲自验证。','手帐 → 建设手帐 → 首周体验','64']
]
mkdirSync('预览',{recursive:true})
for(const [src,name] of pages){
 if(!existsSync('local/'+src+'.png'))throw Error('缺少隔离预览 '+src)
 copyFileSync('local/'+src+'.png','预览/'+name+'.png')
}
if(existsSync('local/lesson.mp4'))copyFileSync('local/lesson.mp4','预览/跟伙伴做一件事.mp4')
copyFileSync('src/interface/favicon.svg','预览/岛屿.svg')
const html=readFileSync('src/guide/index.html','utf8').replace('/* PLACES */[]',JSON.stringify(pages.map(p=>p.slice(1))).replaceAll('<','\\u003c'))
writeFileSync('预览/上岛图鉴.html',html)
console.log('图鉴已收录 '+pages.length+' 幅岛上实景。')
