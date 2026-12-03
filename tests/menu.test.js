'use strict';
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, runScript } = require('./helpers/dom');

let window;
let document;

beforeEach(() => {
  window = loadPage();
  document = window.document;
  runScript(window, 'JS/menu.js');
});

describe('navigation menu', () => {
  test('the toggle opens and closes the mobile menu', () => {
    const toggle = document.getElementById('nav-toggle');
    const menu = document.getElementById('nav-menu');

    toggle.click();
    assert.ok(menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');

    toggle.click();
    assert.ok(!menu.classList.contains('open'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  });

  test('scrollToSection scrolls to the section and closes the menu', () => {
    document.getElementById('nav-toggle').click();
    window.scrollToSection('projects');

    assert.equal(window.__scrolledTo, 'projects');
    assert.ok(!document.getElementById('nav-menu').classList.contains('open'));
  });

  test('scrollToSection ignores unknown sections', () => {
    assert.doesNotThrow(() => window.scrollToSection('does-not-exist'));
    assert.equal(window.__scrolledTo, undefined);
  });

  test('every nav link points at a section that exists', () => {
    for (const link of document.querySelectorAll('.nav-link')) {
      const id = link.dataset.section;
      assert.ok(document.getElementById(id), `no section with id "${id}"`);
    }
  });

  test('fills in the current year in the footer', () => {
    assert.equal(document.getElementById('year').textContent, String(new Date().getFullYear()));
  });
});
