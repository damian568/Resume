'use strict';
// Checks on the built page itself: broken local links, the downloadable
// CV, duplicate ids and safe external links.
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { ROOT } = require('./helpers/dom');

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const { document } = new JSDOM(html).window;

const isLocal = (url) => url && !/^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(url);

describe('index.html', () => {
  test('every local file it links to exists', () => {
    const refs = [
      ...[...document.querySelectorAll('[href]')].map((el) => el.getAttribute('href')),
      ...[...document.querySelectorAll('[src]')].map((el) => el.getAttribute('src')),
    ].filter(isLocal);

    assert.ok(refs.length > 0);
    const missing = refs.filter((ref) => {
      const file = decodeURIComponent(ref.split(/[?#]/)[0]);
      return !fs.existsSync(path.join(ROOT, file));
    });
    assert.deepEqual(missing, [], `missing files: ${missing.join(', ')}`);
  });

  test('the Download CV link points at a real PDF', () => {
    const link = [...document.querySelectorAll('a')].find((a) => /download cv/i.test(a.textContent));
    assert.ok(link, 'no "Download CV" link found');

    const file = path.join(ROOT, decodeURIComponent(link.getAttribute('href')));
    const header = fs.readFileSync(file).subarray(0, 5).toString('latin1');
    assert.equal(header, '%PDF-');
  });

  test('has no duplicate ids', () => {
    const seen = new Set();
    const duplicates = new Set();
    for (const el of document.querySelectorAll('[id]')) {
      if (seen.has(el.id)) duplicates.add(el.id);
      seen.add(el.id);
    }
    assert.deepEqual([...duplicates], []);
  });

  test('links that open a new tab use rel="noopener"', () => {
    const unsafe = [...document.querySelectorAll('a[target="_blank"]')]
      .filter((a) => !/\bnoopener\b/.test(a.getAttribute('rel') || ''))
      .map((a) => a.getAttribute('href'));
    assert.deepEqual(unsafe, []);
  });

  test('every project card has a title, description and known category', () => {
    const filters = new Set([...document.querySelectorAll('.filter-tab')].map((t) => t.dataset.filter));
    const cards = document.querySelectorAll('.project-card');
    assert.ok(cards.length > 0);

    for (const card of cards) {
      const title = card.querySelector('h3')?.textContent.trim();
      assert.ok(title, 'project card without a title');
      assert.ok(card.querySelector('.project-desc')?.textContent.trim(), `${title}: missing description`);

      const categories = (card.dataset.category || '').split(' ').filter(Boolean);
      assert.ok(categories.length > 0, `${title}: missing data-category`);
      for (const category of categories) {
        assert.ok(filters.has(category), `${title}: no filter tab for category "${category}"`);
      }
    }
  });

  test('has a page title and meta description', () => {
    assert.ok(document.title.trim());
    assert.ok(document.querySelector('meta[name="description"]')?.getAttribute('content'));
  });
});
