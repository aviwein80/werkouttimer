import { expect, test } from '@playwright/test'
import { boxOf, button, contrastOf, MODES, modeButton, openApp, pass, pixels, SIZES, startWorkout } from './helpers.ts'

for (const theme of ['dark', 'light']) {
  test(`${theme}: digits stay readable on every shade of every phase`, async ({ page }) => {
    await openApp(page, { theme })
    await startWorkout(page, 'Intervals')
    const screen = page.locator('[data-phase]')
    for (const phase of ['prep', 'work', 'rest', 'done']) {
      await screen.evaluate((el, value) => el.setAttribute('data-phase', value), phase)
      for (const [shade, least] of [['--ground', 6], ['--phase-hi', 5], ['--phase-fill', 6], ['--phase-lo', 6]] as const) {
        expect(await contrastOf(screen, 'var(--ink)', `var(${shade})`), `${phase} ${shade}`).toBeGreaterThan(least)
      }
    }
  })

  test(`${theme}: Start is readable in the accent of every mode, and each mode has its own`, async ({ page }) => {
    await openApp(page, { theme })
    await page.emulateMedia({ reducedMotion: 'reduce' }) // no fade between accents
    const accents = new Set<string>()
    for (const mode of MODES) {
      await modeButton(page, mode).click()
      const start = button(page, 'Start')
      expect(await contrastOf(start, 'var(--on-accent)', 'var(--accent)'), mode).toBeGreaterThan(5)
      accents.add(await start.evaluate((el) => getComputedStyle(el).getPropertyValue('--accent')))
    }
    expect(accents.size).toBe(MODES.length)
  })
}

test('Pause and the Done buttons can be seen from the first frame of a phase, with every animation stalled', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
  await openApp(page)
  for (const mode of ['Intervals', 'AMRAP'] as const) {
    await startWorkout(page, mode)
    await page.clock.runFor(32)
    expect((await pixels(page, button(page, 'Pause'))).contrast, `${mode} Pause`).toBeGreaterThan(4.5)
    await page.clock.fastForward(20 * 60 * 1000)
    await page.clock.runFor(32)
    await expect(page.getByRole('heading', { name: 'Done' })).toBeVisible()
    for (const name of ['Repeat', 'Back to setup']) {
      expect((await pixels(page, button(page, name))).contrast, `${mode} ${name}`).toBeGreaterThan(4.5)
    }
    await page.clock.runFor(800)
    await button(page, 'Back to setup').click()
  }
})

test('the digits pulse on 3, 2 and 1 only', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Rest')
  const digits = page.getByRole('timer')
  await pass(page, 80)
  await expect(digits).not.toHaveAttribute('data-beat')
  await pass(page, 6.5)
  const beats: (string | null)[] = []
  for (const shown of ['0:03', '0:02', '0:01']) {
    await pass(page, 0.4)
    await expect(digits).toHaveText(shown)
    beats.push(await digits.getAttribute('data-beat'))
    await page.clock.runFor(500)
  }
  expect(beats).toEqual(['odd', 'even', 'odd'])
  await pass(page, 1)
  await expect(page.getByRole('heading', { name: "Time's up" })).toBeVisible()
  await expect(digits).not.toHaveAttribute('data-beat')
})

test('reduced motion: no pulse, no rings, no shrinking buttons, and sheets open at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openApp(page)
  await button(page, 'Settings').click()
  const sheet = page.getByRole('dialog', { name: 'Settings' })
  expect((await boxOf(sheet)).y).toBeLessThan(400)
  await button(page, 'Close').click()
  await startWorkout(page, 'Rest')
  await pass(page, 87.5)
  const digits = page.getByRole('timer')
  await expect(digits).toHaveAttribute('data-beat')
  expect(await digits.evaluate((el) => el.getAnimations().length)).toBe(0)
  await pass(page, 5)
  const rings = page.locator('.done-ring')
  expect(await rings.evaluateAll((all) => all.map((el) => el.getAnimations().length))).toEqual([0, 0])
  await expect(button(page, 'Back to setup')).toBeVisible()
})

for (const size of [...SIZES, { width: 320, height: 568 }, { width: 360, height: 740 }, { width: 375, height: 667 }, { width: 667, height: 375 }, { width: 768, height: 1024 }]) {
  test(`setup: nothing is cut off or overlaps in any mode at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await openApp(page)
    for (const mode of MODES) {
      await modeButton(page, mode).click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), mode).toBe(true)
      for (const row of await page.locator('.surface:has(input)').all()) {
        const label = await row.locator('label').evaluate((el) => {
          const range = document.createRange()
          range.selectNodeContents(el)
          return { right: range.getBoundingClientRect().right, hidden: el.classList.contains('sr-only') }
        })
        const minus = await boxOf(row.getByRole('button').first())
        if (!label.hidden) expect(label.right, `${mode}: label clear of the minus key`).toBeLessThanOrEqual(minus.x)
        expect(await row.locator('input').evaluate((el) => el.scrollWidth <= el.clientWidth), `${mode}: number fits`).toBe(true)
      }
    }
    const title = page.getByRole('heading', { name: 'Workout Timer' })
    const [a, b] = [await boxOf(title), await boxOf(button(page, 'History'))]
    expect(a.x + a.width, 'title clear of the header buttons').toBeLessThanOrEqual(b.x)
    expect(a.height, 'title on one line').toBeLessThan(30)
  })
}
