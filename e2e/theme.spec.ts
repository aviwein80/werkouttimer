import { expect, test, type Page } from '@playwright/test'
import { button, finishWorkout, NO_FLASH, openApp, pixels, startWorkout } from './helpers.ts'

const pickTheme = async (page: Page, theme: string) => {
  await button(page, 'Settings').click()
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: theme }).click()
  await button(page, 'Close').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** Every screen, judged by its pixels rather than by what the styles claim. */
async function lightnessOfEveryScreen(page: Page) {
  const seen: Record<string, number> = { Setup: (await pixels(page)).lightness }
  for (const name of ['Settings', 'Presets', 'History']) {
    await button(page, name).click()
    const sheet = page.getByRole('dialog', { name })
    await expect(sheet).toBeVisible()
    await page.waitForTimeout(350) // slide in
    seen[name] = (await pixels(page, sheet)).lightness
    await button(page, 'Close').click()
    await expect(sheet).toBeHidden()
  }
  await startWorkout(page, 'Intervals')
  seen.Running = (await pixels(page)).lightness
  await button(page, 'Exit').click()
  seen.Question = (await pixels(page, page.getByRole('dialog'))).lightness
  await button(page, 'End & Exit').click()
  await finishWorkout(page, 'Rest')
  seen.Done = (await pixels(page)).lightness
  return seen
}

test('Light turns every screen light, and Dark turns them back', async ({ page }) => {
  await openApp(page, NO_FLASH)
  await pickTheme(page, 'Light')
  for (const [screen, lightness] of Object.entries(await lightnessOfEveryScreen(page))) {
    expect(lightness, screen).toBeGreaterThan(0.45)
  }
  await button(page, 'Back to setup').click()
  await pickTheme(page, 'Dark')
  for (const [screen, lightness] of Object.entries(await lightnessOfEveryScreen(page))) {
    expect(lightness, screen).toBeLessThan(0.3)
  }
})

test("Light stays light when Android's dark theme for websites is on", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setAutoDarkModeOverride', { enabled: true })
  await openApp(page, NO_FLASH)
  await pickTheme(page, 'Light')
  for (const [screen, lightness] of Object.entries(await lightnessOfEveryScreen(page))) {
    expect(lightness, screen).toBeGreaterThan(0.45)
  }
})

test('System follows the device, live', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openApp(page)
  await pickTheme(page, 'System')
  expect((await pixels(page)).lightness).toBeGreaterThan(0.6)
  await page.emulateMedia({ colorScheme: 'dark' })
  expect((await pixels(page)).lightness).toBeLessThan(0.2)
})

test('Light is there from the first paint after a reload', async ({ page }) => {
  await openApp(page)
  await pickTheme(page, 'Light')
  await page.reload({ waitUntil: 'commit' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#F7F7F5')
})
