const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'handbrake',
};

// Keeps `controls` up to date with the keys that are held, and calls onPress(event) once per other key.
export function listenToKeys(controls, onPress) {
  const held = new Set();
  const update = () => {
    for (const name of Object.values(KEYS)) controls[name] = 0;
    for (const code of held) controls[KEYS[code]] = 1;
  };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (KEYS[e.code]) {
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
      held.add(e.code);
      update();
    }
    if (!e.repeat) onPress(e);
  });
  addEventListener('keyup', (e) => { if (held.delete(e.code)) update(); });
  addEventListener('blur', () => { held.clear(); update(); });
}
