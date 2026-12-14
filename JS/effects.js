// Interactive 3D effects and animations: card tilt, heading word flips,
// text scramble, count-up stats, magnetic buttons, ripples, cursor light,
// scroll progress and project-filter flips. Pairs with CSS/effects-3d.css.
// Everything is progressive enhancement; reduced-motion users get the
// static page, and mouse-only effects are skipped on touch screens.
(function () {
  'use strict';

  function matches(query) {
    return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  }

  var reduceMotion = matches('(prefers-reduced-motion: reduce)');
  var finePointer = matches('(hover: hover) and (pointer: fine)');
  var SCRAMBLE_CHARS = '!<>-_\\/[]{}=+*^?#ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

  function forEach(list, fn) {
    Array.prototype.forEach.call(list, fn);
  }

  // Runs `fn` once the loading screen has gone (see JS/loading.js).
  function whenLoaded(fn) {
    if (!document.body.classList.contains('loading')) {
      fn();
      return;
    }
    document.addEventListener('site:loaded', function handler() {
      document.removeEventListener('site:loaded', handler);
      fn();
    });
  }

  // Calls `fn(el)` the first time each element scrolls into view.
  function onFirstView(elements, fn, threshold) {
    if (!elements.length) return;
    if (!('IntersectionObserver' in window)) {
      whenLoaded(function () { forEach(elements, fn); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        whenLoaded(function () { fn(entry.target); });
      });
    }, { threshold: threshold || 0.3 });
    forEach(elements, function (el) { observer.observe(el); });
  }

  // ---------- Pure helpers (exported for tests) ----------

  // "5+" -> { prefix: '', value: 5, suffix: '+', decimals: 0 }
  function parseStat(text) {
    var match = /^(\D*?)(\d+(?:\.\d+)?)(.*)$/.exec(String(text).trim());
    if (!match) return null;
    var decimals = match[2].indexOf('.') === -1 ? 0 : match[2].split('.')[1].length;
    return { prefix: match[1], value: parseFloat(match[2]), suffix: match[3], decimals: decimals };
  }

  function formatStat(stat, value) {
    return stat.prefix + value.toFixed(stat.decimals) + stat.suffix;
  }

  // One frame of the decode effect: the first `progress` share of the text
  // is final, the rest is random characters (spaces and punctuation kept).
  function scrambleFrame(text, progress, random) {
    var rand = random || Math.random;
    var revealed = Math.floor(text.length * progress);
    var out = '';
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (i < revealed || /[\s·.,&]/.test(ch)) out += ch;
      else out += SCRAMBLE_CHARS.charAt(Math.floor(rand() * SCRAMBLE_CHARS.length));
    }
    return out;
  }

  // Wraps every word of a heading in <span class="w"> so the words can flip
  // in one by one. Child elements (e.g. .gradient-text) count as one word;
  // <br> is kept. The visible text does not change.
  function splitWords(el) {
    if (el.classList.contains('split-words')) return el;
    var index = 0;
    forEach(Array.prototype.slice.call(el.childNodes), function (node) {
      if (node.nodeType === 3) {
        var fragment = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) {
            fragment.appendChild(document.createTextNode(part));
            return;
          }
          var span = document.createElement('span');
          span.className = 'w';
          span.textContent = part;
          span.style.setProperty('--wi', index++);
          fragment.appendChild(span);
        });
        el.replaceChild(fragment, node);
      } else if (node.nodeType === 1 && node.tagName !== 'BR') {
        node.classList.add('w');
        if (window.getComputedStyle && window.getComputedStyle(node).display === 'block') {
          node.classList.add('w-block');
        }
        node.style.setProperty('--wi', index++);
      }
    });
    el.classList.add('split-words');
    return el;
  }

  // ---------- Effects ----------

  function staggerChildren() {
    var groups = [
      '.tag', '.chip', '.trust-badge', '.tech-badge', '.stat-row', '.soft-skill-list li', '.earlier-row',
      '.cefr-grid > div', '.highlight-item', '.contact-card', '.timeline-row', '.nav-menu .nav-link',
      '.hero-actions .btn',
    ];
    groups.forEach(function (selector) {
      var counters = new Map();
      forEach(document.querySelectorAll(selector), function (el) {
        var parent = el.parentElement;
        var i = counters.get(parent) || 0;
        el.style.setProperty('--i', i);
        counters.set(parent, i + 1);
      });
    });
  }

  // Elements in the left/right column swing in from their side; siblings
  // in a grid are staggered.
  function prepareReveals() {
    var vw = window.innerWidth || document.documentElement.clientWidth;
    var vh = window.innerHeight || document.documentElement.clientHeight;
    forEach(document.querySelectorAll('.reveal'), function (el) {
      var rect = el.getBoundingClientRect();
      // Rotating a very tall block looks odd and pushes it off screen.
      if (rect.height > vh * 0.8) el.classList.add('reveal-tall');
      if (rect.width && rect.width < vw * 0.6) {
        var center = rect.left + rect.width / 2;
        if (center < vw * 0.42) el.classList.add('from-left');
        else if (center > vw * 0.58) el.classList.add('from-right');
      }
      var siblings = Array.prototype.filter.call(el.parentElement.children, function (child) {
        return child.classList.contains('reveal');
      });
      var index = siblings.indexOf(el);
      if (index > 0) el.style.setProperty('--reveal-delay', (index % 4) * 0.1 + 's');
    });
  }

  function animateHeadings() {
    var headings = document.querySelectorAll(
      '.hero-heading, .section-header h2, .split-heading, .skills-heading, .projects-heading, .contact-heading'
    );
    forEach(headings, splitWords);

    var hero = document.querySelector('.hero-heading');
    whenLoaded(function () {
      setTimeout(function () { if (hero) hero.classList.add('words-in'); }, 150);
    });
    var rest = Array.prototype.filter.call(headings, function (h) { return h !== hero; });
    onFirstView(rest, function (h) { h.classList.add('words-in'); }, 0.4);
  }

  function scrambleText(el, duration) {
    var finalText = el.textContent;
    var start = null;
    function frame(now) {
      if (start === null) start = now;
      var progress = Math.min(1, (now - start) / duration);
      el.textContent = progress < 1 ? scrambleFrame(finalText, progress) : finalText;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function animateEyebrows() {
    var eyebrows = Array.prototype.filter.call(
      document.querySelectorAll('.eyebrow, .eyebrow-number, .eyebrow-badge'),
      function (el) { return el.children.length === 0 && el.textContent.trim(); }
    );
    onFirstView(eyebrows, function (el) { scrambleText(el, 900); }, 0.6);
  }

  function countUp(el, duration) {
    var original = el.textContent;
    var stat = parseStat(original);
    if (!stat) return;
    var start = null;
    function frame(now) {
      if (start === null) start = now;
      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      el.textContent = t < 1 ? formatStat(stat, stat.value * eased) : original;
      if (t < 1) requestAnimationFrame(frame);
    }
    el.textContent = formatStat(stat, 0);
    requestAnimationFrame(frame);
  }

  function animateStats() {
    onFirstView(document.querySelectorAll('.stat-value'), function (el) { countUp(el, 1600); }, 0.6);
  }

  // Card tilts towards the cursor; --mx/--my drive the glare.
  function tilt(el, maxDeg) {
    el.classList.add('tilt');
    var frame = 0;
    var lastEvent = null;
    function apply() {
      frame = 0;
      var rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var px = (lastEvent.clientX - rect.left) / rect.width;
      var py = (lastEvent.clientY - rect.top) / rect.height;
      el.style.setProperty('--tilt-x', ((0.5 - py) * maxDeg * 2).toFixed(2) + 'deg');
      el.style.setProperty('--tilt-y', ((px - 0.5) * maxDeg * 2).toFixed(2) + 'deg');
      el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    }
    el.addEventListener('pointermove', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      lastEvent = event;
      if (!frame) frame = requestAnimationFrame(apply);
    });
    el.addEventListener('pointerleave', function () {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
    });
  }

  function setupTilt() {
    forEach(document.querySelectorAll('.card, .highlights-panel, .stat-card, .tip-box, .skills-cta, .contact-cta'),
      function (el) {
        var width = el.offsetWidth;
        tilt(el, width > 700 ? 3 : width > 450 ? 5 : 9);
      });
    var showcase = document.querySelector('.showcase-card');
    if (showcase) tilt(showcase, 14);
  }

  // Buttons lean towards the cursor.
  function setupMagnetic() {
    forEach(document.querySelectorAll('.btn, .nav-cta, .contact-cta-socials a, #btn-back-top .button'), function (el) {
      el.addEventListener('pointermove', function (event) {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        var rect = el.getBoundingClientRect();
        var dx = event.clientX - (rect.left + rect.width / 2);
        var dy = event.clientY - (rect.top + rect.height / 2);
        el.style.translate = (dx * 0.25).toFixed(1) + 'px ' + (dy * 0.35).toFixed(1) + 'px';
      });
      el.addEventListener('pointerleave', function () { el.style.translate = ''; });
    });
  }

  function setupRipples() {
    document.addEventListener('pointerdown', function (event) {
      var target = event.target.closest && event.target.closest('.btn, .nav-cta, .filter-tab');
      if (!target) return;
      var rect = target.getBoundingClientRect();
      var size = Math.max(rect.width, rect.height);
      var ripple = document.createElement('span');
      ripple.className = 'ripple';
      ripple.style.width = ripple.style.height = size + 'px';
      ripple.style.left = event.clientX - rect.left - size / 2 + 'px';
      ripple.style.top = event.clientY - rect.top - size / 2 + 'px';
      target.appendChild(ripple);
      setTimeout(function () { ripple.remove(); }, 800);
    });
  }

  // Scroll progress bar, navbar state and the back-to-top progress ring.
  function setupScroll() {
    var bar = document.createElement('div');
    bar.id = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    var navbar = document.getElementById('navbar');
    var backToTop = document.querySelector('#btn-back-top .button');
    var frame = 0;

    function update() {
      frame = 0;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      bar.style.transform = 'scaleX(' + progress.toFixed(4) + ')';
      if (backToTop) backToTop.style.setProperty('--progress', progress.toFixed(4));
      if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 20);
    }
    window.addEventListener('scroll', function () {
      if (!frame) frame = requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  // Soft light + ring that follow the cursor, and mouse-driven 3D
  // illustrations (laptops, section icons).
  function setupCursor() {
    var glow = document.createElement('div');
    glow.id = 'cursor-glow';
    var ring = document.createElement('div');
    ring.id = 'cursor-ring';
    glow.setAttribute('aria-hidden', 'true');
    ring.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glow);
    document.body.appendChild(ring);

    var illustrations = document.querySelectorAll('.laptop, .icon-showcase');
    var target = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    var ringPos = { x: target.x, y: target.y };
    var running = false;

    function loop() {
      ringPos.x += (target.x - ringPos.x) * 0.2;
      ringPos.y += (target.y - ringPos.y) * 0.2;
      ring.style.transform = 'translate3d(' + ringPos.x.toFixed(1) + 'px,' + ringPos.y.toFixed(1) + 'px,0)';
      if (Math.abs(target.x - ringPos.x) > 0.3 || Math.abs(target.y - ringPos.y) > 0.3) {
        requestAnimationFrame(loop);
      } else {
        running = false;
      }
    }

    window.addEventListener('pointermove', function (event) {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      document.documentElement.classList.add('cursor-active');
      target.x = event.clientX;
      target.y = event.clientY;
      glow.style.transform = 'translate3d(' + target.x + 'px,' + target.y + 'px,0)';
      var nx = (target.x / window.innerWidth) * 2 - 1;
      var ny = (target.y / window.innerHeight) * 2 - 1;
      forEach(illustrations, function (el) {
        el.style.setProperty('--mx-n', nx.toFixed(3));
        el.style.setProperty('--my-n', ny.toFixed(3));
      });
      if (!running) {
        running = true;
        requestAnimationFrame(loop);
      }
    }, { passive: true });

    document.addEventListener('pointerover', function (event) {
      var interactive = event.target.closest &&
        event.target.closest('a, button, input, textarea, .card, .tag, .chip, .filter-tab');
      ring.classList.toggle('hover', !!interactive);
    });
    document.addEventListener('pointerdown', function () { ring.classList.add('down'); });
    document.addEventListener('pointerup', function () { ring.classList.remove('down'); });
    document.documentElement.addEventListener('pointerleave', function () {
      document.documentElement.classList.remove('cursor-active');
    });
  }

  // Re-run the flip-in animation on the cards a filter tab shows.
  function setupProjectFlip() {
    forEach(document.querySelectorAll('.filter-tab'), function (tab) {
      tab.addEventListener('click', function () {
        var index = 0;
        forEach(document.querySelectorAll('.project-card'), function (card) {
          card.classList.remove('flip-in');
          if (card.style.display === 'none') return;
          void card.offsetWidth; // restart the animation
          card.style.setProperty('--fi', index++);
          card.classList.add('flip-in');
        });
      });
    });
  }

  function init() {
    staggerChildren();
    setupScroll();
    if (reduceMotion) return;

    prepareReveals();
    animateHeadings();
    animateEyebrows();
    animateStats();
    setupRipples();
    setupProjectFlip();

    if (finePointer) {
      setupTilt();
      setupMagnetic();
      setupCursor();
    }
  }

  window.SiteEffects = {
    parseStat: parseStat,
    formatStat: formatStat,
    scrambleFrame: scrambleFrame,
    splitWords: splitWords,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
