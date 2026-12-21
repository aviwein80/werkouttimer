import { expect, test, type Page } from '@playwright/test'
import { button, finishWorkout, MODES, modeButton, openApp, pass, startWorkout } from './helpers.ts'

const openHistory = async (page: Page) => {
  await button(page, 'History').click()
  await expect(page.getByRole('dialog', { name: 'History' })).toBeVisible()
}
const rows = (page: Page) => page.getByRole('dialog', { name: 'History' }).getByRole('listitem')

test('starts empty, and says how it fills up', async ({ page }) => {
  await openApp(page)
  await openHistory(page)
  await expect(page.getByText('No workouts yet')).toBeVisible()
  await expect(button(page, 'Clear history')).toHaveCount(0)
})

test('every mode is saved when it finishes, newest first', async ({ page }) => {
  test.slow()
  await openApp(page)
  for (const mode of MODES) {
    await finishWorkout(page, mode)
    await button(page, 'Back to setup').click()
  }
  await openHistory(page)
  await expect(rows(page).getByRole('heading')).toHaveText([...MODES].reverse())
  await expect(page.getByText('Ended early')).toHaveCount(0)
  await expect(rows(page).filter({ hasText: 'Tabata' })).toContainText('4:00, 8 rounds')
  await expect(rows(page).filter({ hasText: 'For Time' })).toContainText('1:35')
  await expect(rows(page).first()).toContainText('Today, ')
})

test('a workout left early is saved from 30 seconds on, and labelled', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Tabata')
  await pass(page, 20)
  await button(page, 'Exit').click()
  await button(page, 'End & Exit').click()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(0)
  await button(page, 'Close').click()

  await startWorkout(page, 'Tabata')
  await pass(page, 65)
  await button(page, 'Exit').click()
  await button(page, 'End & Exit').click()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('1:05, 2 of 8 rounds')
  await expect(rows(page)).toContainText('Ended early')
})

test('Back and Restart save what was done, too', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Tabata')
  await pass(page, 40)
  await button(page, 'Pause').click()
  await button(page, 'Restart').click()
  await button(page, 'Skip').click()
  await pass(page, 50)
  await button(page, 'Pause').click()
  await page.goBack()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(2)
  await expect(rows(page).first()).toContainText('0:50')
  await expect(rows(page).last()).toContainText('0:40')
})

test('one that ends while the app is closed is still saved, once', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'Boxing')
  await page.goto('about:blank')
  await page.clock.fastForward(5 * 60 * 60 * 1000)
  await page.goto('/')
  await expect(button(page, 'Start')).toBeVisible()
  await page.reload()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('11:00, 3 rounds')
})

test('rounds corrected on the Done screen, and an undone finish, are kept straight', async ({ page }) => {
  await openApp(page)
  await startWorkout(page, 'AMRAP')
  await button(page, '+1 round').click()
  await pass(page, 60)
  await button(page, 'Finish').click()
  await page.clock.runFor(800)
  await button(page, 'Keep going').click()
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('workout-timer:history:v1') ?? '[]') as unknown[])
  expect(await saved()).toEqual([])
  await pass(page, 12 * 60)
  await button(page, '+1 round').click()
  await page.clock.runFor(800)
  await button(page, 'Back to setup').click()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(1)
  await expect(rows(page)).toContainText('12:00, 2 rounds')
  await expect(rows(page)).not.toContainText('Ended early')
})

test('shows the preset it was started from, unless the setup was changed', async ({ page }) => {
  await openApp(page)
  const load = async () => {
    await button(page, 'Presets').click()
    await page.getByRole('button', { name: /^90s Rest/ }).click()
  }
  const run = async () => {
    await button(page, 'Start').click()
    await pass(page, 200)
    await page.clock.runFor(800)
    await button(page, 'Back to setup').click()
  }
  await load()
  await page.reload()
  await run()
  await button(page, 'More rest').click()
  await run()
  await openHistory(page)
  await expect(rows(page).getByRole('heading')).toHaveText(['Rest', '90s Rest'])
})

test('Run again sets the workout up without starting it', async ({ page }) => {
  await openApp(page)
  await modeButton(page, 'EMOM').click()
  await page.getByRole('group', { name: 'Interval length' }).getByRole('button', { name: '2:00' }).click()
  await finishWorkout(page, 'EMOM')
  await button(page, 'Back to setup').click()
  await page.getByRole('group', { name: 'Interval length' }).getByRole('button', { name: '1:00' }).click()
  await modeButton(page, 'Rest').click()

  await openHistory(page)
  await page.getByRole('button', { name: /^Run again/ }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(modeButton(page, 'EMOM')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('textbox', { name: 'Every' })).toHaveValue('2:00')
  await expect(button(page, 'Start')).toBeVisible()
})

test('deletes one, or clears all after asking', async ({ page }) => {
  await openApp(page)
  for (const mode of ['Rest', 'Tabata', 'For Time'] as const) {
    await finishWorkout(page, mode)
    await button(page, 'Back to setup').click()
  }
  await openHistory(page)
  await page.getByRole('button', { name: /^Delete Tabata/ }).click()
  await expect(rows(page).getByRole('heading')).toHaveText(['For Time', 'Rest'])

  await button(page, 'Clear history').click()
  await button(page, 'Keep it').click()
  await expect(rows(page)).toHaveCount(2)
  await button(page, 'Clear history').click()
  await button(page, 'Clear all').click()
  await expect(page.getByText('No workouts yet')).toBeVisible()
  await page.reload()
  await openHistory(page)
  await expect(rows(page)).toHaveCount(0)
})
