// The list of the twelve effects with their keys. A tool for us while building; milestone 6 replaces it with quality settings.
import { EFFECTS } from '../render/uniforms.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export function createEffectsPanel(on, onChange) {
  const panel = document.querySelector('#effects');
  const buttons = EFFECTS.map((name, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `<kbd>${KEYS[i]}</kbd>${name}`;
    button.onclick = () => { toggle(i); button.blur(); };
    panel.append(button);
    return button;
  });
  const show = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(!!on[i + 1])));
  const toggle = (i) => { on[i + 1] = on[i + 1] ? 0 : 1; show(); onChange?.(); };
  show();
  return {
    show,
    handleKey(e) {
      const i = KEYS.indexOf(e.key);
      if (i >= 0) toggle(i);
      if (e.code === 'KeyE') panel.hidden = !panel.hidden;
    },
  };
}
