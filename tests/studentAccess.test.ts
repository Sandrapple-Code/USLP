import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type AuthenticatedUser,
} from '../server/middleware/auth.ts';
import {
  resolvePersonalDocumentSearchScope,
  resolveSearchableDocumentTypes,
} from '../server/services/semanticSearchService.ts';

function makeUser(overrides: Partial<AuthenticatedUser> = {}): AuthenticatedUser {
  return {
    id: 'user-id',
    email: 'student@example.com',
    fullName: 'Test Student',
    role: 'student',
    isActive: true,
    assignedSubjectIds: [],
    enrolledSubjectIds: [],
    ...overrides,
  };
}

test('student search is limited to private study uploads', () => {
  const user = makeUser();

  assert.deepEqual(resolveSearchableDocumentTypes(user), ['student_upload']);
  assert.deepEqual(resolveSearchableDocumentTypes(user, ['academic_document']), []);
  assert.deepEqual(resolveSearchableDocumentTypes(user, ['student_upload', 'pyq_paper']), [
    'student_upload',
  ]);
});

test('student personal search scope always uses the authenticated owner id', () => {
  const user = makeUser({ id: 'authenticated-student-id' });
  assert.deepEqual(resolvePersonalDocumentSearchScope(user), {
    ownerId: 'authenticated-student-id',
    documentType: 'student_upload',
  });
});

test('non-student accounts cannot resolve a personal study search scope', () => {
  const user = makeUser({ role: 'admin' });
  assert.throws(() => resolvePersonalDocumentSearchScope(user), /Only student accounts/);
});
