import { apply } from './apply.js'
const el = (id) => document.getElementById(id)
let task
function enable(value) {
  el('fill').disabled = el('send').disabled = !value
}
el('task').onchange = async () => {
  enable(false)
  el('status').textContent = ''
  try {
    const t = JSON.parse(await el('task').files[0].text())
    if (
      !['company', 'role', 'name', 'email', 'version', 'language', 'site', 'url'].every(
        (k) => typeof t[k] === 'string' && t[k].trim(),
      )
    )
      throw Error()
    task = t
    el('info').textContent = [
      t.site,
      t.company,
      t.role,
      t.version,
      t.language,
      t.name,
      t.email,
    ].join(' · ')
    enable(true)
  } catch {
    el('info').textContent = '任务无效，请在投递中心重新下载。'
  }
}
async function run(submit) {
  enable(false)
  try {
    const file = el('resume').files[0]
    if (file && (!/\.pdf$/i.test(file.name) || file.size > 8 * 1024 * 1024))
      throw Error('请使用 8 MB 以内的 PDF')
    const pdf = file
      ? {
          name: file.name,
          data: await new Promise((resolve, reject) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result.split(',')[1])
            reader.onerror = reject
            reader.readAsDataURL(file)
          }),
        }
      : null
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    el('status').textContent = '正在处理，请保持页面打开。'
    const [response] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: apply,
      args: [task, pdf, submit],
    })
    el('status').textContent = response.result || '页面已跳转，请核对站内状态。'
  } catch (error) {
    el('status').textContent = '请检查当前职位页面并核实进度。' + error.message
  } finally {
    if (!submit) enable(true)
  }
}
el('fill').onclick = () => run(false)
el('send').onclick = () => run(true)
