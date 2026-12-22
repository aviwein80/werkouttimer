import { expect, test, type Page } from '@playwright/test'
import { boxOf, button, MODES, modeButton, openApp, pass, SIZES, startWorkout } from './helpers.ts'

for (const size of [...SIZES, { width: 320, height: 568 }, { width: 667, height: 375 }]) {
  test(`all seven modes are in full view at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await openApp(page)
    for (const mode of MODES) {
      const each = modeButton(page, mode)
      const box = await boxOf(each)
      expect(box.x, mode).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width, mode).toBeLessThanOrEqual(size.width)
      expect(box.y + box.height, mode).toBeLessThanOrEqual(size.height)
      expect(Math.min(box.width, box.height), mode).toBeGreaterThanOrEqual(48)
      expect(await each.evaluate((el) => el.scrollWidth <= el.clientWidth), `${mode} fits its button`).toBe(true)
      await each.click()
      await expect(each).toHaveAttribute('aria-pressed', 'true')
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}

test.describe('typing a number', () => {
  const type = async (page: Page, field: string, text: string) => {
    const input = page.getByRole('textbox', { name: field })
    await input.click()
    await page.clock.runFor(50) // it selects its text a frame after being tapped
    await input.fill('')
    await input.pressSequentially(text)
    await input.press('Enter')
    return input
  }

  test('takes whole seconds and m:ss', async ({ page }) => {
    await openApp(page)
    await expect(await type(page, 'Work', '90')).toHaveValue('1:30')
    await expect(await type(page, 'Work', '2:15')).toHaveValue('2:15')
    await expect(await type(page, 'Rounds', '25')).toHaveValue('25')
  })

  test('refuses decimals, keeps the old value and says why', async ({ page }) => {
    await openApp(page)
    await expect(await type(page, 'Work', '1.75')).toHaveValue('0:40')
    await expect(page.getByText('Whole seconds or m:ss')).toBeVisible()
    await expect(await type(page, 'Rounds', '2.5')).toHaveValue('10')
    await expect(page.getByText('Whole numbers only')).toBeVisible()
    await page.clock.runFor(4100)
    await expect(page.getByText('Whole numbers only')).toBeHidden()
  })

  test('says so when it holds a value to the limits', async ({ page }) => {
    await openApp(page)
    await expect(await type(page, 'Work', '0')).toHaveValue('0:05')
    await expect(page.getByText('Minimum 0:05')).toBeVisible()
    await expect(await type(page, 'Work', '99999')).toHaveValue('60:00')
    await expect(page.getByText('Maximum 60:00')).toBeVisible()
    await button(page, 'Less work').click()
    await expect(page.getByText('Maximum 60:00')).toBeHidden()
  })

  test('a rest of 0 runs the rounds back to back', async ({ page }) => {
    await openApp(page)
    await expect(await type(page, 'Rest', '0')).toHaveValue('0:00')
    await expect(page.getByText('Minimum')).toBeHidden()
    await expect(page.getByText('Total 6:40')).toBeVisible()
    await startWorkout(page, 'Intervals')
    await expect(page.getByText('Next: Round 2')).toBeVisible()
    for (let round = 2; round <= 10; round++) {
      await pass(page, 40)
      await expect(page.getByText(`Round ${round} / 10`, { exact: true })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Work' })).toBeVisible()
    }
    await pass(page, 40)
    await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible()
  })
})

for (const size of [...SIZES, { width: 320, height: 568 }]) {
  test(`the sound notice after a reload covers nothing at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await openApp(page)
    await modeButton(page, 'Intervals').click()
    await button(page, 'Start').click()
    await page.reload()
    await page.clock.runFor(1000)
    const notice = page.getByText('Tap for sound')
    await expect(notice).toBeVisible()
    const a = await boxOf(notice)
    const others = [
      page.getByRole('heading', { name: 'Get ready' }),
      page.getByRole('timer'),
      page.getByText('Round 1 / 10', { exact: true }),
      page.getByText('Next: Work 0:40'),
      ...(await page.getByRole('button').all()),
    ]
    for (const other of others) {
      const b = await boxOf(other)
      const apart = a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y
      expect(apart, `clear of "${await other.textContent()}"`).toBe(true)
    }
    expect(a.x + a.width).toBeLessThanOrEqual(size.width)
    await page.getByRole('timer').click()
    await expect(notice).toBeHidden()
  })
}

test('desktop: the running controls span the screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openApp(page)
  for (const mode of MODES) {
    await startWorkout(page, mode)
    const boxes = await Promise.all((await page.locator('main [inert], main .deck\\:flex-row button').all()).map(boxOf))
    const left = Math.min(...boxes.map((b) => b.x))
    const right = Math.max(...boxes.map((b) => b.x + b.width))
    expect(right - left, mode).toBeGreaterThan(1200)
    expect(new Set(boxes.map((b) => `${b.y} ${b.height}`)).size, `${mode}: one even row`).toBe(1)
    await button(page, 'Pause').click()
    await button(page, 'Exit').click()
  }
})
