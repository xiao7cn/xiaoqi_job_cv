// Self-contained because Chrome serializes this function into the active tab.
export async function apply(task, pdf, submit) {
  const sites = {
    BOSS直聘: ['zhipin.com', /^(立即沟通|立即应聘|投递简历)$/],
    猎聘: ['liepin.com', /^(投递简历|立即投递|申请职位|立即应聘)$/],
    'JobsDB 香港': ['hk.jobsdb.com', /^(quick apply|apply now|apply|立即申請)$/i],
    CTgoodjobs: ['ctgoodjobs.hk', /^(apply now|quick apply|立即申請|申請職位)$/i],
  }
  const site = sites[task.site]
  const matches = () =>
    site &&
    location.protocol === 'https:' &&
    (location.hostname === site[0] || location.hostname.endsWith('.' + site[0])) &&
    new URL(task.url).href === location.href &&
    location.pathname !== '/'
  if (!matches()) return '任务与页面不匹配。请打开记录中的完整职位链接。'
  const visible = (x) =>
    x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden' && !x.disabled
  const content = (x) => x.innerText?.trim() || x.value?.trim() || ''
  const controls = 'button,[role="button"],a,input[type=submit]'
  const find = (root, re) =>
    Array.from(root.querySelectorAll(controls)).filter((x) => visible(x) && re.test(content(x)))
  const dialog = () =>
    Array.from(document.querySelectorAll('dialog,[role=dialog],.modal,.dialog-wrap,.ant-modal'))
      .filter(visible)
      .at(-1)
  const blocked = () =>
    document.querySelector('input[type=password]')?.checkVisibility() ||
    /扫码登录|请先登录|安全验证|驗證碼|sign in to apply|captcha/i.test(
      (dialog() || document.body).innerText,
    )
  const pause = (ms) => new Promise((r) => setTimeout(r, ms))
  if (blocked()) return '请先手动登录并完成验证。'
  if (submit && document.documentElement.dataset.arkAttempt === location.href)
    return '此页已尝试投递，请先核对平台状态。'
  const final =
    /^(确认投递|确定投递|提交申请|提交申請|確認申請|submit application|send application|submit your application)$/i
  const scope = () => dialog() || document
  const form = () =>
    Array.from(scope().querySelectorAll('form')).find(
      (x) =>
        visible(x) &&
        (find(x, final).length === 1 || x.querySelector('input[type=file][accept*="pdf" i]')),
    )
  let clicked = false
  if (submit && !dialog() && !form() && !find(document, final).length) {
    const start = find(document, site[1])
    if (start.length !== 1) return '未找到唯一的投递入口，请手动打开申请表。'
    const action = content(start[0])
    document.documentElement.dataset.arkAttempt = location.href
    start[0].click()
    if (action === '立即沟通') return '已点击立即沟通。请在对话中确认是否需要发送简历。'
    clicked = true
    for (let i = 0; i < 20 && !dialog() && !form() && !find(document, final).length; i++)
      await pause(150)
  }
  if (!matches() || blocked()) return '页面已变化，请手动继续。'
  const modal = dialog()
  const root =
    modal && (find(modal, final).length || modal.querySelector('input[type=file]')) ? modal : form()
  if (!root)
    return clicked ? '已点击申请入口，请在网站核实结果或继续下一步。' : '请先打开该职位的申请表单。'
  let count = 0,
    attached = false
  const patterns = {
    email: /e-?mail|邮箱|郵箱|電郵/,
    phone: /mobile|phone|电话|手机|電話|手機/,
    name: /full.?name|^name$|姓名/,
    city: /^city$|所在城市|居住地/,
    website: /website|主页|主頁/,
  }
  for (const input of root.querySelectorAll('input')) {
    if (
      !visible(input) ||
      input.readOnly ||
      input.value ||
      !['text', 'email', 'tel', 'url'].includes(input.type)
    )
      continue
    const labels = [
      input.name,
      input.type,
      input.placeholder,
      input.getAttribute('aria-label'),
      input.labels?.[0]?.innerText,
    ]
      .filter(Boolean)
      .map((s) => s.toLowerCase().trim())
    if (
      labels.some((x) => /reference|referee|推荐|推荐人|聯絡人|employer|company|emergency/.test(x))
    )
      continue
    const field = Object.keys(patterns).find((k) => labels.some((s) => patterns[k].test(s)))
    if (!field || !task[field]) continue
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
      input,
      task[field],
    )
    for (const e of ['input', 'change']) input.dispatchEvent(new Event(e, { bubbles: true }))
    count++
  }
  const files = Array.from(root.querySelectorAll('input[type=file]')).filter((x) => !x.disabled)
  if (
    pdf &&
    files.length === 1 &&
    !files[0].files.length &&
    (!files[0].accept || /pdf/i.test(files[0].accept))
  ) {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File([Uint8Array.from(atob(pdf.data), (c) => c.charCodeAt(0))], pdf.name, {
        type: 'application/pdf',
      }),
    )
    files[0].files = transfer.files
    files[0].dispatchEvent(new Event('change', { bubbles: true }))
    attached = true
  }
  const result = '填写 ' + count + ' 项' + (attached ? '，已选择 PDF' : '') + '。'
  if (!submit) return result + '请核对后手动提交。'
  await pause(attached ? 1500 : 250)
  const send = find(root, final)
  if (
    !matches() ||
    !root.isConnected ||
    blocked() ||
    send.length !== 1 ||
    root.querySelector(':invalid,[aria-invalid=true],[aria-busy=true],progress') ||
    /上传中|上傳中|uploading|questionnaire/i.test(root.innerText) ||
    (pdf && !attached && !files.some((x) => x.files[0]?.name === pdf.name))
  )
    return result + '请检查附件、问卷及必填项，手动继续。'
  document.documentElement.dataset.arkAttempt = location.href
  send[0].click()
  return result + '已点击提交，请在平台核实结果。'
}
