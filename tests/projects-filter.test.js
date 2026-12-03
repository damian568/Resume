'use strict';
const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadPage, runScript, fireDOMContentLoaded } = require('./helpers/dom');

let window;
let document;

function clickTab(filter) {
  document.querySelector(`.filter-tab[data-filter="${filter}"]`).click();
}

function visibleProjects() {
  return [...document.querySelectorAll('.project-card')]
    .filter((card) => card.style.display !== 'none')
    .map((card) => card.querySelector('h3').textContent.trim());
}

beforeEach(() => {
  window = loadPage();
  document = window.document;
  runScript(window, 'JS/projects-filter.js');
  fireDOMContentLoaded(window);
});

describe('project filter tabs', () => {
  test('shows every project by default', () => {
    const total = document.querySelectorAll('.project-card').length;
    assert.ok(total > 0);
    assert.equal(visibleProjects().length, total);
  });

  test('each tab shows exactly the cards tagged with its category', () => {
    const cards = [...document.querySelectorAll('.project-card')];
    const filters = [...document.querySelectorAll('.filter-tab')]
      .map((tab) => tab.dataset.filter)
      .filter((f) => f !== 'all');

    for (const filter of filters) {
      clickTab(filter);
      const expected = cards
        .filter((card) => card.dataset.category.split(' ').includes(filter))
        .map((card) => card.querySelector('h3').textContent.trim());
      assert.deepEqual(visibleProjects(), expected, `filter "${filter}"`);
      assert.ok(expected.length > 0, `filter "${filter}" has no projects`);
    }
  });

  test('the Web tab shows the web projects', () => {
    clickTab('web');
    const visible = visibleProjects();
    assert.ok(visible.includes('Park Hotel Panorama'));
    assert.ok(visible.includes('Task Tracker'));
    assert.ok(!visible.includes('Snowboard'));
  });

  test('a card with several categories appears under each of them', () => {
    clickTab('android');
    assert.ok(visibleProjects().includes('Encrypt'));
    clickTab('utilities');
    assert.ok(visibleProjects().includes('Encrypt'));
  });

  test('only the clicked tab is marked active', () => {
    clickTab('kotlin');
    const active = [...document.querySelectorAll('.filter-tab.active')].map((t) => t.dataset.filter);
    assert.deepEqual(active, ['kotlin']);
  });

  test('clicking "All Projects" restores every card', () => {
    clickTab('other');
    clickTab('all');
    assert.equal(visibleProjects().length, document.querySelectorAll('.project-card').length);
  });
});
