import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Project overview', exact: true })).toBeVisible();
});
test('demonstration overview and both carriageways', async ({ page }) => {
  await expect(
    page.getByRole('button', { name: 'L-SUB-04 Unresolved NCR', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Carriageway', { exact: true }).selectOption('R');
  await expect(
    page.getByRole('button', { name: 'R-SUB-04 Unresolved NCR', exact: true }),
  ).toBeVisible();
  await page.getByLabel('Carriageway', { exact: true }).selectOption('L');
  await page.screenshot({ path: 'docs/overview.png', fullPage: true });
});
test('chainage cell reveals results raw observations and historical rule', async ({ page }) => {
  await page.getByRole('button', { name: 'L-SUB-04 Unresolved NCR', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'L-SUB-04', exact: true })).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'T-28' }).click();
  await expect(page.getByRole('heading', { name: 'Raw observations & calculation' })).toBeVisible();
  await expect(page.getByText(/DEMO-02 v1/)).toBeVisible();
  await expect(page.locator('pre')).toContainText('wetKg');
});
test('calculate moisture save and persist after reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Soil laboratory', exact: true }).click();
  await page.getByRole('button', { name: 'Calculate result', exact: true }).click();
  await expect(page.getByRole('heading', { name: '10.000 %', exact: true })).toBeVisible();
  await page.getByLabel('Test / specimen ID').fill('BROWSER-MOISTURE');
  await page.getByRole('button', { name: 'Save calculated test', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved BROWSER-MOISTURE');
  await page.reload();
  await page.getByRole('button', { name: 'Corridor quality', exact: true }).click();
  await page.getByLabel('Search records').fill('BROWSER-MOISTURE');
  await expect(page.getByRole('row').filter({ hasText: 'BROWSER-MOISTURE' })).toBeVisible();
});
test('criterion edit creates v2 and preserves prior evaluation snapshot', async ({ page }) => {
  await page.getByRole('button', { name: 'Criteria & reports', exact: true }).click();
  await page.getByRole('row').filter({ hasText: 'DEMO-02' }).click();
  await page.getByLabel('Lower limit', { exact: true }).fill('99');
  await page.getByRole('button', { name: 'Save new rule version', exact: true }).click();
  await expect(page.getByRole('row').filter({ hasText: 'DEMO-02' })).toContainText('v2');
  await page.getByRole('button', { name: 'Corridor quality', exact: true }).click();
  await page.getByLabel('Search records').fill('T-28');
  await page.getByRole('row').filter({ hasText: 'T-28' }).click();
  await expect(page.getByText(/DEMO-02 v1/)).toBeVisible();
});
test('create NCR retains the original concrete record', async ({ page }) => {
  await page.getByRole('button', { name: 'Corridor quality', exact: true }).click();
  await page.getByLabel('Search records').fill('CUBE-1');
  await page.getByRole('row').filter({ hasText: 'CUBE-1' }).click();
  await page.getByRole('button', { name: 'Create NCR', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nonconformities', exact: true })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Original result retained');
  await expect(page.locator('.ncr-card')).toHaveCount(5);
});
test('linked retest does not erase failure and closure requires recorded review', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Soil laboratory', exact: true }).click();
  await page.getByLabel('Test procedure').selectOption('Relative compaction');
  await page.getByLabel('Wet soil mass (kg)', { exact: true }).fill('2.156');
  await page.getByLabel('Construction lot', { exact: true }).selectOption('L-SUB-04');
  await page.getByLabel('Linked original (retest only)').selectOption('T-28');
  await page.getByLabel('Test / specimen ID').fill('BROWSER-RETEST');
  await page.getByRole('button', { name: 'Calculate result', exact: true }).click();
  await expect(page.getByRole('heading', { name: '98.000 %', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Save calculated test', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved BROWSER-RETEST');
  await page.getByRole('button', { name: 'Nonconformities', exact: true }).click();
  const card = page.locator('.ncr-card').filter({ hasText: 'NCR-001' });
  await expect(card).toContainText('BROWSER-RETEST');
  for (let i = 0; i < 7; i++) {
    await page
      .getByLabel('Transition comment')
      .fill('Browser verification: recorded corrective evidence and reviewer decision.');
    await card.getByRole('button', { name: /Advance to/ }).click();
  }
  await expect(card.locator('.badge')).toHaveText('Closed by recorded reviewer action');
  await card.getByText('Event history (8)').click();
  await expect(card).toContainText('Original result retained');
});
test('report download contains portable evidence and charts', async ({ page }) => {
  const done = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export report', exact: true }).click();
  const dl = await done;
  expect(dl.suggestedFilename()).toBe('PaveCheck-technical-report.html');
  const content = await fs.readFile((await dl.path())!, 'utf8');
  expect(content).toContain('<svg');
  expect(content).toContain('NCR-001');
  expect(content).toContain('Preliminary quality-control record');
});
test('project settings survive reload', async ({ page }) => {
  await page.getByRole('button', { name: 'Project setup', exact: true }).click();
  await page.getByLabel('Project name', { exact: true }).fill('Browser persistence verification');
  await page.reload();
  await expect(page.getByText('Browser persistence verification', { exact: true })).toBeVisible();
});
test('CSV import rejects malformed records without mutation', async ({ page }) => {
  await page.getByRole('button', { name: 'Import data', exact: true }).click();
  await page.getByLabel('Import content').fill('test_id,lot_id\nX,NO-SUCH-LOT');
  await page.getByRole('button', { name: 'Validate and import', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Missing required field');
  await page.getByRole('button', { name: 'Close import', exact: true }).click();
  await expect(page.locator('.metric-value').last()).toHaveText('2');
});
test('mobile navigation and lot evidence remain accessible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Corridor quality', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Corridor quality', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'L-EMB-01 Ready for review', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'L-EMB-01', exact: true })).toBeVisible();
  await page.screenshot({ path: 'docs/mobile-lot.png', fullPage: false });
});
