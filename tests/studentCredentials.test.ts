import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateTemporaryStudentPassword } from '../server/services/studentCredentials.ts';

test('temporary student passwords meet length and character requirements', () => {
  for (let i = 0; i < 50; i++) {
    const password = generateTemporaryStudentPassword();

    assert.equal(password.length, 24);
    assert.match(password, /^[A-HJ-NP-Za-km-z2-9!#$%&*?]+$/);
    assert.match(password, /[A-HJ-NP-Z]/);
    assert.match(password, /[a-km-z]/);
    assert.match(password, /[2-9]/);
    assert.match(password, /[!#$%&*?]/);
  }
});
