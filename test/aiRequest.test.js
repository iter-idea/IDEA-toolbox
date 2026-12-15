'use strict';

// Test suite for `AIRequest` and `AIRequestDocument` — see src/aiRequest.model.ts.
// Plain CommonJS so it is neither linted (eslint targets *.ts) nor compiled by tsc.
// Run with: npm test  (compiles to dist/ first, then `node --test`).

const test = require('node:test');
const assert = require('node:assert/strict');

const { AIRequest, AIRequestStatus, AISkipReason } = require('../dist/index.js');

test('AIRequest — a new request is pending, with no documents nor context', () => {
  const request = new AIRequest({ feature: 'aiCoverReader', key: 'abc' });
  assert.equal(request.status, AIRequestStatus.PENDING);
  assert.equal(request.isPending(), true);
  assert.deepEqual(request.documents, []);
  assert.deepEqual(request.context, {});
  assert.deepEqual(request.validate(), []);
});

test('AIRequest — a request made while the function is off is skipped, with the reason', () => {
  const request = new AIRequest({
    feature: 'aiCoverReader',
    key: 'abc',
    status: AIRequestStatus.SKIPPED,
    skipReason: AISkipReason.DISABLED
  });
  assert.equal(request.isSettled(), true);
  assert.equal(request.isDone(), false);
  assert.equal(request.skipReason, 'DISABLED');
});

test('AIRequest — the documents by reference, never more', () => {
  const request = new AIRequest({
    feature: 'aiCoverReader',
    key: 'abc',
    status: AIRequestStatus.DONE,
    output: { title: 'T' },
    documents: [{ name: 'cover', folder: 'images', key: 'abc.png', bytes: 'never kept' }]
  });
  assert.equal(request.isDone(), true);
  assert.deepEqual(request.output, { title: 'T' });
  assert.deepEqual({ ...request.documents[0] }, { name: 'cover', folder: 'images', key: 'abc.png' });
  assert.deepEqual(request.documents[0].validate(), []);
});

test('AIRequest — the trace stays in the back-end', () => {
  const request = new AIRequest({ feature: 'f', key: 'k', trace: { system: 'S', prompt: 'P', documents: [] } });
  assert.ok(request.trace);
  assert.equal(request.hideTrace().trace, undefined);
});

test("AIRequest — unavailable: the function couldn't do it, not the content", () => {
  const of = fields =>
    new AIRequest({ feature: 'aiReader', key: 'k', attempts: 1, createdAt: new Date().toISOString(), ...fields });
  for (const skipReason of [AISkipReason.DISABLED, AISkipReason.BUDGET, AISkipReason.UNAVAILABLE])
    assert.equal(of({ status: AIRequestStatus.SKIPPED, skipReason }).isUnavailable(), true, skipReason);
  for (const skipReason of [AISkipReason.NOT_FOUND, AISkipReason.TOO_LARGE, AISkipReason.FORMAT, 'TOO_LONG'])
    assert.equal(of({ status: AIRequestStatus.SKIPPED, skipReason }).isUnavailable(), false, skipReason);
  for (const error of ['MODEL', 'CONFIG', 'ThrottlingException', 'Error'])
    assert.equal(of({ status: AIRequestStatus.FAILED, error }).isUnavailable(), true, error);
  for (const error of ['DOCUMENT', 'SCHEMA', 'VALIDATION', 'REFUSED', 'TIMEOUT'])
    assert.equal(of({ status: AIRequestStatus.FAILED, error }).isUnavailable(), false, error);
  assert.equal(of({ status: AIRequestStatus.PENDING }).isUnavailable(), false);
  assert.equal(of({ status: AIRequestStatus.DONE, output: { a: 1 } }).isUnavailable(), false);
});
