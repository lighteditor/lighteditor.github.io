(function () {
  var root = document.documentElement;
  var all = function (s, el) {
    return Array.prototype.slice.call((el || document).querySelectorAll(s));
  };
  var still = matchMedia('(prefers-reduced-motion: reduce)');
  var darkQuery = matchMedia('(prefers-color-scheme: dark)');
  root.classList.add('js');
  all('button[hidden], .tabs[hidden]').forEach(function (b) {
    b.hidden = false;
  });

  // Theme
  var theme = document.querySelector('.tt');
  function dark() {
    return root.dataset.theme ? root.dataset.theme === 'dark' : darkQuery.matches;
  }
  function sync() {
    theme.setAttribute('aria-label', 'Switch to ' + (dark() ? 'light' : 'dark') + ' theme');
    document.querySelector('meta[name=theme-color]').content = dark() ? '#000000' : '#F9F9FA';
  }
  try {
    var saved = localStorage.getItem('theme');
    if (saved === 'dark' || saved === 'light') root.dataset.theme = saved;
  } catch (e) {}
  sync();
  theme.onclick = function () {
    root.dataset.theme = dark() ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch (e) {}
    sync();
  };

  // Pause every looping animation
  var motion = document.querySelector('.motion');
  motion.onclick = function () {
    var paused = root.toggleAttribute('data-paused');
    motion.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
    motion.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
    words();
  };

  // Rotating word list
  var list = document.querySelector('.words ul');
  var timer;
  function words() {
    clearInterval(timer);
    if (still.matches || root.hasAttribute('data-paused')) return;
    timer = setInterval(function () {
      list.appendChild(list.firstElementChild);
    }, 1800);
  }
  words();

  // Split headings into words, keeping their inline markup
  all('[data-words]').forEach(function (heading) {
    var walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    var n = 0;
    nodes.forEach(function (node) {
      var parts = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(function (piece) {
        if (!piece.trim()) return parts.appendChild(document.createTextNode(piece));
        var span = document.createElement('span');
        span.className = 'w';
        span.textContent = piece;
        span.style.transitionDelay = n++ * 0.07 + 's';
        parts.appendChild(span);
      });
      node.replaceWith(parts);
    });
  });

  // Reveal on scroll
  var sections = all('[data-reveal]');
  if (window.IntersectionObserver) {
    var seen = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          seen.unobserve(e.target);
        });
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    sections.forEach(function (s) {
      seen.observe(s);
    });
  } else
    sections.forEach(function (s) {
      s.classList.add('in');
    });

  // Scroll-linked progress for the card deck and mosaic
  var scrubs = all('.scrub');
  var queued = false;
  function scrub() {
    queued = false;
    scrubs.forEach(function (s) {
      var box = s.getBoundingClientRect();
      var span = box.height - innerHeight * 0.6;
      var p = still.matches ? 1 : Math.min(1, Math.max(0, (innerHeight * 0.3 - box.top) / span));
      s.style.setProperty('--p', p.toFixed(3));
    });
  }
  function queue() {
    if (!queued) queued = requestAnimationFrame(scrub);
  }
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  scrub();

  // Before and after
  var compare = document.querySelector('.ba');
  var range = compare.querySelector('input');
  function split(value) {
    range.value = value;
    compare.style.setProperty('--p', value + '%');
  }
  range.oninput = function () {
    split(range.value);
  };
  all('[data-ba]').forEach(function (b) {
    b.onclick = function () {
      split(b.dataset.ba);
    };
  });

  // Carousel
  var track = document.getElementById('shots');
  var thumb = document.querySelector('.progress span');
  all('.arrows button').forEach(function (b) {
    b.onclick = function () {
      track.scrollBy({
        left: b.dataset.dir * track.firstElementChild.offsetWidth,
        behavior: still.matches ? 'auto' : 'smooth',
      });
    };
  });
  track.addEventListener(
    'scroll',
    function () {
      var max = track.scrollWidth - track.clientWidth;
      thumb.style.setProperty('--x', (max ? (track.scrollLeft / max) * 300 : 0) + '%');
    },
    { passive: true },
  );

  // Tabs
  var tabs = all('[role=tab]');
  function choose(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      var panel = document.getElementById(t.getAttribute('aria-controls'));
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
      panel.hidden = !on;
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', t.id);
    });
  }
  tabs.forEach(function (t, i) {
    t.onclick = function () {
      choose(t);
    };
    t.onkeydown = function (e) {
      var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      var next = tabs[(i + step + tabs.length) % tabs.length];
      choose(next);
      next.focus();
    };
  });
  choose(tabs[1]);

  document.getElementById('year').textContent = new Date().getFullYear();
})();
