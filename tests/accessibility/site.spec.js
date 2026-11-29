import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

async function expectNoAccessibilityViolations(page) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
}

async function gotoHydratedPage(page, route) {
  await page.goto(route);
  await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
}

function contrastRatio(foreground, background) {
  const luminance = (color) => {
    const channels = color.match(/\d+/g).slice(0, 3).map(Number);
    const [red, green, blue] = channels.map((channel) => {
      const value = channel / 255;
      return value <= 0.04045
        ? value / 12.92
        : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort(
    (a, b) => b - a
  );
  return (lighter + 0.05) / (darker + 0.05);
}

for (const colorScheme of ['light', 'dark']) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const route of [
      '/',
      '/tools',
      '/tools/ranked-choice',
      '/tools/state-guesser',
      '/design-refined',
    ]) {
      test(`${route} has no detectable accessibility violations`, async ({
        page,
      }) => {
        await gotoHydratedPage(page, route);
        await expectNoAccessibilityViolations(page);
      });
    }

    test('a completed ranked-choice ballot and history are accessible', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      for (const name of ['Pizza', 'Tacos']) {
        await optionInput.fill(name);
        await page.getByRole('button', { name: 'Add option' }).click();
      }
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await page.getByRole('combobox', { name: '#1' }).selectOption('Pizza');
      await page.getByRole('button', { name: 'Tally votes' }).click();
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: 'Tally 1 complete. Winner: Pizza.' })
      ).toBeAttached();
      const winnerRow = page.locator('tr.font-bold');
      const winnerTextColor = await winnerRow.evaluate(
        (row) => getComputedStyle(row).color
      );
      await expect(winnerRow.getByText('✓')).toHaveCSS(
        'color',
        winnerTextColor
      );
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await page
        .locator('fieldset')
        .last()
        .getByRole('combobox', { name: '#1' })
        .selectOption('Pizza');
      await page.getByRole('button', { name: 'Tally votes' }).click();
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: 'Tally 2 complete. Winner: Pizza.' })
      ).toBeAttached();
      await expect(
        page.getByRole('heading', { name: 'Results' })
      ).toBeVisible();
      await page.getByRole('button', { name: /Show election history/ }).click();
      await expect(
        page.getByRole('button', { name: /Hide election history/ })
      ).toHaveAttribute('aria-expanded', 'true');
      await expect(
        page.getByText('Options: Pizza, Tacos').first()
      ).toBeVisible();
      await expectNoAccessibilityViolations(page);
    });

    test('clearing saved data requires confirmation and can be cancelled', async ({
      page,
    }) => {
      await page.addInitScript(() => {
        localStorage.setItem(
          'rcv_state',
          JSON.stringify({ candidates: ['Pizza', 'Tacos'], ballots: [] })
        );
        localStorage.setItem(
          'rcv_history',
          JSON.stringify([
            {
              date: '2026-01-01T00:00:00.000Z',
              candidates: ['Pizza', 'Tacos'],
              ballotCount: 1,
              winner: 'Pizza',
              rounds: [],
            },
          ])
        );
      });
      await gotoHydratedPage(page, '/tools/ranked-choice');
      await expect(page.getByText('Pizza', { exact: true })).toBeVisible();
      await expect(
        page.getByRole('button', { name: /Show election history \(1\)/ })
      ).toBeVisible();

      await page.getByRole('button', { name: 'Clear all saved data' }).click();
      await expect(
        page.getByText(
          'Are you sure? This will permanently delete your saved elections and history.'
        )
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: 'Clear saved data' })
      ).toBeFocused();
      await expectNoAccessibilityViolations(page);
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(
        page.getByRole('button', { name: 'Clear all saved data' })
      ).toBeFocused();
      await expect(
        page.getByRole('button', { name: 'Clear saved data' })
      ).toHaveCount(0);
      await expect(page.getByText('Pizza', { exact: true })).toBeVisible();
      expect(
        await page.evaluate(() => localStorage.getItem('rcv_state'))
      ).not.toBeNull();
      expect(
        await page.evaluate(() => localStorage.getItem('rcv_history'))
      ).not.toBeNull();

      await page.getByRole('button', { name: 'Clear all saved data' }).click();
      await page.getByRole('button', { name: 'Clear saved data' }).click();
      await expect(
        page.getByRole('button', { name: 'Clear all saved data' })
      ).toBeFocused();
      await expect(
        page.getByText('No options yet. Add some below.')
      ).toBeVisible();
      await expect(
        page.getByRole('button', { name: /Show election history \(0\)/ })
      ).toBeVisible();
      expect(
        await page.evaluate(() => localStorage.getItem('rcv_state'))
      ).toBeNull();
      expect(
        await page.evaluate(() => localStorage.getItem('rcv_history'))
      ).toBeNull();
    });

    test('reset starts a new election only after confirmation', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      const options = page.locator('section').first();
      for (const name of ['Pizza', 'Tacos']) {
        await optionInput.fill(name);
        await page.getByRole('button', { name: 'Add option' }).click();
      }
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await page.getByRole('combobox', { name: '#1' }).selectOption('Pizza');
      await page.getByRole('button', { name: 'Tally votes' }).click();

      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await expect(
        page.getByText(
          'Are you sure you want to start a new election? This removes the current options and ballots.'
        )
      ).toBeVisible();
      await expect(options.getByText('Pizza', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(
        page.getByRole('button', { name: 'Start over' })
      ).toBeHidden();
      await expect(options.getByText('Pizza', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await page.getByRole('button', { name: 'Start over' }).click();
      await expect(
        page.getByText('No options yet. Add some below.')
      ).toBeVisible();
      await expect(
        page.getByText('Add a ballot to start voting.')
      ).toBeHidden();
      await page.reload();
      await page.locator('#svelte-announcer').waitFor({ state: 'attached' });
      await expect(
        page.getByText('No options yet. Add some below.')
      ).toBeVisible();
      await page.getByRole('button', { name: /Show election history/ }).click();
      await expect(page.getByText('Options: Pizza, Tacos')).toBeVisible();
    });

    test('the skip link moves focus to the main content', async ({ page }) => {
      for (const route of ['/tools', '/tools/ranked-choice']) {
        await gotoHydratedPage(page, route);
        const skip = page.getByRole('link', { name: 'Skip to content' });
        await skip.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('#main-content')).toBeFocused();
      }
    });

    test('keyboard focus remains visible in forced colors', async ({
      page,
    }) => {
      await page.emulateMedia({ forcedColors: 'active' });
      await gotoHydratedPage(page, '/tools/ranked-choice');
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to content' });
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport();
      await expect(skip).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Tab');
      const toggle = page.getByRole('switch', { name: 'Dark mode' });
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Shift+Tab');
      await expect(skip).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();
    });

    test('voting form identifies errors and manages focus after removal', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const input = page.getByLabel('New option name');
      await page.getByRole('button', { name: 'Add option' }).click();
      await expect(input).toBeFocused();
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(
        page.getByRole('status').filter({ hasText: 'Enter an option name.' })
      ).toBeVisible();
      await expectNoAccessibilityViolations(page);
      await input.fill('Pizza');
      await page.getByRole('button', { name: 'Add option' }).click();
      await input.fill('Pizza');
      await page.getByRole('button', { name: 'Add option' }).click();
      await expect(input).toHaveAttribute('aria-invalid', 'true');
      await expect(
        page
          .getByRole('status')
          .filter({ hasText: 'That option has already been added.' })
      ).toBeVisible();
      await input.fill('Tacos');
      await page.getByRole('button', { name: 'Add option' }).click();
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await expect(page.getByRole('combobox', { name: '#1' })).toBeFocused();
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await expect(
        page.locator('fieldset').last().getByRole('combobox', { name: '#1' })
      ).toBeFocused();
      await page.getByRole('button', { name: 'Remove ballot 2' }).click();
      await expect(
        page.getByRole('button', { name: 'Add ballot' })
      ).toBeFocused();
      await page.getByRole('button', { name: 'Remove ballot 1' }).click();
      await expect(
        page.getByRole('button', { name: 'Add ballot' })
      ).toBeFocused();
      await page.getByRole('button', { name: 'Remove Pizza' }).click();
      await expect(
        page.getByRole('button', { name: 'Remove Tacos' })
      ).toBeFocused();
      await page.getByRole('button', { name: 'Remove Tacos' }).click();
      await expect(
        page.getByRole('heading', { name: 'Options' })
      ).toBeFocused();
      await expect(input).not.toBeFocused();
      await expectNoAccessibilityViolations(page);
    });

    test('voting controls fit a narrow screen', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 900 });
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      for (const name of ['Pizza', 'Tacos']) {
        await optionInput.fill(name);
        await page.getByRole('button', { name: 'Add option' }).click();
      }
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await page.getByRole('combobox', { name: '#1' }).selectOption('Pizza');
      await page.getByRole('button', { name: 'Tally votes' }).click();
      await page.getByRole('button', { name: /Show election history/ }).click();
      const toolFrame = await page.locator('.voting-tool').boundingBox();
      expect(toolFrame.x).toBeGreaterThan(16);
      expect(toolFrame.width).toBeGreaterThan(270);
      await expect(page.locator('.voting-tool')).toHaveCSS(
        'padding-left',
        '0px'
      );
      await expect(page.locator('.voting-tool')).toHaveCSS(
        'border-left-width',
        '0px'
      );
      await expect(page.locator('.voting-tool')).toHaveCSS(
        'border-top-width',
        '0px'
      );
      await expect(page.locator('.voting-tool')).toHaveCSS(
        'border-bottom-width',
        '0px'
      );
      await expect(page.locator('.voting-tool')).toHaveCSS(
        'box-shadow',
        'none'
      );
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth
        )
      ).toBe(true);
    });

    test('voting text controls use a font size that prevents iOS zoom', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      await expect(optionInput).toHaveCSS('font-size', '16px');
      await optionInput.fill('Pizza');
      await page.getByRole('button', { name: 'Add option' }).click();
      await optionInput.fill('Tacos');
      await page.getByRole('button', { name: 'Add option' }).click();
      await page.getByRole('button', { name: 'Add ballot' }).click();
      await expect(page.getByRole('combobox', { name: '#1' })).toHaveCSS(
        'font-size',
        '16px'
      );
    });

    test('standard site copy uses a 16px base size', async ({ page }) => {
      await gotoHydratedPage(page, '/');
      await expect(page.locator('.site-header nav a').first()).toHaveCSS(
        'font-size',
        '16px'
      );
      await expect(page.locator('.links a').first()).toHaveCSS(
        'font-size',
        '16px'
      );
      await expect(page.locator('.tool-link small').first()).toHaveCSS(
        'font-size',
        '16px'
      );
      await expect(page.locator('footer')).toHaveCSS('font-size', '16px');

      await gotoHydratedPage(page, '/tools');
      await expect(page.locator('.tool-header nav a').first()).toHaveCSS(
        'font-size',
        '16px'
      );
      await expect(
        page.locator('.tool-directory-card small').first()
      ).toHaveCSS('font-size', '16px');

      await gotoHydratedPage(page, '/tools/ranked-choice');
      await expect(page.locator('.voting-tool > p').nth(1)).toHaveCSS(
        'font-size',
        '16px'
      );
    });

    test('homepage redesign copy and layout are in place', async ({ page }) => {
      await gotoHydratedPage(page, '/');
      await expect(page.locator('.site-header')).toHaveCSS(
        'border-bottom-width',
        '0px'
      );
      await expect(page.locator('.sections')).toHaveCSS(
        'border-top-width',
        '0px'
      );
      await expect(
        page.getByText(/Here you'll find my work, music/)
      ).toHaveCount(0);
      await expect(page.locator('.site-header nav a').first()).toHaveCSS(
        'padding-top',
        '4px'
      );
      await expect(page.locator('footer span').first()).toHaveText(
        `Forrest Deters, ${new Date().getFullYear()}. All rights reserved.`
      );
      const instagram = page.getByRole('link', {
        name: 'Instagram',
        exact: true,
      });
      await expect(instagram).toHaveAttribute(
        'href',
        'https://www.instagram.com/doctypeforrest'
      );
      await expect(instagram).toHaveCSS('border-radius', '999px');
      const instagramBackground = await instagram.evaluate(
        (element) => getComputedStyle(element).backgroundColor
      );
      const toolCardBackground = await page
        .locator('.tool-link')
        .first()
        .evaluate((element) => getComputedStyle(element).backgroundColor);
      expect(instagramBackground).not.toBe(toolCardBackground);

      await page.setViewportSize({ width: 320, height: 900 });
      const copyright = page.locator('.copyright');
      const footerLinks = page.locator('.footer-links');
      const copyrightBox = await copyright.boundingBox();
      const footerLinksBox = await footerLinks.boundingBox();
      expect(footerLinksBox.y).toBeGreaterThanOrEqual(
        copyrightBox.y + copyrightBox.height
      );
      expect(footerLinksBox.x + footerLinksBox.width).toBeLessThanOrEqual(320);
    });

    test('tool breadcrumbs and updated copy are accurate', async ({ page }) => {
      await gotoHydratedPage(page, '/tools');
      const directoryBreadcrumb = page.getByRole('navigation', {
        name: 'Breadcrumb',
      });
      await expect(
        directoryBreadcrumb.getByRole('link', { name: 'Forrest Deters' })
      ).toHaveAttribute('href', '/');
      await expect(
        directoryBreadcrumb.locator('[aria-current="page"]')
      ).toHaveText('Tools and Games');
      await expect(page.locator('.tool-directory > p')).toHaveText(
        "Things I've made to use in my day-to-day life. You can use them too. If you want."
      );
      await expect(
        page.locator('.tool-directory-card small').first()
      ).toHaveText('Make a group decision with minimal heartbreak.');
      await expect(page.locator('.tool-header')).toHaveCSS(
        'border-bottom-width',
        '2px'
      );

      await gotoHydratedPage(page, '/tools/ranked-choice');
      const votingBreadcrumb = page.getByRole('navigation', {
        name: 'Breadcrumb',
      });
      await expect(
        votingBreadcrumb.getByRole('link', { name: 'Forrest Deters' })
      ).toHaveAttribute('href', '/');
      await expect(
        votingBreadcrumb.getByRole('link', { name: 'Tools and Games' })
      ).toHaveAttribute('href', '/tools');
      await expect(
        votingBreadcrumb.locator('[aria-current="page"]')
      ).toHaveText('Ranked Choice Voting');
      await expect(
        page.getByText(
          'Group decision-making is hard. Maximize satisfaction and minimize grumbling with ranked-choice voting!'
        )
      ).toBeVisible();
      await expect(
        page.getByText(
          'Add your options, have everyone fill out a ballot, and let ranked-choice voting reveal the winner.'
        )
      ).toBeVisible();
    });

    test('ranked-choice action text maintains improved contrast', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      for (const name of ['Pizza', 'Tacos']) {
        await optionInput.fill(name);
        await page.getByRole('button', { name: 'Add option' }).click();
      }
      await page.getByRole('button', { name: 'Add ballot' }).click();
      const action = page.getByRole('button', { name: 'Tally votes' });
      const [foreground, background] = await action.evaluate((button) => {
        const style = getComputedStyle(button);
        return [style.color, style.backgroundColor];
      });
      expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(5.4);
    });

    test('eliminated options and the clear-data control remain accessible', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/tools/ranked-choice');
      const optionInput = page.getByRole('textbox', {
        name: 'New option name',
      });
      for (const name of ['Pizza', 'Tacos', 'Sushi']) {
        await optionInput.fill(name);
        await page.getByRole('button', { name: 'Add option' }).click();
      }
      for (const name of ['Pizza', 'Pizza', 'Tacos', 'Sushi']) {
        await page.getByRole('button', { name: 'Add ballot' }).click();
        await page
          .locator('fieldset')
          .last()
          .getByRole('combobox', { name: '#1' })
          .selectOption(name);
      }
      await page.getByRole('button', { name: 'Tally votes' }).click();
      await expect(page.getByText('(eliminated)').first()).toBeVisible();
      await page.getByRole('button', { name: 'Clear all saved data' }).hover();
      await expectNoAccessibilityViolations(page);
    });

    test('refined preview navigation and tool links work', async ({ page }) => {
      await gotoHydratedPage(page, '/design-refined');
      await expect(
        page.getByRole('link', { name: 'Metro', exact: true })
      ).toHaveCSS('text-decoration-line', 'underline');
      await page
        .getByRole('link', { name: 'Web development', exact: true })
        .click();
      await expect(page).toHaveURL(/#web-development$/);
      await page.getByRole('link', { name: 'Music', exact: true }).click();
      await expect(page).toHaveURL(/#music$/);
      await page.getByRole('link', { name: 'Tools', exact: true }).click();
      await expect(page).toHaveURL(/#tools$/);
      await page.getByRole('link', { name: /Ranked-choice voting/ }).click();
      await expect(page).toHaveURL(/\/tools\/ranked-choice$/);
      await expect(
        page.getByRole('heading', { name: 'Ranked Choice Voting' })
      ).toBeVisible();
    });

    test('design preview keyboard focus uses a dark outline', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/design-previews');
      const selector = page.getByRole('button', {
        name: /The Creative Studio/,
      });
      await selector.focus();
      await expect(selector).toHaveCSS('outline-color', 'rgb(91, 46, 13)');
    });

    test('refined preview jump links highlight their targets and support keyboard navigation', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await gotoHydratedPage(page, '/design-refined');
      await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'auto');

      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('link', { name: 'Skip to content' })
      ).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('#main-content')).toBeFocused();

      const musicLink = page.getByRole('link', { name: 'Music', exact: true });
      await musicLink.focus();
      await page.keyboard.press('Enter');
      const music = page.locator('#music');
      await expect(music).toBeFocused();
      await expect(page).toHaveURL(/#music$/);
      await expect(music).toHaveCSS('outline-style', 'solid');
      await expect(music).toHaveClass(/jump-highlight/);
      await expectNoAccessibilityViolations(page);

      await page.keyboard.press('Tab');
      await expect(
        page.getByRole('link', { name: /Browse my sheet music/ })
      ).toBeFocused();
      await page.goBack();
      await expect(page).toHaveURL(/#main-content$/);
      await page.goForward();
      await expect(page).toHaveURL(/#music$/);
      await expect(music).toHaveClass(/jump-highlight/);

      await page.goto('/design-refined#tools');
      await expect(page.locator('#tools')).toHaveClass(/jump-highlight/);
      await expect(
        page.getByRole('link', { name: 'Instagram', exact: true })
      ).toHaveAttribute('href', 'https://www.instagram.com/doctypeforrest');
    });

    test('jump highlighting clears and can be replayed', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await gotoHydratedPage(page, '/design-refined');
      const link = page.getByRole('link', { name: 'Music', exact: true });
      const target = page.locator('#music');
      await link.click();
      await expect(target).toHaveClass(/jump-highlight/);
      await expect(target).not.toHaveClass(/jump-highlight/, { timeout: 5000 });
      await link.click();
      await expect(target).toHaveClass(/jump-highlight/);
      await expect(target).not.toHaveClass(/jump-highlight/, { timeout: 5000 });
    });

    test('theme follows the system and persists across routes and reloads', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/');
      const toggle = page.getByRole('switch', { name: 'Dark mode' });
      const initial = colorScheme === 'dark' ? 'dark' : 'light';
      const next = initial === 'dark' ? 'light' : 'dark';
      await expect(page.locator('html')).toHaveAttribute('data-theme', initial);
      await toggle.focus();
      await expect(toggle).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Space');
      await expect(page.locator('html')).toHaveAttribute('data-theme', next);
      await expect(toggle).toHaveAttribute(
        'aria-checked',
        String(next === 'dark')
      );
      await page
        .getByRole('link', { name: 'See all tools and games ↗' })
        .click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', next);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', next);
      await expectNoAccessibilityViolations(page);
      await page.getByRole('link', { name: /Ranked-choice voting/ }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', next);
      await expectNoAccessibilityViolations(page);
    });

    test('text links have visible hover, focus and active states', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/');
      const metro = page.getByRole('link', { name: 'Metro', exact: true });
      const getColors = () =>
        metro.evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.color, style.backgroundColor];
        });
      const normal = await getColors();
      await metro.hover();
      const hovered = await getColors();
      expect(hovered).not.toEqual(normal);
      await expectNoAccessibilityViolations(page);
      await metro.focus();
      await expect(metro).toHaveCSS('outline-style', 'solid');
      await page.mouse.down();
      expect(await getColors()).not.toEqual(hovered);
      await expectNoAccessibilityViolations(page);
      await page.mouse.move(0, 0);
      await page.mouse.up();
    });

    test('dark headings retain their weight with more letter spacing', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/');
      const toggle = page.getByRole('switch', { name: 'Dark mode' });
      if (colorScheme === 'dark') await toggle.click();
      const styles = async (selector) =>
        page.locator(selector).evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            weight: style.fontWeight,
            spacing: parseFloat(style.letterSpacing),
          };
        });
      const lightTitle = await styles('#intro-heading');
      const lightSection = await styles('#web-heading');
      await toggle.click();
      const darkTitle = await styles('#intro-heading');
      const darkSection = await styles('#web-heading');
      expect(darkTitle.weight).toBe(lightTitle.weight);
      expect(darkSection.weight).toBe(lightSection.weight);
      expect(darkTitle.spacing).toBeGreaterThan(lightTitle.spacing);
      expect(darkSection.spacing).toBeGreaterThan(lightSection.spacing);
    });

    test('refined preview uses smooth scrolling when motion is allowed', async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await gotoHydratedPage(page, '/design-refined');
      await expect(page.locator('html')).toHaveCSS('scroll-behavior', 'smooth');
    });

    test('each design preview is accessible and links to the voting tool', async ({
      page,
    }) => {
      await gotoHydratedPage(page, '/design-previews');
      for (const name of [
        'The Personal Index',
        'The Creative Studio',
        'The Field Notes',
        'The Digital Commons',
      ]) {
        const button = page.getByRole('button', { name: new RegExp(name) });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
        await expect(
          page.locator('.concept a[href="/tools/ranked-choice"]')
        ).toBeVisible();
        await expectNoAccessibilityViolations(page);
      }
    });
  });
}
