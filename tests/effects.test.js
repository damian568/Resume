'use strict';
// JS/effects.js: helpers, heading split, entrance animations and the
// project-filter flip, run against the real page in jsdom.
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, runScript, fireDOMContentLoaded } = require('./helpers/dom');

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function setup({ reducedMotion = false, intersectionObserver = true } = {}) {
  const window = loadPage();
  window.matchMedia = (query) => ({
    matches: reducedMotion && query.includes('prefers-reduced-motion'),
    addEventListener() {},
  });
  // Each animation frame jumps far ahead, so animations finish in a few ticks.
  let now = 0;
  window.requestAnimationFrame = (cb) => setTimeout(() => cb((now += 5000)), 0);
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  if (!intersectionObserver) delete window.IntersectionObserver;

  runScript(window, 'JS/projects-filter.js');
  fireDOMContentLoaded(window);
  runScript(window, 'JS/effects.js');
  return window;
}

function finishLoading(window) {
  window.document.body.classList.remove('loading');
  window.document.dispatchEvent(new window.Event('site:loaded'));
}

describe('effects helpers', () => {
  let fx;
  beforeEach(() => { fx = setup().SiteEffects; });

  test('parseStat splits a stat into prefix, number and suffix', () => {
    assert.deepEqual({ ...fx.parseStat('5+') }, { prefix: '', value: 5, suffix: '+', decimals: 0 });
    assert.deepEqual({ ...fx.parseStat('100%') }, { prefix: '', value: 100, suffix: '%', decimals: 0 });
    assert.deepEqual({ ...fx.parseStat('~2.5k') }, { prefix: '~', value: 2.5, suffix: 'k', decimals: 1 });
    assert.equal(fx.parseStat('none'), null);
  });

  test('formatStat rebuilds the text for any value', () => {
    const stat = fx.parseStat('5+');
    assert.equal(fx.formatStat(stat, 0), '0+');
    assert.equal(fx.formatStat(stat, 5), '5+');
    assert.equal(fx.formatStat(stat, 3.7), '4+');
  });

  test('scrambleFrame keeps length, spaces and the revealed part', () => {
    const text = '02 · Skills';
    const frame = fx.scrambleFrame(text, 0.5, () => 0);
    assert.equal(frame.length, text.length);
    assert.equal(frame.slice(0, 5), '02 · ');
    assert.equal(fx.scrambleFrame(text, 1), text);
    assert.equal(fx.scrambleFrame(text, 0, () => 0)[2], ' ');
  });
});

describe('effects on the page', () => {
  test('headings are split into words without changing their text', () => {
    const window = setup();
    const heading = window.document.querySelector('.split-heading');
    assert.ok(heading.classList.contains('split-words'));
    assert.match(heading.textContent, /Work\s+Experience/);

    const words = [...heading.querySelectorAll('.w')];
    assert.ok(words.length >= 2);
    assert.ok(words.some((w) => w.classList.contains('gradient-text')), 'gradient word kept as one unit');
    words.forEach((w, i) => assert.equal(w.style.getPropertyValue('--wi'), String(i)));
  });

  test('splitWords keeps <br> elements and is idempotent', () => {
    const window = setup();
    const heading = window.document.querySelector('.projects-heading');
    const before = heading.innerHTML;
    window.SiteEffects.splitWords(heading);
    assert.equal(heading.innerHTML, before);
    assert.ok(heading.querySelector('br'));
  });

  test('the hero heading flips in once the loading screen is gone', async () => {
    const window = setup();
    const hero = window.document.querySelector('.hero-heading');
    await tick(200);
    assert.ok(!hero.classList.contains('words-in'), 'should wait for the loader');

    finishLoading(window);
    await tick(200);
    assert.ok(hero.classList.contains('words-in'));
  });

  test('stats count up and end on their original text', async () => {
    const window = setup({ intersectionObserver: false });
    const values = [...window.document.querySelectorAll('.stat-value')];
    const originals = values.map((el) => el.textContent);

    finishLoading(window);
    await tick(20);
    assert.deepEqual(values.map((el) => el.textContent), originals);
  });

  test('eyebrow labels decode back to their original text', async () => {
    const window = setup({ intersectionObserver: false });
    const eyebrow = window.document.querySelector('#skills .eyebrow');
    const original = eyebrow.textContent;

    finishLoading(window);
    await tick(20);
    assert.equal(eyebrow.textContent, original);
  });

  test('filtering projects flips the shown cards in, in order', () => {
    const window = setup();
    const { document } = window;
    document.querySelector('.filter-tab[data-filter="web"]').click();

    const cards = [...document.querySelectorAll('.project-card')];
    const flipped = cards.filter((c) => c.classList.contains('flip-in'));
    const shown = cards.filter((c) => c.style.display !== 'none');
    assert.deepEqual(flipped, shown);
    flipped.forEach((card, i) => assert.equal(card.style.getPropertyValue('--fi'), String(i)));
  });

  test('small items get stagger indexes per group', () => {
    const window = setup();
    const tags = window.document.querySelectorAll('.skill-card .skill-chips')[0].querySelectorAll('.tag');
    [...tags].forEach((tag, i) => assert.equal(tag.style.getPropertyValue('--i'), String(i)));
  });

  test('adds the scroll progress bar', () => {
    const window = setup();
    assert.ok(window.document.getElementById('scroll-progress'));
  });

  test('reduced motion leaves headings and text untouched', () => {
    const window = setup({ reducedMotion: true });
    assert.equal(window.document.querySelectorAll('.split-words').length, 0);
    assert.equal(window.document.getElementById('cursor-ring'), null);
  });
});
