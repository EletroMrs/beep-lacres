import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseBRDate,formatDate,formatDateTime,addCalendarMonths,hygieneState,todayISO} from '../../src/lib/dates.ts';
test('Brazilian date input rejects invalid calendar dates',()=>{assert.equal(parseBRDate('31/01/2026'),'2026-01-31');assert.equal(parseBRDate('31/02/2026'),null);assert.equal(parseBRDate('29/02/2024'),'2024-02-29');assert.equal(parseBRDate('2026-01-31'),null);});
test('three calendar months clamp to the last day of the target month',()=>{assert.equal(addCalendarMonths('2026-01-31'),'2026-04-30');assert.equal(addCalendarMonths('2025-11-30'),'2026-02-28');assert.equal(addCalendarMonths('2023-11-30'),'2024-02-29');assert.equal(addCalendarMonths('2026-08-31'),'2026-11-30');});
test('certificate expires on the day it completes three months',()=>{assert.equal(hygieneState('2026-07-30','2026-10-29'),'valid');assert.equal(hygieneState('2026-07-30','2026-10-30'),'expired');assert.equal(hygieneState('2026-10-31','2026-10-30'),'future');});
test('date-only values do not shift one day and timestamps use São Paulo',()=>{assert.equal(formatDate('2026-10-30'),'30/10/2026');assert.equal(todayISO(new Date('2026-10-31T01:00:00Z')),'2026-10-30');assert.equal(formatDateTime('2026-10-31T01:00:00Z'),'30/10/2026, 22:00:00');assert.equal(formatDateTime('2026-10-31 01:00:00.123456+00'),'30/10/2026, 22:00:00');});
