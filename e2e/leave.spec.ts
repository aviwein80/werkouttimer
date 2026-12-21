import { expect, test, type Page } from '@playwright/test'
import { boxOf, button, endDialog, finishWorkout, MODES, NO_FLASH, openApp, pass, pixels, SIZES, startWorkout } from './helpers.ts'

const onSetup = (page: Page) => expect(button(page, 'Start')).toBeVisible()
const running = (page: Page) => expect(button(page, 'Pause')).toBeVisible()

test.describe('Exit', () => {
  for (const size of SIZES) {
    test(`is easy to see and hit at ${size.width}x${size.height}, running and paused`, async ({ page }) => {
      await page.setViewportSize(size)
      await openApp(page, NO_FLASH)
      await startWorkout(page, 'Intervals')
      const exit = button(page, 'Exit')
      const box = await boxOf(exit)
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(48)
      expect((await pixels(page, exit)).contrast).toBeGreaterThan(4.5)
      await button(page, 'Pause').click()
      expect(await boxOf(exit)).toEqual(box)
    })
  }

  for (const mode of MODES) {
    test(`${mode}: asks while running, and leaves when told to`, async ({ page }) => {
      await openApp(page)
      await startWorkout(page, mode)
      await button(page, 'Exit').click()
      await expect(endDialog(page)).toBeVisible()
      await button(page, 'Keep going').click()
      await expect(endDialog(page)).toBeHidden()
      await running(page)
      await button(page, 'Exit').click()
      await button(page, 'End & Exit').click()
      await onSetup(page)
    })
  }

  test('goes straight to setup when paused', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    await button(page, 'Pause').click()
    await button(page, 'Exit').click()
    await onSetup(page)
  })

  test('is hidden only while the screen is locked', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    await button(page, 'Lock screen').click()
    await expect(button(page, 'Exit')).toBeHidden()
    const box = await boxOf(button(page, 'Hold to unlock'))
    await page.mouse.move(box.x + 50, box.y + 20)
    await page.mouse.down()
    await page.clock.runFor(900)
    await page.mouse.up()
    await expect(button(page, 'Exit')).toBeVisible()
  })

  test('the clock carries on behind the question, which goes away if the workout ends', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Rest')
    await button(page, 'Exit').click()
    await pass(page, 30)
    await expect(page.getByRole('timer')).toHaveText(/^(1:00|0:59)$/)
    await pass(page, 65)
    await expect(endDialog(page)).toBeHidden()
    await expect(page.getByRole('heading', { name: "Time's up" })).toBeVisible()
    await page.clock.runFor(800)
    await page.getByRole('button', { name: /^Repeat/ }).click()
    await running(page)
    await expect(endDialog(page)).toBeHidden()
  })

  test('Space answers the question instead of pausing behind it', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    await button(page, 'Exit').click()
    await expect(button(page, 'Keep going')).toBeFocused()
    await page.keyboard.press('Space')
    await expect(endDialog(page)).toBeHidden()
    await running(page)
  })
})

test('Restart starts the same workout over, after asking', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Tabata')
  await pass(page, 65)
  await expect(page.getByText('Round 3 / 8', { exact: true })).toBeVisible()
  await button(page, 'Restart').click()
  await page.getByRole('dialog', { name: 'Restart workout?' }).getByRole('button', { name: 'Restart' }).click()
  await expect(page.getByRole('heading', { name: 'Get ready' })).toBeVisible()
  await button(page, 'Skip').click()
  await expect(page.getByText('Round 1 / 8', { exact: true })).toBeVisible()
})

test.describe('the Back button', () => {
  const inApp = (page: Page) => expect(page).toHaveURL(/localhost/)

  test('asks while running, and pressing it again keeps going', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    for (let i = 0; i < 3; i++) {
      await page.goBack()
      await expect(endDialog(page)).toBeVisible()
      await page.goBack()
      await expect(endDialog(page)).toBeHidden()
      await running(page)
    }
    await page.goBack()
    await button(page, 'End & Exit').click()
    await onSetup(page)
    await inApp(page)
  })

  test('returns to setup when paused or done', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    await button(page, 'Pause').click()
    await page.goBack()
    await onSetup(page)
    await finishWorkout(page, 'Rest')
    await page.goBack()
    await onSetup(page)
    await inApp(page)
  })

  test('does nothing while the screen is locked', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Tabata')
    await button(page, 'Lock screen').click()
    await page.goBack()
    await page.goBack()
    await expect(button(page, 'Hold to unlock')).toBeVisible()
    await expect(endDialog(page)).toBeHidden()
  })

  test('still asks after a reload in the middle of a workout', async ({ page }) => {
    await openApp(page)
    await startWorkout(page, 'Boxing')
    await page.reload()
    await running(page)
    await page.goBack()
    await expect(endDialog(page)).toBeVisible()
    await inApp(page)
  })

  test('leaves nothing behind: from setup, one press leaves the app as usual', async ({ page }) => {
    await page.goto('about:blank')
    await openApp(page)
    for (let i = 0; i < 3; i++) {
      await startWorkout(page, 'Rest')
      await button(page, 'Exit').click()
      await button(page, 'End & Exit').click()
      await onSetup(page)
    }
    // Starting again before the browser has caught up must not raise the question by itself.
    await startWorkout(page, 'Rest')
    await page.waitForTimeout(200)
    await expect(endDialog(page)).toBeHidden()
    await button(page, 'Pause').click()
    await button(page, 'Exit').click()
    await onSetup(page)
    await page.waitForTimeout(200)
    await page.goBack()
    await expect(page).toHaveURL('about:blank')
  })
})
