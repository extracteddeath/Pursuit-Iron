/* B1080: Settings is a screen inside You, not a tab. Tests that need Settings open it the way a
   person does: the You tab, then its "All settings" row. */
export async function openSettings(page) {
    await page.waitForSelector('[data-tab="profile"]');
    await page.click('[data-tab="profile"]');
    await page.waitForSelector('[data-open-settings]');
    await page.$eval('[data-open-settings]', el => el.scrollIntoView({ block: 'center' }));
    await page.click('[data-open-settings]');
    await page.waitForSelector('.wpb-settings');
}
/* Loops that visit every destination still list 'settings' as a stop; reach it through You.
   navTab names the bottom-bar button that is selected for a destination. */
export const navTab = tab => tab === 'settings' ? 'profile' : tab;
export async function goTab(page, tab) {
    if (tab === 'settings') return openSettings(page);
    await page.click(`[data-tab="${tab}"]`);
}
/* B1080: the injury journal is reached from You (Today shows only an active injury). */
export async function openInjuries(page) {
    await page.waitForSelector('[data-tab="profile"]');
    await page.click('[data-tab="profile"]');
    await page.waitForSelector('[data-open-injuries]');
    await page.$eval('[data-open-injuries]', el => el.scrollIntoView({ block: 'center' }));
    await page.click('[data-open-injuries]');
}
/* B1091: Progress opens on its Overview (the native design). Tests about the session list open History
   the way a person does: the Progress tab, then its History tab. */
export async function openHistory(page) {
    await page.click('[data-tab="progress"]');
    await page.waitForSelector('.wpb-progress-tab');
    await page.$$eval('.wpb-progress-tab', tabs => tabs.find(t => t.textContent.trim() === 'History')?.click());
}
