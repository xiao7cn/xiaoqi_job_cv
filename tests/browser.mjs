import { chromium } from 'playwright-core'
export const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
})
export const page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
page.setDefaultTimeout(5000)
page.on('pageerror', (e) => console.error(e.message))
await page.goto(process.env.APP_URL || 'http://localhost:5173')
await page.locator('.hero').waitFor()
