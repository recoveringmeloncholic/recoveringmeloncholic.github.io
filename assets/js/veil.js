/* Lifts the landing veil when the keyword is typed. */
(function () {
  var veil = document.querySelector('.veil');
  var key = veil && veil.dataset.key;
  if (!key || !window.crypto || !window.crypto.subtle) return; // needs https or localhost

  var MAX = 40; // longest keyword that can be matched
  var typed = '';
  var input = veil.querySelector('.veil-input');

  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }

  function lift() {
    try { localStorage.setItem('veil_key', key); } catch (e) {} // stay unlocked next visit
    document.documentElement.classList.add('unveiled');
    input.blur(); // closes the phone keyboard
    window.scrollTo(0, 0);
    window.dispatchEvent(new Event('resize')); // re-measure now the page is visible
    window.dispatchEvent(new Event('veil:lifted'));
  }

  // The keyword may follow other typing, so test every ending of what was typed.
  function check(text) {
    text = text.toLowerCase().slice(-MAX);
    var endings = [];
    for (var i = 0; i < text.length; i++) endings.push(sha256(text.slice(i)));
    Promise.all(endings).then(function (hashes) {
      if (hashes.indexOf(key) !== -1) lift();
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.target === input || e.ctrlKey || e.metaKey || e.key.length !== 1) return;
    if (document.documentElement.classList.contains('unveiled')) return;
    typed = (typed + e.key).slice(-MAX);
    check(typed);
  });

  // Phones: tap the last line to open the keyboard.
  veil.querySelector('.veil-sign').addEventListener('click', function () { input.focus(); });
  input.addEventListener('input', function () { check(input.value); });
})();
