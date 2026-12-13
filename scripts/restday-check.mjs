// 당번 없는 날의 홈 확인: 날짜를 토요일·평일로 고정(page.clock)해서 안내 문구, [그래도 기록하기], 기록 저장까지 본다.
//
// 준비는 pixel-check.mjs와 같다 (playwright-core --no-save, .env.local을 치운 개발 서버 5199, 설치된 Chrome).
// 사용: node scripts/restday-check.mjs [스크린샷 저장 폴더]
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.cwd()
const { chromium } = await import(pathToFileURL(path.join(root, 'node_modules/playwright-core/index.mjs')).href)
const BASE = process.env.BASE ?? 'http://127.0.0.1:5199/'
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const shots = process.argv[2]

const names = ['가람', '나래', '다온']
const seed = ({ schedule = 'weekdays', skipDays = [], records = [], allAbsentOn } = {}) => ({
  schemaVersion: 4,
  members: [],
  updatedAt: 1,
  groups: [
    {
      id: 'g-coffee',
      name: '커피',
      emoji: '☕',
      schedule,
      config: { presetId: 'coffee', actionLabel: '샀어요', fairness: 'money', orders: true, memoPlaceholder: '메모', shareFormat: '☕', themeId: 'coffee' },
      members: names.map((n, i) => ({ id: 'm' + i, name: n, order: i + 1 })),
      records,
      absences: allAbsentOn ? names.map((_, i) => ({ id: 'a' + i, memberId: 'm' + i, from: allAbsentOn, to: allAbsentOn })) : [],
      skipDays,
      coffee: { orders: [], customMenus: [], priceList: [], settings: { buyerRule: 'count', defaultPriceMode: 'none' } },
    },
  ],
})

let failed = 0
const check = (ok, label) => {
  console.log(`${ok ? '✓' : '✗'} ${label}`)
  if (!ok) failed++
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true })

async function open(date, data, scheme = 'light', width = 375) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, colorScheme: scheme, reducedMotion: 'reduce', locale: 'ko-KR' })
  await ctx.clock.setFixedTime(new Date(`${date}T10:00:00+09:00`))
  await ctx.addInitScript((s) => {
    if (!localStorage.getItem('coffee-duty:v1')) localStorage.setItem('coffee-duty:v1', JSON.stringify(s))
    localStorage.setItem('coffee-duty:install-dismissed', String(Date.now() + 1e12))
  }, data)
  const page = await ctx.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await page.goto(BASE)
  await page.waitForSelector('nav button')
  await page.waitForTimeout(800)
  const hero = page.locator('section').first()
  const shot = async (name) => shots && (fs.mkdirSync(shots, { recursive: true }), await page.screenshot({ path: path.join(shots, `${name}.png`) }))
  return { ctx, page, hero, errors, shot }
}
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('coffee-duty:v1')).groups[0].records)
const anyway = (page) => page.getByRole('button', { name: '그래도 기록하기' })

// 토요일 (2026-11-21)
for (const scheme of ['light', 'dark']) {
  const { ctx, page, hero, errors, shot } = await open('2026-11-21', seed(), scheme)
  const text = await hero.innerText()
  check(await hero.isVisible(), `[토 ${scheme}] 당번 카드가 보인다`)
  check(text.includes('오늘은 쉬는 날이에요 · 다음 당번: 월요일 가람님'), `[토 ${scheme}] 쉬는 날 안내와 다음 당번`)
  check(await anyway(page).isVisible(), `[토 ${scheme}] [그래도 기록하기]가 보인다`)
  check((await page.getByRole('button', { name: '샀어요' }).count()) === 0, `[토 ${scheme}] [샀어요]는 없다`)
  await shot(`sat-${scheme}`)
  await anyway(page).click()
  const sheet = page.getByRole('dialog', { name: '구매 기록 추가' })
  await sheet.waitFor()
  check((await sheet.locator('input[type=date]').inputValue()) === '2026-11-21', `[토 ${scheme}] 오늘 날짜로 열린다`)
  await page.waitForTimeout(500)
  await shot(`sat-${scheme}-sheet`)
  await sheet.getByRole('radio', { name: /가람/ }).click()
  await sheet.getByRole('button', { name: '저장' }).click()
  await page.waitForTimeout(600)
  const records = await stored(page)
  check(records.length === 1 && records[0].date === '2026-11-21' && records[0].memberId === 'm0', `[토 ${scheme}] 오늘 기록이 저장된다`)
  check((await hero.innerText()).includes('월요일 나래님'), `[토 ${scheme}] 기록한 사람 다음 순번이 보인다`)
  // 이미 기록한 날 다시 누르면 덮어쓰지 않고 수정 안내
  await anyway(page).click()
  check(await page.getByText('이 날은 이미 기록이 있어요. 수정할까요?').isVisible(), `[토 ${scheme}] 다시 누르면 수정할지 묻는다`)
  await page.getByRole('button', { name: '수정하기' }).click()
  check(await page.getByRole('dialog', { name: '구매 기록 수정' }).isVisible(), `[토 ${scheme}] 수정 시트로 바뀐다`)
  check(errors.length === 0, `[토 ${scheme}] 콘솔 오류 없음 ${errors.join(' | ')}`)
  await ctx.close()
}

// 평일 (2026-11-18 수)
{
  const { ctx, page, hero, errors, shot } = await open('2026-11-18', seed())
  const text = await hero.innerText()
  check(text.includes('오늘의 당번') && !text.includes('쉬는 날'), '[수] 오늘의 당번, 쉬는 날 안내 없음')
  check((await anyway(page).count()) === 0, '[수] [그래도 기록하기] 없음')
  check(await page.getByRole('button', { name: '샀어요', exact: true }).isVisible(), '[수] [샀어요]가 보인다')
  check(errors.length === 0, `[수] 콘솔 오류 없음 ${errors.join(' | ')}`)
  await shot('wed')
  await ctx.close()
}

// 평일이지만 쉬는 날(skipDays), 그룹 요일 밖, 다음 당번일에 모두 휴가, 360px
for (const [label, date, data, expected] of [
  ['쉬는 날로 지정한 평일', '2026-11-20', seed({ skipDays: ['2026-11-20'] }), '다음 당번: 월요일 가람님'],
  ['그룹 요일(수·토) 밖', '2026-11-19', seed({ schedule: [3, 6] }), '다음 당번: 토요일 가람님'],
  ['다음 당번일에 모두 휴가', '2026-11-21', seed({ allAbsentOn: '2026-11-23' }), '모두 휴가 중이에요'],
]) {
  const { ctx, page, hero, errors } = await open(date, data, 'light', 360)
  const text = await hero.innerText()
  check(text.includes('오늘은 쉬는 날이에요') && text.includes(expected), `[${label}] 안내`)
  check(await anyway(page).isVisible(), `[${label}] [그래도 기록하기]`)
  const box = await anyway(page).boundingBox()
  check(box.height >= 44 && box.x >= 0 && box.x + box.width <= 360, `[${label}] 버튼 높이 44px 이상, 360px 안`)
  check(errors.length === 0, `[${label}] 콘솔 오류 없음 ${errors.join(' | ')}`)
  await ctx.close()
}

await browser.close()
console.log(failed === 0 ? '전부 통과' : `실패 ${failed}건`)
process.exit(failed === 0 ? 0 : 1)
