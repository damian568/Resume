'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { assemble, render, build } = require('../build');

const ROOT = path.join(__dirname, '..');

function makeTempSite(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-build-'));
  for (const [name, content] of Object.entries(files)) {
    const filePath = path.join(dir, name);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content);
  }
  return dir;
}

describe('build.js', () => {
  test('replaces include markers with partial contents', () => {
    const dir = makeTempSite({ 'partials/greeting.html': '<p>Hello</p>\n' });
    const html = assemble('<main><!--#include greeting--></main>', path.join(dir, 'partials'));
    assert.equal(html, '<main><p>Hello</p></main>');
  });

  test('accepts whitespace inside the include marker', () => {
    const dir = makeTempSite({ 'partials/nav-bar.html': '<nav></nav>' });
    const html = assemble('<!--#include   nav-bar   -->', path.join(dir, 'partials'));
    assert.equal(html, '<nav></nav>');
  });

  test('handles several includes and leaves other comments alone', () => {
    const dir = makeTempSite({
      'partials/a.html': 'A\n',
      'partials/b.html': 'B\n',
    });
    const html = assemble('<!--#include a-->|<!-- normal -->|<!--#include b-->', path.join(dir, 'partials'));
    assert.equal(html, 'A|<!-- normal -->|B');
  });

  test('throws a clear error when a partial is missing', () => {
    const dir = makeTempSite({});
    assert.throws(
      () => assemble('<!--#include nope-->', path.join(dir, 'partials')),
      /Missing partial: .*nope\.html/,
    );
  });

  test('build() writes index.html from the template', () => {
    const dir = makeTempSite({
      'index.template.html': '<body><!--#include hero--></body>',
      'partials/hero.html': '<h1>Hi</h1>\n',
    });
    build(dir);
    assert.equal(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), '<body><h1>Hi</h1></body>');
  });

  test('output uses LF line endings even when the sources use CRLF', () => {
    const dir = makeTempSite({
      'index.template.html': '<body>\r\n<!--#include hero-->\r\n</body>\r\n',
      'partials/hero.html': '<h1>Hi</h1>\r\n<p>Text</p>\r\n',
    });
    assert.equal(render(dir), '<body>\n<h1>Hi</h1>\n<p>Text</p>\n</body>\n');
  });

  test('every include in the real template has a partial', () => {
    assert.doesNotThrow(() => render(ROOT));
  });

  test('committed index.html is up to date with the partials (run `npm run build`)', () => {
    // On Windows Git may check index.html out with CRLF; compare content, not line endings.
    const committed = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(committed === render(ROOT), 'index.html is stale: run `npm run build` and commit the result');
  });
});
