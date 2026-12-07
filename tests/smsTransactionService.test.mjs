import test from 'node:test';
import assert from 'node:assert/strict';
import { isSmsDuplicate, parseSmsMessages } from '../src/services/smsTransactionService.js';

const categories = [
  { id: 'cat-other-expense', name: 'Others', type: 'expense' },
  { id: 'cat-daily', name: 'Daily', type: 'expense' },
  { id: 'cat-other-income', name: 'Other income', type: 'income' },
];

test('parses debit and credit SMS details and suggests a category', () => {
  const [debit, credit] = parseSmsMessages(
    'HDFC Bank A/c XX1234 is debited by INR 450.00 at Cafe Coffee Day on 07-12-2026 at 10:35 AM. UPI Ref No 123456789012.\n\nYour account credited with Rs. 2,000 on 2026-12-06.',
    categories,
  );
  assert.deepEqual(
    [debit.type, debit.amount, debit.date, debit.time, debit.referenceId, debit.description, debit.categoryId],
    ['expense', 450, '2026-12-07', '10:35 AM', '123456789012', 'Cafe Coffee Day', 'cat-daily'],
  );
  assert.ok(debit.accountName.includes('HDFC Bank'));
  assert.ok(debit.accountName.endsWith('1234'));
  assert.equal(debit.dateEstimated, false);
  assert.deepEqual([credit.type, credit.amount, credit.date, credit.categoryId], ['income', 2000, '2026-12-06', 'cat-other-income']);
});

test('flags unrecognized SMS and estimates missing or invalid dates', () => {
  assert.match(parseSmsMessages('Your account balance is INR 400.', categories)[0].error, /activity/);
  assert.equal(parseSmsMessages('Debited Rs. 200', categories)[0].dateEstimated, true);
  assert.equal(parseSmsMessages('Debited Rs. 200 on 31-02-2026', categories)[0].dateEstimated, true);
});

test('detects duplicates by reference ID or matching type, amount and date', () => {
  const sms = { type: 'expense', amount: 25.5, date: '2026-12-07', referenceId: 'ABC12345' };
  assert.ok(isSmsDuplicate(sms, [{ ...sms, referenceId: 'abc12345' }]));
  assert.ok(isSmsDuplicate(sms, [{ ...sms, type: 'income', referenceId: 'abc12345' }]));
  assert.ok(isSmsDuplicate(sms, [{ type: 'expense', amount: 25.5, date: '2026-12-07' }]));
  assert.ok(!isSmsDuplicate(sms, [{ type: 'income', amount: 25.5, date: '2026-12-07' }]));
  assert.ok(!isSmsDuplicate(sms, []));
});
