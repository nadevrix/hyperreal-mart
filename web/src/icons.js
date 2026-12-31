// The few signs on our buttons, drawn on a 24 by 24 grid with one thickness of line.
const line = {
  play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', pause: '<path d="M8.5 6v12M15.5 6v12" stroke-width="3.4"/>', next: '<path d="M6 6v12l8.5-6z" fill="currentColor"/><path d="M18 6v12"/>',
  walk: '<circle cx="13" cy="4.6" r="1.9" fill="currentColor"/><path d="M12.6 8.6 11 14l3 2.6 1 4.4M11 14l-1.6 3.4L6.5 21M12.6 8.6l-3.8 1.8-1 3.4M12.6 8.6l2 2.8 3.2 1"/>', film: '<path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4"/><circle cx="12" cy="12" r="2.6"/>',
  lens: '<path d="M4 7.5 15.5 5l1.6 5.4L5.6 13z"/><path d="M8.6 12.4 10 17h5M4 20v-6"/>', panel: '<path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5zM9 8h6M9 12h6"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>', mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>', back: '<path d="M14.5 5 7.5 12l7 7"/>', prev: '<path d="M18 6v12l-8.5-6z" fill="currentColor"/><path d="M6 6v12"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', small: '<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>', tick: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', again: '<path d="M5 12a7 7 0 1 0 2.4-5.3M5 4v4h4"/>',
  key: '<circle cx="8" cy="15.5" r="4"/><path d="m11 12.5 8-8M15.5 8l3 3"/>',
  up: '<path d="M12 19V6M6 11.5 12 5.5l6 6"/>', down: '<path d="M12 5v13M6 12.5l6 6 6-6"/>', west: '<path d="M19 12H6M11.5 6l-6 6 6 6"/>', east: '<path d="M5 12h13M12.5 6l6 6-6 6"/>',
}
export const icon = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${line[k]}</svg>`
