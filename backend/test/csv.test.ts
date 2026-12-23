import assert from 'node:assert/strict';
import test from 'node:test';
import { escapeCsvCell } from '../src/common/csv.js';

test('CSV cells are quoted, and text is never read as a formula', () => {
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell(0), '0');
  assert.equal(escapeCsvCell('Asha Patil'), 'Asha Patil');
  assert.equal(escapeCsvCell('Patil, "Asha"\n'), '"Patil, ""Asha""\n"');
  for (const start of ['=', '+', '-', '@', '\t', ' =']) {
    assert.equal(escapeCsvCell(`${start}1`), `'${start}1`);
  }
  assert.equal(escapeCsvCell('=A1,B1'), `"'=A1,B1"`);
});
