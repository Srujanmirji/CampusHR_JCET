import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCsv } from '../src/lib/csv.ts';

test('CSV cells may hold commas, quotes and line breaks', () => {
  assert.deepEqual(
    parseCsv(
      'employeeCode,address,vtuId\r\nJCET-1,"12, College Road\r\n""Asha"" House",\r\n JCET-2 , 5" pipe lane ,V2',
    ),
    [
      {
        employeeCode: 'JCET-1',
        address: '12, College Road\n"Asha" House',
        vtuId: '',
      },
      { employeeCode: 'JCET-2', address: '5" pipe lane', vtuId: 'V2' },
    ],
  );
});

test('CSV files from Excel: byte order mark, old line ends and empty lines', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r1,2\r\r,\r3\r'), [
    { a: '1', b: '2' },
    { a: '3', b: '' },
  ]);
  assert.deepEqual(parseCsv(''), []);
  assert.deepEqual(parseCsv('a,b\n'), []);
  // Unused columns at the end of a sheet.
  assert.deepEqual(parseCsv('a,,\n1,,\n'), [{ a: '1' }]);
});

test('CSV values that would land in the wrong column are refused', () => {
  assert.throws(() => parseCsv('a,b\n1,2\n1,12, College Road'), /Row 3/);
  assert.throws(() => parseCsv('a,,b\n1,x,2'), /Row 2/);
  assert.throws(() => parseCsv('a,a\n1,2'), /more than once/);
  assert.throws(() => parseCsv('a,b\n1,"open'), /quotation mark/);
});
