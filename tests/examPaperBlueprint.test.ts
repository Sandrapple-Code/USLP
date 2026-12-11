import test from 'node:test';
import assert from 'node:assert/strict';
import {
  END_SEM_SLOTS,
  MID_SEM_SLOTS,
  getBlueprintSpec,
  normalizeExamPaperSections,
} from '../server/services/examPaperGeneratorService.ts';

test('Mid-Sem blueprint totals exactly 30 marks (10 MCQs x 0.5 + 6 descriptive = 25)', () => {
  const spec = getBlueprintSpec('Mid-Sem');
  assert.equal(spec.totalMarks, 30);
  assert.equal(spec.durationMins, 90);
  assert.equal(spec.slots.length, 16);

  const sum = spec.slots.reduce((acc, s) => acc + s.marks, 0);
  assert.equal(sum, 30);

  const secA = spec.slots.filter((s) => s.sectionCode === 'A');
  const secB = spec.slots.filter((s) => s.sectionCode === 'B');
  assert.equal(secA.length, 10);
  assert.equal(secB.length, 6);
  assert.deepEqual(
    secB.map((s) => s.marks),
    [5, 5, 5, 4, 4, 2]
  );
});

test('End-Sem blueprint totals exactly 50 marks (5 main questions x [3, 3, 4])', () => {
  const spec = getBlueprintSpec('End-Sem');
  assert.equal(spec.totalMarks, 50);
  assert.equal(spec.durationMins, 180);
  assert.equal(spec.slots.length, 15);

  const sum = spec.slots.reduce((acc, s) => acc + s.marks, 0);
  assert.equal(sum, 50);
  assert.equal(spec.slots[0].label, '1A)');
  assert.equal(spec.slots[14].label, '5C)');
});

test('normalizeExamPaperSections validates Mid-Sem sections and preserves marks & labels', () => {
  const rawQuestions = MID_SEM_SLOTS.map((slot) => ({
    label: slot.label,
    topic: 'OOP Concepts',
    prompt: `Sample question for ${slot.label}`,
    options: slot.questionType === 'MCQ' ? ['Opt A', 'Opt B', 'Opt C', 'Opt D'] : [],
    correctIndex: slot.questionType === 'MCQ' ? 2 : -1,
    answerKey: `Model solution for ${slot.label}`,
    sourceCitation: 'Module1.pdf',
  }));

  const sections = normalizeExamPaperSections({
    examType: 'Mid-Sem',
    rawQuestions,
    fallbackTopic: 'Java',
    fallbackCitation: 'Module1.pdf',
  });

  assert.equal(sections.length, 2);
  assert.equal(sections[0].sectionCode, 'A');
  assert.equal(sections[0].sectionDurationMins, 20);
  assert.equal(sections[0].questions.length, 10);
  assert.equal(sections[1].sectionCode, 'B');
  assert.equal(sections[1].questions.length, 6);
});

test('normalizeExamPaperSections validates End-Sem 1A..5C sections', () => {
  const rawQuestions = END_SEM_SLOTS.map((slot) => ({
    label: slot.label,
    topic: 'Graph Theory',
    prompt: `Prove result for ${slot.label}`,
    options: [],
    correctIndex: -1,
    answerKey: `Proof for ${slot.label}`,
    sourceCitation: 'MAT2126_Notes.pdf',
  }));

  const sections = normalizeExamPaperSections({
    examType: 'End-Sem',
    rawQuestions,
    fallbackTopic: 'Engineering Mathematics III',
    fallbackCitation: 'MAT2126_Notes.pdf',
  });

  assert.equal(sections.length, 1);
  assert.equal(sections[0].sectionCode, 'A');
  assert.equal(sections[0].questions.length, 15);
  assert.equal(sections[0].questions[2].label, '1C)');
  assert.equal(sections[0].questions[2].marks, 4);
});
