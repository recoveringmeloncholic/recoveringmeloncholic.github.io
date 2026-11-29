/* Wordle gate: blocks the home page until today's word is guessed. */
(function () {
  var cfg = window.WORDLE_CONFIG;
  if (!cfg || !cfg.words || !cfg.words.length) return;

  var LEN = 5;
  var MAX = cfg.max_guesses || 6;
  var STORE = 'wordle_state_v1';
  var words = cfg.words.map(function (w) { return String(w).toLowerCase(); });

  function track(name, params) {
    try {
      if (typeof window.gtag === 'function') window.gtag('event', name, params || {});
    } catch (e) {}
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  var now = new Date();
  var today = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());

  function dayIndex() {
    var e = String(cfg.epoch || '2026-01-01').split('-').map(Number);
    var epoch = Date.UTC(e[0], e[1] - 1, e[2]);
    var t = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    var d = Math.floor((t - epoch) / 86400000);
    var n = words.length;
    return ((d % n) + n) % n;
  }
  var answer = words[dayIndex()];

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(STORE));
      if (s && s.date === today) return s;
    } catch (e) {}
    return { date: today, solved: false, guesses: [], attempts: 1 };
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (e) {}
  }

  var state = load();
  if (state.solved) {
    track('wordle_skipped', { reason: 'already_solved_today', date: today });
    return;
  }

  // ---- Build UI ----
  var root = document.documentElement;
  root.classList.add('wordle-locked');

  var overlay = document.createElement('div');
  overlay.className = 'wordle-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Daily word puzzle');
  overlay.innerHTML =
    '<div class="wordle-panel">' +
      '<h2 class="wordle-title">Guess the word to read the blog</h2>' +
      '<p class="wordle-sub">A new 5-letter word every day. ' + MAX + ' tries.</p>' +
      '<div class="wordle-board" id="wordle-board"></div>' +
      '<div class="wordle-message" id="wordle-message" aria-live="polite"></div>' +
      '<div class="wordle-keyboard" id="wordle-keyboard"></div>' +
      '<button type="button" class="wordle-retry" id="wordle-retry" hidden>Try again</button>' +
    '</div>';
  document.body.appendChild(overlay);

  var boardEl = overlay.querySelector('#wordle-board');
  var msgEl = overlay.querySelector('#wordle-message');
  var kbEl = overlay.querySelector('#wordle-keyboard');
  var retryEl = overlay.querySelector('#wordle-retry');

  var rows = [];
  for (var r = 0; r < MAX; r++) {
    var row = document.createElement('div');
    row.className = 'wordle-row';
    var cells = [];
    for (var c = 0; c < LEN; c++) {
      var cell = document.createElement('div');
      cell.className = 'wordle-cell';
      row.appendChild(cell);
      cells.push(cell);
    }
    boardEl.appendChild(row);
    rows.push(cells);
  }

  var keyRows = ['qwertyuiop', 'asdfghjkl', '!zxcvbnm?'];
  var keyEls = {};
  keyRows.forEach(function (kr) {
    var div = document.createElement('div');
    div.className = 'wordle-key-row';
    kr.split('').forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'wordle-key';
      var key = k === '!' ? 'enter' : k === '?' ? 'back' : k;
      b.textContent = key === 'enter' ? 'Enter' : key === 'back' ? '⌫' : key;
      if (key.length > 1) b.classList.add('wordle-key-wide');
      b.dataset.key = key;
      b.addEventListener('click', function () { press(key); });
      div.appendChild(b);
      keyEls[key] = b;
    });
    kbEl.appendChild(div);
  });

  var current = '';
  var over = false;

  function score(guess) {
    var res = [];
    var pool = {};
    var i;
    for (i = 0; i < LEN; i++) {
      if (guess[i] === answer[i]) res[i] = 'correct';
      else pool[answer[i]] = (pool[answer[i]] || 0) + 1;
    }
    for (i = 0; i < LEN; i++) {
      if (res[i]) continue;
      if (pool[guess[i]] > 0) { res[i] = 'present'; pool[guess[i]]--; }
      else res[i] = 'absent';
    }
    return res;
  }

  var rank = { absent: 1, present: 2, correct: 3 };
  function paintRow(i, guess) {
    var res = score(guess);
    for (var c = 0; c < LEN; c++) {
      var cell = rows[i][c];
      cell.textContent = guess[c];
      cell.className = 'wordle-cell wordle-' + res[c];
      var k = keyEls[guess[c]];
      if (k) {
        var prev = k.dataset.state;
        if (!prev || rank[res[c]] > rank[prev]) {
          k.dataset.state = res[c];
          k.className = 'wordle-key wordle-' + res[c];
        }
      }
    }
  }

  function renderCurrent() {
    var i = state.guesses.length;
    if (i >= MAX) return;
    for (var c = 0; c < LEN; c++) {
      rows[i][c].textContent = current[c] || '';
      rows[i][c].classList.toggle('wordle-filled', !!current[c]);
    }
  }

  function say(t) { msgEl.textContent = t || ''; }

  function shake() {
    var el = boardEl.children[state.guesses.length];
    if (!el) return;
    el.classList.remove('wordle-shake');
    void el.offsetWidth;
    el.classList.add('wordle-shake');
  }

  function win() {
    over = true;
    state.solved = true;
    save();
    track('wordle_solved', {
      date: today,
      guesses: state.guesses.length,
      attempts: state.attempts
    });
    say('Solved in ' + state.guesses.length + (state.guesses.length === 1 ? ' guess' : ' guesses') + '! Welcome in.');
    setTimeout(function () {
      overlay.classList.add('wordle-hide');
      root.classList.remove('wordle-locked');
      document.removeEventListener('keydown', onKey);
      setTimeout(function () { overlay.remove(); }, 600);
    }, 1400);
  }

  function lose() {
    over = true;
    save();
    track('wordle_failed', { date: today, attempts: state.attempts });
    say('Out of guesses. Give it another go.');
    retryEl.hidden = false;
  }

  function submit() {
    if (over) return;
    if (current.length < LEN) { say('Not enough letters'); shake(); return; }
    if (cfg.strict_guesses && words.indexOf(current) === -1) {
      say('Not in word list'); shake(); return;
    }
    say('');
    var guess = current;
    var i = state.guesses.length;
    state.guesses.push(guess);
    current = '';
    paintRow(i, guess);
    save();
    if (i === 0 && state.attempts === 1) track('wordle_started', { date: today });
    track('wordle_guess', { date: today, guess_number: i + 1, attempt: state.attempts });
    if (guess === answer) win();
    else if (state.guesses.length >= MAX) lose();
  }

  function press(k) {
    if (over) return;
    if (k === 'enter') submit();
    else if (k === 'back') { current = current.slice(0, -1); renderCurrent(); say(''); }
    else if (/^[a-z]$/.test(k) && current.length < LEN) { current += k; renderCurrent(); }
  }

  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); press('enter'); }
    else if (e.key === 'Backspace') { e.preventDefault(); press('back'); }
    else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toLowerCase());
  }
  document.addEventListener('keydown', onKey);

  retryEl.addEventListener('click', function () {
    state.guesses = [];
    state.attempts++;
    save();
    current = '';
    over = false;
    retryEl.hidden = true;
    say('');
    rows.forEach(function (cells) {
      cells.forEach(function (cell) { cell.textContent = ''; cell.className = 'wordle-cell'; });
    });
    Object.keys(keyEls).forEach(function (k) {
      keyEls[k].className = 'wordle-key' + (k.length > 1 ? ' wordle-key-wide' : '');
      delete keyEls[k].dataset.state;
    });
    track('wordle_retry', { date: today, attempt: state.attempts });
  });

  // Restore saved progress from earlier in the day.
  var saved = state.guesses.slice();
  state.guesses = [];
  saved.forEach(function (g, i) {
    state.guesses.push(g);
    paintRow(i, g);
  });
  if (saved.length && saved[saved.length - 1] === answer) { win(); }
  else if (saved.length >= MAX) { lose(); }

  track('wordle_rendered', {
    date: today,
    resumed: saved.length > 0,
    guesses_so_far: saved.length
  });
})();
