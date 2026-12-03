#!/usr/bin/env node
// Assembles index.html from index.template.html + partials/*.html.
// Run `node build.js` after editing any partial, then commit the
// regenerated index.html — Vercel serves it as a plain static file,
// no server-side include mechanism needed.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const INCLUDE_PATTERN = /<!--#include\s+([\w-]+)\s*-->/g;

// Line endings are normalised to LF so the output is byte-identical on
// Windows (CRLF checkouts) and Linux (CI, Vercel).
const toLF = (text) => text.replace(/\r\n/g, '\n');
const readText = (file) => toLF(fs.readFileSync(file, 'utf8'));

// Replaces every `<!--#include name -->` in `template` with the contents of
// partials/name.html (trailing newline trimmed). Throws if a partial is missing.
function assemble(template, partialsDir = path.join(ROOT, 'partials')) {
  return toLF(template).replace(INCLUDE_PATTERN, (match, name) => {
    const partialPath = path.join(partialsDir, `${name}.html`);
    if (!fs.existsSync(partialPath)) {
      throw new Error(`Missing partial: ${partialPath}`);
    }
    return readText(partialPath).replace(/\n$/, '');
  });
}

// Builds the page from the template on disk and returns the HTML.
function render(root = ROOT) {
  const template = readText(path.join(root, 'index.template.html'));
  return assemble(template, path.join(root, 'partials'));
}

function build(root = ROOT) {
  fs.writeFileSync(path.join(root, 'index.html'), render(root));
}

module.exports = { assemble, render, build };

if (require.main === module) {
  build();
  console.log('Built index.html');
}
