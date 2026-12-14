import { blank, addRow, version, key } from './model.ts'
export function demo() {
  const d = blank()
  d.demo = true
  addRow(
    d,
    'info',
    {
      name: ['陈远航', 'Ethan Chen'],
      title: ['技术负责人', 'Engineering Lead'],
      city: ['上海', 'Shanghai'],
      phone: '138 0000 8620',
      email: 'ethan@example.com',
      url: 'github.com/ethan-example',
    },
    'info',
  )
  addRow(
    d,
    'summary',
    {
      desc: [
        '拥有 10 年互联网行业经验，专注于分布式系统架构、金融科技与 AI 产品研发。擅长从零搭建技术团队，推动核心业务落地。',
        'Engineering leader with 10 years of experience building distributed systems, fintech products and AI applications. Experienced in growing teams from scratch and delivering business-critical software.',
      ],
    },
    'summary',
  )
  addRow(
    d,
    'strength',
    {
      desc: [
        '具备跨团队协作与技术战略规划经验，兼顾系统可靠性与研发效率。',
        'Skilled in cross-team collaboration and technology strategy, balancing reliability with development speed.',
      ],
    },
    'strength',
  )
  for (const [skill, level, years] of [
    ['Go', '精通', '8'],
    ['Python', '熟练', '6'],
    ['Java', '精通', '10'],
    ['Kubernetes', '熟练', '5'],
    ['Kafka', '熟练', '5'],
    ['LangChain', '熟悉', '2'],
  ])
    addRow(d, 'skill', { skill, level, years })
  addRow(d, 'work', {
    company: ['星海科技有限公司', 'Starsea Technology'],
    role: ['技术总监', 'Engineering Director'],
    from: '2021-06',
    team: ['技术中心', 'Engineering'],
    report: 'CEO',
    desc: [
      '带领 35 人研发团队建设实时交易平台，负责架构演进与研发管理。\n推动微服务改造，将核心服务可用性提升至 99.99%。',
      'Led a team of 35 engineers building a real-time trading platform. Migrated core services to microservices and improved availability to 99.99%.',
    ],
  })
  addRow(d, 'work', {
    company: ['云帆网络科技', 'Yunfan Networks'],
    role: ['高级后端工程师', 'Senior Backend Engineer'],
    from: '2016-07',
    to: '2021-05',
    report: 'CTO',
    desc: [
      '设计分布式订单系统和消息中间件，保障高峰期交易稳定。',
      'Designed distributed order processing and messaging services to handle peak transaction loads.',
    ],
  })
  const p = addRow(d, 'project', {
    project: ['智能客服 Agent 平台', 'AI Support Agent'],
    role: ['技术负责人', 'Tech Lead'],
    from: '2024-03',
    tech: 'Python, RAG, LangGraph',
    desc: [
      '搭建检索增强生成与多智能体协作流程，支持多轮对话和业务工具调用。',
      'Built retrieval and multi-agent workflows with multi-turn conversations and tool use.',
    ],
  })
  const q = addRow(d, 'project', {
    project: ['高性能合约交易系统', 'Derivatives Trading System'],
    role: ['架构师', 'Architect'],
    from: '2022-01',
    to: '2024-02',
    tech: 'Go, Kafka, Redis',
    desc: [
      '负责撮合与清算模块的架构设计，降低交易延迟。',
      'Designed low-latency order matching and settlement modules.',
    ],
  })
  const r = addRow(d, 'project', {
    project: ['实时风险决策引擎', 'Real-Time Risk Engine'],
    role: ['研发负责人', 'Engineering Lead'],
    from: '2021-06',
    to: '2022-05',
    tech: 'Java, Flink',
    desc: [
      '构建实时风控规则与监控体系，提升异常交易识别能力。',
      'Built real-time risk rules and monitoring to detect abnormal transactions.',
    ],
  })
  addRow(d, 'edu', {
    school: ['上海交通大学', 'Shanghai Jiao Tong University'],
    major: ['计算机科学与技术', 'Computer Science'],
    from: '2012-09',
    to: '2016-06',
    degree: ['本科', 'BSc'],
  })
  d.versions = [
    ['CTO · 技术管理', '首席技术官 CTO', 'Chief Technology Officer', q],
    ['后端开发工程师', '高级后端开发工程师', 'Senior Backend Engineer', q],
    ['AI Agent 开发', 'AI Agent 开发工程师', 'AI Agent Engineer', p],
    ['风控系统架构师', '风控系统架构师', 'Risk Systems Architect', r],
    ['合约交易开发', '合约交易系统工程师', 'Derivatives Engineer', q],
  ].map(([name, zh, en, first], i) => {
    const v = version(name, i)
    v.over[key('info', 'title')] = { zh, en }
    v.order = [first, ...[p, q, r].filter((id) => id !== first)]
    v.star = i < 2
    v.time -= [10, 120, 1440, 4320, 7200][i] * 60000
    return v
  })
  return d
}
