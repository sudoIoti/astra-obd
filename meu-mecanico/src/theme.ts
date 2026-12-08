export type ThemePref = 'system' | 'dark' | 'light';

let current: ThemePref = 'system';
const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: light)') : null;

export function applyTheme(pref: ThemePref) {
  current = pref;
  const light = pref === 'light' || (pref === 'system' && mq?.matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f2f3f7' : '#07090e');
}

mq?.addEventListener('change', () => { if (current === 'system') applyTheme('system'); });
