'use strict';

// Test suite for the `safeLoad` of `Calendar`, `Appointment`, `Membership` and `CustomFieldMeta` (see src/).
// Plain CommonJS so it is neither linted (eslint targets *.ts) nor compiled by tsc.
// Run with: npm test  (compiles to dist/ first, then `node --test`).

const test = require('node:test');
const assert = require('node:assert/strict');

const { Calendar, Appointment, Membership, CustomFieldMeta, Languages } = require('../dist/index.js');

const load = (Model, body, stored) => {
  const resource = new Model();
  resource.safeLoad(body, new Model(stored));
  return resource;
};

test('Calendar.safeLoad — a shared calendar stays shared, and its creator its own', () => {
  const stored = { calendarId: 'c1', teamId: 't1', createdByUserId: 'u1', name: 'Team' };
  const c = load(
    Calendar,
    { calendarId: 'other', userId: 'intruder', createdByUserId: 'intruder', name: 'New' },
    stored
  );
  assert.equal(c.calendarId, 'c1');
  assert.equal(c.teamId, 't1');
  assert.equal(c.userId, undefined, "a userId from the new data would put it among that user's private calendars");
  assert.equal(c.createdByUserId, 'u1');
  assert.equal(c.name, 'New', 'what the new data may change, it changes');
});

test('Calendar.safeLoad — a private calendar stays private', () => {
  const stored = { calendarId: 'c2', userId: 'u2', name: 'Mine' };
  const c = load(Calendar, { teamId: 'otherTeam', createdByUserId: 'intruder', name: 'Mine' }, stored);
  assert.equal(c.userId, 'u2');
  assert.equal(c.teamId, undefined, 'a teamId from the new data would show it to that team');
  assert.equal(c.createdByUserId, undefined);
});

test('Calendar.safeLoad — an internal calendar stays internal', () => {
  const stored = { calendarId: 'c3', userId: 'u3', name: 'Internal' };
  const c = load(Calendar, { name: 'Internal', external: { service: 'GOOGLE', calendarId: 'x' } }, stored);
  assert.equal(c.external, undefined);
});

test('Calendar.safeLoad — a shared calendar without a creator gets none from the new data', () => {
  const stored = { calendarId: 'c4', teamId: 't4', name: 'Old' };
  const c = load(Calendar, { teamId: 't4', createdByUserId: 'intruder', name: 'Old' }, stored);
  assert.equal(c.createdByUserId, undefined);
});

test('Appointment.safeLoad — the links stay as stored', () => {
  const now = Date.now();
  const stored = { appointmentId: 'a1', calendarId: 'c1', title: 'Meeting', startTime: now, endTime: now + 3600000 };
  const a = load(
    Appointment,
    { ...stored, appointmentId: 'other', masterAppointmentId: 'm', linkedTo: [{ type: 1, id: 'x' }] },
    stored
  );
  assert.equal(a.appointmentId, 'a1');
  assert.equal(a.masterAppointmentId, undefined);
  assert.equal(a.linkedTo, undefined);
});

test('Membership.safeLoad — the invitation stays as stored', () => {
  const stored = { teamId: 't', userId: 'u', name: 'A' };
  const accepted = load(Membership, { teamId: 'x', userId: 'y', name: 'Ann', pendingInvitation: true }, stored);
  assert.equal(accepted.teamId, 't');
  assert.equal(accepted.userId, 'u');
  assert.equal(accepted.pendingInvitation, undefined, "a member can't be put back to pending by an update");
  const pending = load(Membership, { name: 'Ann' }, { ...stored, pendingInvitation: true });
  assert.equal(pending.pendingInvitation, true, 'nor an invitation accepted by an update');
});

test('CustomFieldMeta.safeLoad — the keys stay as stored', () => {
  const languages = new Languages({ default: 'en', available: ['en'] });
  const body = { teamId: 'otherTeam', fieldId: 'otherField', name: { en: 'Size' }, type: 'STRING' };
  const withoutKeys = new CustomFieldMeta(null, languages);
  withoutKeys.safeLoad(body, new CustomFieldMeta({ name: { en: 'Size' }, type: 'STRING' }, languages), languages);
  assert.equal(withoutKeys.teamId, undefined, 'the new data sets no key the stored item lacks');
  assert.equal(withoutKeys.fieldId, undefined);
  const withKeys = new CustomFieldMeta(null, languages);
  const stored = new CustomFieldMeta({ teamId: 't', fieldId: 'f', name: { en: 'Size' }, type: 'STRING' }, languages);
  withKeys.safeLoad(body, stored, languages);
  assert.equal(withKeys.teamId, 't');
  assert.equal(withKeys.fieldId, 'f');
});
