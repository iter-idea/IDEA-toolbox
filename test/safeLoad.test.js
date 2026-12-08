'use strict';

// Test suite for the `safeLoad` of `Calendar` and `Appointment` — see src/calendar.model.ts, src/appointment.model.ts.
// Plain CommonJS so it is neither linted (eslint targets *.ts) nor compiled by tsc.
// Run with: npm test  (compiles to dist/ first, then `node --test`).

const test = require('node:test');
const assert = require('node:assert/strict');

const { Calendar, Appointment } = require('../dist/index.js');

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
