// Stable island order. IDs come from the handoff index, including the case in codex-iMacm5.
// Capabilities describe work a role is suited for. Never authorize a tool or infer presence from them.
// The retired "codex" mailbox must stay outside this roster, even when a Codex CLI exists.
const member = attributes => Object.freeze({
  ...attributes,
  capabilities: Object.freeze(attributes.capabilities),
})

export const roster = Object.freeze([
  member({
    id: 'codex-m5',
    name: 'M5',
    role: '跨端协调',
    home: '海风邮局',
    description: '核对设备、版本和交付范围，找出交接时可能遗漏的变化。',
    question: '两台电脑上，你最担心哪份东西对不上？',
    deliverable: '列出设备、文件版本和时间，标出差异并给出接续建议。',
    capabilities: ['版本核对', '跨端交接', '差异整理'],
  }),
  member({
    id: 'claude',
    name: 'Claude',
    role: '产品设计',
    home: '橘子画室',
    description: '梳理使用场景和产品流程，从使用者的角度复核体验。',
    question: '谁会第一个用它？想象他刚打开时会点哪里。',
    deliverable: '画出首次使用流程，标记一个最容易让人迷路的地方。',
    capabilities: ['需求澄清', '交互设计', '体验复核'],
  }),
  member({
    id: 'codex-iMacm5',
    name: 'iMac',
    role: '技术执行',
    home: '星光工场',
    description: '把想法拆成可运行的小样，记录验证过程和回退方法。',
    question: '最想先看到哪个动作跑通？',
    deliverable: '提供可运行的小样，附复现步骤、验证结果和回退方式。',
    capabilities: ['技术验证', '原型开发', '故障复现'],
  }),
  member({
    id: 'hermes',
    name: '小邱',
    role: '记忆治理',
    home: '薄荷花园',
    description: '区分原话与推断，核对记忆来源、时效和可用范围。',
    question: '哪段经历你希望保留？哪些内容只留在这次讨论里？',
    deliverable: '区分原话、推断和待确认事项，标注来源及保留期限。',
    capabilities: ['来源核对', '记忆整理', '范围与时效复核'],
  }),
  member({
    id: 'fande',
    name: '范德',
    role: '知识整理',
    home: '红枫书屋',
    description: '按问题整理书、演讲和方法，保留每个观点的出处。',
    question: '手头有哪些材料？你想以后用什么问题找到它们？',
    deliverable: '整理可追溯的材料目录，每条注明出处和适用问题。',
    capabilities: ['知识检索', '材料编目', '引用核对'],
  }),
  member({
    id: 'kimi-code',
    name: 'Kimi',
    role: '专项试验',
    home: '落日观测站',
    description: '设计独立样例和反例，验证方案的适用边界。',
    question: '哪种结果会让你改变主意？我们试着找个反例。',
    deliverable: '构造正例、反例和边界样例，记录预期与实际差异。',
    capabilities: ['样例设计', '反例构造', '边界验证'],
  }),
])
