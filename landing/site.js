(function () {
  var r = document.documentElement,
    b = document.querySelector('.tt'),
    m = matchMedia('(prefers-color-scheme: dark)');
  function dark() {
    return r.dataset.theme ? r.dataset.theme === 'dark' : m.matches;
  }
  function sync() {
    b.textContent = dark() ? 'Light' : 'Dark';
    b.setAttribute('aria-label', 'Switch to ' + (dark() ? 'light' : 'dark') + ' theme');
    document.querySelector('meta[name=theme-color]').content = dark() ? '#000000' : '#FFFFFF';
  }
  try {
    var t = localStorage.getItem('theme');
    if (t === 'dark' || t === 'light') r.dataset.theme = t;
  } catch (e) {}
  b.hidden = false;
  sync();
  b.onclick = function () {
    r.dataset.theme = dark() ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', r.dataset.theme);
    } catch (e) {}
    sync();
  };
  if (m.addEventListener)
    m.addEventListener('change', function () {
      if (!r.dataset.theme) sync();
    });
  var a = document.querySelector('.ba');
  a.querySelector('input').oninput = function () {
    a.style.setProperty('--p', this.value + '%');
  };
  document.getElementById('year').textContent = new Date().getFullYear();
})();
