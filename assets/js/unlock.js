/* Reveals restricted entries once the passphrase has been entered. */
(function () {
  var modal = document.getElementById('unlock-modal');
  if (!modal) return;

  var input = document.getElementById('unlock-input');
  var error = document.getElementById('unlock-error');

  function sha256(text) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
      return Array.prototype.map.call(new Uint8Array(buf), function (b) {
        return ('0' + b.toString(16)).slice(-2);
      }).join('');
    });
  }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('[data-unlock]')) return;
    input.value = '';
    error.textContent = '';
    modal.showModal();
  });

  document.getElementById('unlock-cancel').addEventListener('click', function () { modal.close(); });

  document.getElementById('unlock-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!window.crypto || !window.crypto.subtle) { // needs https or localhost
      error.textContent = 'Please open this site over https to unlock it.';
      return;
    }
    sha256(input.value.trim().toLowerCase()).then(function (hash) {
      if (hash !== modal.dataset.key) {
        error.textContent = 'That passphrase did not work.';
        return;
      }
      try { localStorage.setItem('unlock_key', hash); } catch (err) {} // remember on this device
      document.documentElement.classList.add('unlocked');
      modal.close();
    });
  });
})();
