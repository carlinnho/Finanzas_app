import assert from 'node:assert/strict';
import test from 'node:test';

import { amountToInput, formatCents, parseAmountToCents } from '../src/utils/money.ts';
import {
  buildMonthGrid,
  daysInMonth,
  firstWeekdayMonday,
  formatDateISO,
  formatDisplayDate,
  isValidDate,
  isValidPeriod,
  nextPeriod,
  parseDateParts,
  previousPeriod,
} from '../src/utils/dates.ts';

test('money conversion uses exact cents', () => {
  assert.equal(parseAmountToCents('1100.00'), 110000);
  assert.equal(parseAmountToCents('2.50'), 250);
  assert.equal(parseAmountToCents('0,01'), 1);
  assert.equal(amountToInput(250), '2.50');
  assert.equal(formatCents(110000, 'PEN'), 'S/ 1,100.00');
  assert.equal(formatCents(250, 'USD'), '$ 2.50');
});

test('invalid money is rejected before persistence', () => {
  for (const value of ['0', '-1', '2.501', '1e3', 'abc', '', '9007199254740992']) {
    assert.throws(() => parseAmountToCents(value), value);
  }
});

test('civil dates and periods validate leap years and boundaries', () => {
  assert.equal(isValidDate('2024-02-29'), true);
  assert.equal(isValidDate('2026-02-29'), false);
  assert.equal(isValidDate('2026-13-01'), false);
  assert.equal(isValidPeriod('2026-12'), true);
  assert.equal(isValidPeriod('2026-13'), false);
  assert.equal(nextPeriod('2026-12'), '2027-01');
  assert.equal(previousPeriod('2027-01'), '2026-12');
});

test('calendar helpers compute grids and display strings deterministically', () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(firstWeekdayMonday(2026, 12), 1); // 2026-12-01 is Tuesday (Mon=0, Tue=1)
  const dec2026 = buildMonthGrid(2026, 12);
  assert.equal(dec2026.length, 35);
  assert.equal(dec2026[0], null);
  assert.equal(dec2026[1], 1);
  assert.equal(dec2026[31], 31);
  assert.equal(dec2026[34], null);
  assert.deepEqual(parseDateParts('2026-12-05'), { year: 2026, month: 12, day: 5 });
  assert.equal(parseDateParts('2026-02-30'), null);
  assert.equal(formatDateISO(2026, 1, 9), '2026-01-09');
  assert.equal(formatDisplayDate('2026-12-05'), '5 dic 2026');
});
