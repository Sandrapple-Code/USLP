import ExcelJS from 'exceljs';
import { getSupabaseAdmin } from '../config/supabase.ts';

export interface ParsedStudentRow {
  rowNumber: number;
  registrationNumber: string;
  fullName: string;
  email: string;
  fatherName: string;
  motherName: string;
  dateOfBirth: string;
  phone: string;
  address: string;
  branch: string;
  admissionYear: number;
  admissionCategory: string;
  status: 'new' | 'duplicate_existing' | 'duplicate_in_file' | 'invalid';
  errors: string[];
  existingStudentId?: string;
}

export interface ParsedAcademicRecordRow {
  rowNumber: number;
  registrationNumber: string;
  studentId?: string;
  studentName?: string;
  attendedClasses?: number;
  totalClasses?: number;
  quiz1?: number;
  quiz2?: number;
  assignmentMarks?: number;
  midsemMarks?: number;
  endsemMarks?: number | null;
  grade?: string;
  sgpa?: number;
  cgpa?: number;
  creditsRegistered?: number;
  creditsEarned?: number;
  status: 'valid_insert' | 'valid_update' | 'invalid';
  errors: string[];
}

function normalizeKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvBuffer(buffer: Buffer): Array<Record<string, unknown>> {
  const text = buffer.toString('utf-8').replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one data row.');
  }

  const headers = parseCsvLine(lines[0]).map(normalizeKey);
  const rows: Array<Record<string, unknown>> = [];

  for (let i = 1; i < lines.length; i++) {
    const values = parseCsvLine(lines[i]);
    const obj: Record<string, unknown> = Object.create(null);
    headers.forEach((h, idx) => {
      if (h) obj[h] = values[idx] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text;
    if ('result' in val && val.result !== undefined) return String(val.result);
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join('');
    }
  }
  return String(val);
}

async function readSheetObjects(
  buffer: Buffer,
  filename?: string
): Promise<Array<Record<string, unknown>>> {
  const lower = (filename ?? '').toLowerCase();
  const isCsv = lower.endsWith('.csv') || (!lower.endsWith('.xlsx') && buffer.slice(0, 2).toString('utf8') !== 'PK');

  if (isCsv) {
    return parseCsvBuffer(buffer);
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('Uploaded Excel workbook contains no worksheets.');
  }

  const headers: string[] = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    headers[colNumber] = normalizeKey(cellToString(cell.value));
  });

  const rows: Array<Record<string, unknown>> = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj: Record<string, unknown> = Object.create(null);
    let hasValue = false;
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const str = cellToString(cell.value).trim();
      if (str) hasValue = true;
      obj[key] = str;
    });
    if (hasValue) rows.push(obj);
  });

  return rows;
}

