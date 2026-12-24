/**
 * Very light taps, only in answer to the learner's own moves. Android vibrates. iPhones have no
 * vibration API: toggling a switch control gives a tick on some iOS versions, and does nothing on others.
 */
let on = true;
let label: HTMLLabelElement | undefined;
export const setHaptics = (v: boolean) => { on = v; };
const tick = () => {
  if (!label) {
    label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.display = 'none';
    const input = document.createElement('input');
    input.type = 'checkbox'; input.setAttribute('switch', ''); input.tabIndex = -1;
    label.append(input); document.head.append(label);
  }
  label.click();
};
const buzz = (pattern: number | number[]) => { if (!on) return; if (navigator.vibrate) navigator.vibrate(pattern); else if (/iP(hone|ad)|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) tick(); };
export const haptic = { move: () => buzz(8), wrong: () => buzz([10, 70, 10]) };
