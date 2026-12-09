import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canAccessLearningLibrarySubject,
  canAccessSubject,
  isSelfRegisteredStudent,
  type AuthenticatedUser,
} from '../server/middleware/auth.ts';
import {
  resolveAuthorizedSubjectScope,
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

test('self-registered students can browse learning resources without gaining academic enrollment', () => {
  const user = makeUser();

  assert.equal(isSelfRegisteredStudent(user), true);
  assert.equal(canAccessLearningLibrarySubject(user, 'subject-id'), true);
  assert.equal(canAccessSubject(user, 'subject-id'), false);

  const scope = resolveAuthorizedSubjectScope(user);
  assert.equal(scope.allowedSubjectIds, null);
  assert.equal(scope.restrictToPyqOnly, false);
});

test('linked students remain limited to their enrolled subjects', () => {
  const user = makeUser({
    studentId: 'student-id',
    enrolledSubjectIds: ['enrolled-subject'],
  });

  assert.equal(isSelfRegisteredStudent(user), false);
  assert.equal(canAccessLearningLibrarySubject(user, 'enrolled-subject'), true);
  assert.equal(canAccessLearningLibrarySubject(user, 'other-subject'), false);
});

test('self-registered student search excludes private academic document types', () => {
  const user = makeUser();

  assert.deepEqual(resolveSearchableDocumentTypes(user), [
    'lecture_transcript',
    'lms_material',
    'pyq_paper',
  ]);
  assert.deepEqual(resolveSearchableDocumentTypes(user, ['academic_document']), []);
  assert.deepEqual(
    resolveSearchableDocumentTypes(user, ['pyq_paper', 'admission_document']),
    ['pyq_paper']
  );
});