function pickStr(row: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const val = row[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function pickNum(row: Record<string, unknown>, keys: string[]): number | undefined {
  const s = pickStr(row, keys);
  if (!s) return undefined;
  const n = Number(s);
  return Number.isFinite(n) ? n : undefined;
}

export async function previewStudentImport(
  buffer: Buffer,
  filename?: string
): Promise<{
  totalRows: number;
  newCount: number;
  existingDuplicateCount: number;
  duplicateInFileCount: number;
  invalidCount: number;
  rows: ParsedStudentRow[];
}> {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error('Supabase is not configured.');

  const rawRows = await readSheetObjects(buffer, filename);
  const { data: existingStudents } = await admin
    .from('students')
    .select('id, registration_number, email');

  const regMap = new Map<string, string>();
  const emailMap = new Map<string, string>();
  (existingStudents ?? []).forEach((st) => {
    regMap.set(st.registration_number.toUpperCase(), st.id);
    emailMap.set(st.email.toLowerCase(), st.id);
  });

  const seenRegs = new Set<string>();
  const seenEmails = new Set<string>();
  const parsedRows: ParsedStudentRow[] = [];

  rawRows.forEach((row, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header row
    const registrationNumber = pickStr(row, [
      'registrationnumber',
      'regno',
      'regnumber',
      'registrationno',
      'rollno',
    ]).toUpperCase();
    const fullName = pickStr(row, ['fullname', 'studentname', 'name']);
    const email = pickStr(row, ['email', 'studentemail', 'emailaddress']).toLowerCase();
    const fatherName = pickStr(row, ['fathername', 'fathersname', 'father']);
    const motherName = pickStr(row, ['mothername', 'mothersname', 'mother']);
    const dateOfBirth = pickStr(row, ['dateofbirth', 'dob', 'birthdate']);
    const phone = pickStr(row, ['phone', 'contact', 'contactphone', 'mobile']);
    const address = pickStr(row, ['address', 'residentialaddress']);
    const branch =
      pickStr(row, ['branch', 'department', 'program', 'programme']) ||
      'Computer Science & Engineering';
    const admissionYear =
      pickNum(row, ['admissionyear', 'batch', 'yearofadmission']) ?? new Date().getFullYear();
    const admissionCategory = pickStr(row, ['admissioncategory', 'category']) || 'General';

    const errors: string[] = [];
    if (!registrationNumber) errors.push('Missing registration_number');
    if (!fullName) errors.push('Missing full_name');
    if (!email || !email.includes('@')) errors.push('Valid email is required');
    if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
      errors.push('date_of_birth must be YYYY-MM-DD');
    }

    let status: ParsedStudentRow['status'] = 'new';
    let existingStudentId: string | undefined;

    if (errors.length > 0) {
      status = 'invalid';
    } else if (seenRegs.has(registrationNumber) || seenEmails.has(email)) {
      status = 'duplicate_in_file';
      errors.push('Duplicate registration number or email within uploaded file');
    } else if (regMap.has(registrationNumber) || emailMap.has(email)) {
      status = 'duplicate_existing';
      existingStudentId = regMap.get(registrationNumber) ?? emailMap.get(email);
      errors.push('Matches existing student in database (will be skipped unless update is explicitly enabled)');
    }

    if (registrationNumber) seenRegs.add(registrationNumber);
    if (email) seenEmails.add(email);

    parsedRows.push({
      rowNumber,
      registrationNumber,
      fullName,
      email,
      fatherName,
      motherName,
      dateOfBirth,
      phone,
      address,
      branch,
      admissionYear,
      admissionCategory,
      status,
      errors,
      existingStudentId,
    });
  });

  return {
    totalRows: parsedRows.length,
    newCount: parsedRows.filter((r) => r.status === 'new').length,
    existingDuplicateCount: parsedRows.filter((r) => r.status === 'duplicate_existing').length,
    duplicateInFileCount: parsedRows.filter((r) => r.status === 'duplicate_in_file').length,
    invalidCount: parsedRows.filter((r) => r.status === 'invalid').length,
    rows: parsedRows,
  };
}

export async function previewAcademicRecordImport(params: {
  buffer: Buffer;
  filename?: string;
  recordType: 'attendance' | 'internal_marks' | 'semester_results';
  subjectId?: string;
  semesterId?: string;
}): Promise<{
  totalRows: number;
  validCount: number;
  invalidCount: number;
  rows: ParsedAcademicRecordRow[];
}> {
  const admin = getSupabaseAdmin();
  if (!admin) throw new Error('Supabase is not configured.');

  const rawRows = await readSheetObjects(params.buffer, params.filename);
  const { data: students } = await admin
    .from('students')
    .select('id, registration_number, full_name');

  const studentByReg = new Map<string, { id: string; fullName: string }>();
  (students ?? []).forEach((s) => {
    studentByReg.set(s.registration_number.toUpperCase(), { id: s.id, fullName: s.full_name });
  });

  // Fetch existing records to distinguish update vs insert
  const existingStudentIds = new Set<string>();
  if (params.recordType === 'attendance' && params.subjectId) {
    const { data } = await admin
      .from('attendance')
      .select('student_id')
      .eq('subject_id', params.subjectId);
    (data ?? []).forEach((r) => existingStudentIds.add(r.student_id));
  } else if (params.recordType === 'internal_marks' && params.subjectId) {
    const { data } = await admin
      .from('internal_marks')
      .select('student_id')
      .eq('subject_id', params.subjectId);
    (data ?? []).forEach((r) => existingStudentIds.add(r.student_id));
  } else if (params.recordType === 'semester_results' && params.semesterId) {
    const { data } = await admin
      .from('semester_results')
      .select('student_id')
      .eq('semester_id', params.semesterId);
    (data ?? []).forEach((r) => existingStudentIds.add(r.student_id));
  }

  const rows: ParsedAcademicRecordRow[] = rawRows.map((row, idx) => {
    const rowNumber = idx + 2;
    const regNo = pickStr(row, ['registrationnumber', 'regno', 'regnumber', 'rollno']).toUpperCase();
    const matched = studentByReg.get(regNo);
    const errors: string[] = [];

    if (!regNo) errors.push('Missing registration_number');
    else if (!matched) errors.push(`Registration number ${regNo} not found in students table`);

    const parsed: ParsedAcademicRecordRow = {
      rowNumber,
      registrationNumber: regNo,
      studentId: matched?.id,
      studentName: matched?.fullName,
      status: 'valid_insert',
      errors,
    };

    if (params.recordType === 'attendance') {
      const attended = pickNum(row, ['attendedclasses', 'attended', 'present']);
      const total = pickNum(row, ['totalclasses', 'total', 'conducted']);
      if (attended === undefined || attended < 0) errors.push('Invalid attended_classes');
      if (total === undefined || total < 0) errors.push('Invalid total_classes');
      if (attended !== undefined && total !== undefined && attended > total) {
        errors.push('attended_classes cannot exceed total_classes');
      }
      parsed.attendedClasses = attended;
      parsed.totalClasses = total;
    } else if (params.recordType === 'internal_marks') {
      const quiz1 = pickNum(row, ['quiz1', 'q1']) ?? 0;
      const quiz2 = pickNum(row, ['quiz2', 'q2']) ?? 0;
      const assignmentMarks = pickNum(row, ['assignmentmarks', 'assignments', 'assignment']) ?? 0;
      const midsemMarks = pickNum(row, ['midsemmarks', 'midsem', 'mid']) ?? 0;
      const endsemMarks = pickNum(row, ['endsemmarks', 'endsem', 'end']);
      const grade = pickStr(row, ['grade']);

      if (quiz1 < 0 || quiz1 > 10) errors.push('quiz1 must be 0–10');
      if (quiz2 < 0 || quiz2 > 10) errors.push('quiz2 must be 0–10');
      if (assignmentMarks < 0 || assignmentMarks > 20) errors.push('assignment_marks must be 0–20');
      if (midsemMarks < 0 || midsemMarks > 30) errors.push('midsem_marks must be 0–30');
      if (endsemMarks !== undefined && (endsemMarks < 0 || endsemMarks > 50)) {
        errors.push('endsem_marks must be 0–50');
      }
      parsed.quiz1 = quiz1;
      parsed.quiz2 = quiz2;
      parsed.assignmentMarks = assignmentMarks;
      parsed.midsemMarks = midsemMarks;
      parsed.endsemMarks = endsemMarks ?? null;
      parsed.grade = grade || undefined;
    } else if (params.recordType === 'semester_results') {
      const sgpa = pickNum(row, ['sgpa', 'gpa']);
      const cgpa = pickNum(row, ['cgpa']);
      const creditsRegistered = pickNum(row, ['creditsregistered', 'registeredcredits']) ?? 22;
      const creditsEarned = pickNum(row, ['creditsearned', 'earnedcredits']) ?? creditsRegistered;

      if (sgpa === undefined || sgpa < 0 || sgpa > 10) errors.push('sgpa must be 0–10');
      if (cgpa === undefined || cgpa < 0 || cgpa > 10) errors.push('cgpa must be 0–10');
      parsed.sgpa = sgpa;
      parsed.cgpa = cgpa;
      parsed.creditsRegistered = creditsRegistered;
      parsed.creditsEarned = creditsEarned;
    }

    if (errors.length > 0) {
      parsed.status = 'invalid';
    } else if (matched && existingStudentIds.has(matched.id)) {
      parsed.status = 'valid_update';
    } else {
      parsed.status = 'valid_insert';
    }

    return parsed;
  });

  return {
    totalRows: rows.length,
    validCount: rows.filter((r) => r.status !== 'invalid').length,
    invalidCount: rows.filter((r) => r.status === 'invalid').length,
    rows,
  };
}
