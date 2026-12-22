import { expect, type Locator, type Page } from '@playwright/test'

export const MODES = ['Intervals', 'Tabata', 'Rest', 'EMOM', 'AMRAP', 'For Time', 'Boxing'] as const
export type ModeName = (typeof MODES)[number]

export const SIZES = [
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 800 },
]

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
export const modeButton = (page: Page, mode: ModeName) => page.getByRole('group', { name: 'Mode' }).getByRole('button', { name: mode })
export const endDialog = (page: Page) => page.getByRole('dialog', { name: 'End workout?' })

/** Open the app on a clock the test controls, so a 12-minute workout takes no time at all. */
export async function openApp(page: Page, storage: Record<string, unknown> = {}) {
  await page.clock.install()
  await page.goto('/')
  if (Object.keys(storage).length > 0) {
    await page.evaluate((items) => {
      for (const [key, value] of Object.entries(items)) localStorage.setItem(`workout-timer:${key}`, JSON.stringify(value))
    }, storage)
    await page.reload()
  }
  await expect(button(page, 'Start')).toBeVisible()
}

/** For judging colours: the flash on a phase change is meant to tint the screen for a moment. */
export const NO_FLASH = { 'preferences:v1': { flash: false } }

/** Start a workout and skip past the get-ready countdown. */
export async function startWorkout(page: Page, mode: ModeName) {
  await modeButton(page, mode).click()
  await button(page, 'Start').click()
  if (mode !== 'Rest') await button(page, 'Skip').click()
}

/** Let time pass, a few frames at the far end included. */
export async function pass(page: Page, seconds: number) {
  await page.clock.fastForward(seconds * 1000)
  await page.clock.runFor(100)
}

/** Run a workout to its Done screen, and past the moment it flashes and ignores taps. */
export async function finishWorkout(page: Page, mode: ModeName) {
  await startWorkout(page, mode)
  if (mode === 'For Time') {
    await pass(page, 95)
    await button(page, 'Finish').click()
  } else {
    await pass(page, 20 * 60)
  }
  await page.clock.runFor(1300)
  await expect(page.getByRole('button', { name: /^Repeat/ })).toBeVisible()
}

/**
 * Reads real pixels: how light a region is (0 to 1), and the strongest contrast found in it.
 * Lightness is the middle value of all pixels. The commonest one would be the digits, as they are
 * one flat colour while the ground behind them is shaded.
 */
export async function pixels(page: Page, target?: Locator) {
  const box = target && (await target.boundingBox())
  // A little margin, so an outlined or solid button is judged against what it sits on.
  const clip = box ? { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 } : undefined
  const png = (await page.screenshot({ clip })).toString('base64')
  return page.evaluate(async (data) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob())
    const canvas = new OffscreenCanvas(image.width, image.height)
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data: rgba } = context.getImageData(0, 0, image.width, image.height)
    const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
    const shades: number[] = []
    let min = 1
    let max = 0
    for (let i = 0; i < rgba.length; i += 4) {
      const light = 0.2126 * linear(rgba[i]!) + 0.7152 * linear(rgba[i + 1]!) + 0.0722 * linear(rgba[i + 2]!)
      shades.push(light)
      min = Math.min(min, light)
      max = Math.max(max, light)
    }
    const lightness = shades.sort((a, b) => a - b)[Math.floor(shades.length / 2)]!
    return { lightness, contrast: (max + 0.05) / (min + 0.05) }
  }, png)
}

export const boxOf = async (locator: Locator) => (await locator.boundingBox())!

/** Contrast between two colours as the browser resolves them, custom properties and mixes included. */
export async function contrastOf(target: Locator, text: string, ground: string) {
  return target.evaluate(
    (el, colours) => {
      const probe = el.appendChild(document.createElement('i'))
      const context = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!
      const [a, b] = colours.map((colour) => {
        probe.style.color = colour
        context.fillStyle = getComputedStyle(probe).color
        context.fillRect(0, 0, 1, 1)
        const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) =>
          v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
        ) as [number, number, number]
        return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05
      }) as [number, number]
      probe.remove()
      return Math.max(a, b) / Math.min(a, b)
    },
    [text, ground],
  )
}
