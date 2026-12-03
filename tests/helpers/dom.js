'use strict';
// Loads the built index.html into jsdom and runs the site's own scripts
// against it, so the browser-side tests exercise the real markup.
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', '..');
const INDEX_HTML = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function loadPage() {
  const dom = new JSDOM(INDEX_HTML, {
    runScripts: 'outside-only',
    url: 'https://example.test/',
  });
  const { window } = dom;

  // APIs jsdom doesn't implement but the site's scripts call.
  window.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      this.observed = [];
    }
    observe(el) { this.observed.push(el); }
    unobserve() {}
    disconnect() {}
  };
  window.Element.prototype.scrollIntoView = function scrollIntoView() {
    window.__scrolledTo = this.id;
  };
  window.scrollTo = () => {};

  return window;
}

function runScript(window, relativePath) {
  const source = fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
  window.eval(source);
}

function fireDOMContentLoaded(window) {
  window.document.dispatchEvent(new window.Event('DOMContentLoaded'));
}

module.exports = { ROOT, loadPage, runScript, fireDOMContentLoaded };
