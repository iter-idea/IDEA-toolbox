'use strict';

// Test suite for `mdToHtml`, in src/utils.ts.
// Plain CommonJS so it is neither linted (eslint targets *.ts) nor compiled by tsc.
// Run it with `npm test`, which compiles to dist/ first, then runs `node --test`.

const test = require('node:test');
const assert = require('node:assert/strict');

const { mdToHtml } = require('../dist/index.js');

test('mdToHtml: an empty markdown is an empty string', () => {
  assert.equal(mdToHtml(''), '');
  assert.equal(mdToHtml(undefined), '');
  assert.equal(mdToHtml('', { escapeHtml: true }), '');
});

test('mdToHtml: without options, the HTML of the markdown stays markup, as before', () => {
  assert.match(mdToHtml('a <b>bold</b> word'), /<b>bold<\/b>/);
  assert.match(mdToHtml('<div class="x">block</div>'), /<div class="x">block<\/div>/);
});

test('mdToHtml: with escapeHtml, the HTML of the markdown comes out as text', () => {
  const cases = [
    ['<div class="x">block</div>', '&lt;div class=&quot;x&quot;&gt;block&lt;/div&gt;'],
    [
      'a <a href="https://evil.example">link</a> in a line',
      '&lt;a href=&quot;https://evil.example&quot;&gt;link&lt;/a&gt;'
    ],
    ['<img src=x onerror=alert(1)>', '&lt;img src=x onerror=alert(1)&gt;'],
    ['<script>alert(1)</script>', '&lt;script&gt;alert(1)&lt;/script&gt;'],
    ["a <span title='x'>quote</span>", '&lt;span title=&#39;x&#39;&gt;'],
    ['a <code> <img src=x onerror=alert(1) b', '&lt;code&gt; &lt;img src=x onerror=alert(1) b'],
    ['a <kbd> <!-- hidden', '&lt;kbd&gt; &lt;!-- hidden']
  ];
  for (const [input, expected] of cases) {
    const html = mdToHtml(input, { escapeHtml: true });
    assert.ok(html.includes(expected), `${JSON.stringify(input)} gave ${html}`);
    assert.doesNotMatch(
      html,
      /<(a|img|script|div|span|code|kbd)[\s>]|<!--/,
      `${JSON.stringify(input)} kept a tag: ${html}`
    );
  }
});

test('mdToHtml: with escapeHtml, the alt of an image is text', () => {
  assert.match(
    mdToHtml('![x" onerror="alert(1)](x)', { escapeHtml: true }),
    /<img src="x" alt="x&quot; onerror=&quot;alert\(1\)">/
  );
  assert.match(
    mdToHtml('![a **bold** logo](https://example.com/logo.png "the logo")', { escapeHtml: true }),
    /<img src="https:\/\/example\.com\/logo\.png" alt="a bold logo" title="the logo">/
  );
});

test('mdToHtml: with escapeHtml, the markdown itself is converted as usual', () => {
  const html = mdToHtml('**bold** and _italic_\nnext line\n\n[a link](https://example.com) and www.example.com', {
    escapeHtml: true
  });
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<br>/);
  assert.match(html, /<a href="https:\/\/example\.com">a link<\/a>/);
  assert.match(html, /<a href="http:\/\/www\.example\.com">www\.example\.com<\/a>/);
  assert.match(
    mdToHtml('- [x] done', { escapeHtml: true }),
    /<li><input checked="" disabled="" type="checkbox"> done<\/li>/
  );
});

test('mdToHtml: escapeHtml leaves the shared converter alone', () => {
  mdToHtml('<b>x</b>', { escapeHtml: true });
  assert.match(mdToHtml('<b>x</b>'), /<b>x<\/b>/);
});
