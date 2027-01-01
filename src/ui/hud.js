// What is on the screen while driving, and the result.
const $ = (selector) => document.querySelector(selector);
const MPH = 2.23694;

export const formatTime = (seconds) => {
  const hundredths = Math.round(seconds * 100);
  return `${Math.floor(hundredths / 6000)}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, '0')}`;
};
export const formatGap = (seconds) => `${seconds < 0 ? '−' : '+'}${Math.abs(seconds).toFixed(2)}`;

// Only touches the page when something really changes.
const setText = (element, text) => { if (element.textContent !== text) element.textContent = text; };
const setClass = (element, name) => { if (element.className !== name) element.className = name; };
const gapClass = (gap) => (gap === null ? '' : gap <= 0 ? 'ahead' : 'behind');

export function createHud(stage) {
  const clock = $('#clock'), split = $('#split'), speed = $('#speed'), gear = $('#gear'), count = $('#count'), me = $('#me'), other = $('#other'), lead = $('#lead'), message = $('#message');
  let quiet = 0;
  const part = (s) => Math.min(1, Math.max(0, (s - stage.start) / (stage.finish - stage.start)));
  for (const s of stage.checkpoints) {
    const mark = document.createElement('i');
    mark.style.bottom = `${part(s) * 100}%`;
    $('#way').append(mark);
  }
  return {
    update(run) {
      const { car, gap, splits } = run, ghost = run.ghostAt(run.time);
      setText(clock, formatTime(run.clock));
      setText(split, run.finished || !splits.length ? '' : gap === null ? formatTime(splits.at(-1)) : formatGap(gap));
      setClass(split, gapClass(gap));
      setText(speed, String(Math.round(car.v * MPH)));
      setText(gear, String(car.gear + 1));
      setText(count, run.countdown > 0 ? String(Math.ceil(run.countdown)) : run.clock < 0.8 ? 'GO' : '');
      me.style.bottom = `${part(car.s) * 100}%`;
      other.hidden = !ghost;
      const metres = run.ghostLead, name = run.best?.pace ? 'Pace car' : 'Ghost';
      setText(lead, metres === null || run.finished ? '' : Math.abs(metres) < 2 ? `${name} beside you` : `${name} ${Math.abs(metres).toFixed(0)} m ${metres > 0 ? 'ahead' : 'behind'}`);
      if (ghost) other.style.bottom = `${part(ghost.s) * 100}%`;
    },
    // a line at the bottom for two seconds
    say(text) {
      setText(message, text);
      clearTimeout(quiet);
      quiet = setTimeout(() => setText(message, ''), 2000);
    },
    showResult(run) {
      const { best, gap } = run;
      setText($('#result-time'), formatTime(run.finishTime));
      setText($('#result-note'), !best ? 'Your first time on this stage' : best.pace ? `The pace car took ${formatTime(best.time)}. Next time you race yourself` : gap < 0 ? `New best, ${Math.abs(gap).toFixed(2)} s faster` : `Your best is ${formatTime(best.time)}`);
      const rows = [...run.splits.map((t, i) => [`Checkpoint ${i + 1}`, t, best?.splits[i]]), ['Finish', run.finishTime, best?.time]];
      $('#result-splits').replaceChildren(...rows.map(([name, time, bestTime]) => {
        const row = document.createElement('tr'), difference = bestTime === undefined ? null : time - bestTime;
        for (const [text, kind] of [[name, ''], [formatTime(time), ''], [difference === null ? '' : formatGap(difference), gapClass(difference)]]) {
          const cell = document.createElement('td');
          cell.textContent = text;
          cell.className = kind;
          row.append(cell);
        }
        return row;
      }));
      $('#result').hidden = false;
    },
    hideResult() { $('#result').hidden = true; },
  };
}
