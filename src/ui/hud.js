const $ = (selector) => document.querySelector(selector);
const MPH = 2.23694;

export const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;

// Only touches the page when a text really changes.
const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };

export function createHud() {
  const place = $('#place'), speed = $('#speed');
  return {
    update(race) {
      setText(place, `P${race.position}`);
      setText(speed, String(Math.round(race.player.v * MPH)));
    },
    showResult(race) {
      setText($('#result-text'), `P${race.finishPosition}   ${formatTime(race.finishTime)}`);
      $('#result').hidden = false;
    },
    hideResult() { $('#result').hidden = true; },
  };
}
