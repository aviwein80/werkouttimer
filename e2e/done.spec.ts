import { expect, test } from '@playwright/test'
import { button, finishWorkout, MODES, openApp, pass, pixels, startWorkout } from './helpers.ts'

for (const theme of ['dark', 'light']) {
  for (const mode of MODES) {
    test(`${mode}, ${theme}: every button on the Done screen can be seen`, async ({ page }) => {
      await openApp(page, { theme })
      await finishWorkout(page, mode)
      const buttons = page.locator('main').getByRole('button')
      for (const each of await buttons.all()) {
        if ((await each.getAttribute('aria-disabled')) === 'true') continue
        expect((await pixels(page, each)).contrast, (await each.textContent())!).toBeGreaterThan(4.5)
      }
      await button(page, 'Back to setup').click()
      await expect(button(page, 'Start')).toBeVisible()
    })
  }
}

test('the Done buttons do not depend on an animation having played', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Animation.enable')
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 })
  await openApp(page)
  for (const mode of ['Rest', 'AMRAP', 'For Time'] as const) {
    await finishWorkout(page, mode)
    for (const name of [/^Repeat/, 'Back to setup']) {
      expect((await pixels(page, page.getByRole('button', { name }))).contrast, `${mode} ${name}`).toBeGreaterThan(4.5)
    }
    await button(page, 'Back to setup').click()
  }
})

test('a tap meant for Pause as the buzzer goes does not throw the result away', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Rest')
  await pass(page, 90)
  await expect(page.getByRole('heading', { name: "Time's up" })).toBeVisible()
  await page.getByRole('button', { name: /^Repeat/ }).click()
  await expect(page.getByRole('heading', { name: "Time's up" })).toBeVisible()
  await page.clock.runFor(800)
  await page.getByRole('button', { name: /^Repeat/ }).click()
  await expect(page.getByRole('heading', { name: 'Rest' })).toBeVisible()
})

test('AMRAP: Keep going is offered until the cap and not after', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'AMRAP')
  await button(page, '+1 round').click()
  await button(page, '+1 round').click()
  await pass(page, 5 * 60)
  await button(page, 'Finish').click()
  await expect(page.getByText('rounds completed in 5:00')).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText('2')
  await page.clock.runFor(800)

  await button(page, 'Keep going').click()
  await expect(page.getByRole('timer')).toHaveText('6:59')
  await button(page, 'Finish').click()
  await pass(page, 7 * 60)
  await expect(button(page, 'Keep going')).toHaveCount(0)
  await expect(page.getByText(/^rounds completed in 5:0\d$/)).toBeVisible()
})

test('For Time reads 0:02, like every other mode', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'For Time')
  await pass(page, 2)
  await expect(page.getByRole('timer')).toHaveText('0:02')
  await pass(page, 10 * 60)
  await expect(page.getByRole('timer')).toHaveText('10:02')
})
