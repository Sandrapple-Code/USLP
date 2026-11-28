import type {
  DetailedSemesterRecord,
  LmsCourseModule,
  LmsPdfLecture,
  LmsSubjectCourse,
  RoleProfile,
  StudyMaterial,
} from '../types/academic';

function triggerTextDownload(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function sanitizePdfAscii(text: string): string {
  return text
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2022|\u00B7/g, '-')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2192/g, '->')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function escapePdfString(text: string): string {
  return sanitizePdfAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const words = sanitizePdfAscii(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

interface PdfLine {
  text: string;
  size: number;
  bold?: boolean;
  spacingAfter?: number;
}

function buildMultiPagePdf(lines: PdfLine[]): Blob {
  const pageWidth = 595; // A4 pt
  const pageHeight = 842;
  const marginX = 48;
  const topY = 792;
  const bottomY = 56;

  // Paginate lines across A4 pages
  const pages: Array<Array<{ x: number; y: number; size: number; bold: boolean; text: string }>> = [];
  let currentPage: Array<{ x: number; y: number; size: number; bold: boolean; text: string }> = [];
  let y = topY;

  for (const item of lines) {
    const lineHeight = Math.round(item.size * 1.38);
    if (y - lineHeight < bottomY && currentPage.length > 0) {
      pages.push(currentPage);
      currentPage = [];
      y = topY;
    }
    currentPage.push({
      x: marginX,
      y,
      size: item.size,
      bold: Boolean(item.bold),
      text: item.text,
    });
    y -= lineHeight + (item.spacingAfter ?? 0);
  }
  if (currentPage.length > 0) {
    pages.push(currentPage);
  }

  // Build PDF objects:
  // 1: Catalog, 2: Pages, 3: Helvetica Regular, 4: Helvetica Bold
  // Then pairs of (PageObj, ContentStreamObj) starting at obj 5
  const objects: string[] = [];
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');

  const pageObjIds = pages.map((_, idx) => 5 + idx * 2);
  objects.push(
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`
  );
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  pages.forEach((pageLines, idx) => {
    const contentObjId = 6 + idx * 2;
    const footerLine = `Manipal Institute of Technology (MIT), Manipal  |  Page ${idx + 1} of ${pages.length}`;
    const streamCmds: string[] = ['BT'];
    for (const pl of pageLines) {
      const fontRef = pl.bold ? '/F2' : '/F1';
      streamCmds.push(`${fontRef} ${pl.size} Tf`);
      streamCmds.push(`1 0 0 1 ${pl.x} ${pl.y} Tm`);
      streamCmds.push(`(${escapePdfString(pl.text)}) Tj`);
    }
    // Page footer
    streamCmds.push('/F1 8 Tf');
    streamCmds.push(`1 0 0 1 ${marginX} 28 Tm`);
    streamCmds.push(`(${escapePdfString(footerLine)}) Tj`);
    streamCmds.push('ET');

    const streamStr = streamCmds.join('\n');
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    objects.push(`<< /Length ${streamStr.length} >>\nstream\n${streamStr}\nendstream`);
  });

  // Assemble PDF with exact byte offsets for xref
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((body, idx) => {
    offsets.push(pdf.length);
    pdf += `${idx + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function downloadLmsPdfLecture(
  course: LmsSubjectCourse,
  mod: LmsCourseModule,
  pdfLecture: LmsPdfLecture
) {
  const lines: PdfLine[] = [
    { text: 'MANIPAL ACADEMY OF HIGHER EDUCATION (MAHE)', size: 10, bold: true },
    { text: 'MANIPAL INSTITUTE OF TECHNOLOGY (MIT), MANIPAL', size: 13, bold: true, spacingAfter: 6 },
    { text: `${course.courseCode} - ${course.courseName}`, size: 12, bold: true },
    {
      text: `Semester ${course.semester} (${course.term})  |  Faculty: ${course.faculty}  |  Credits: ${course.credits}`,
      size: 9,
      spacingAfter: 8,
    },
    {
      text: `Module ${mod.moduleNumber}: ${mod.title} (${mod.weekRange})`,
      size: 11,
      bold: true,
    },
    {
      text: `${pdfLecture.lectureNo}: ${pdfLecture.title}`,
      size: 14,
      bold: true,
      spacingAfter: 4,
    },
    {
      text: `File: ${pdfLecture.fileName}  |  Length: ${pdfLecture.pages} pages  |  Uploaded: ${pdfLecture.uploadedAt}`,
      size: 9,
      spacingAfter: 12,
    },
    { text: 'LECTURE OVERVIEW', size: 10, bold: true, spacingAfter: 2 },
    ...wrapTextLines(pdfLecture.summary, 86).map((t) => ({ text: t, size: 10 })),
    { text: '', size: 8 },
    { text: 'KEY LEARNING OUTCOMES & EXAM POINTS', size: 10, bold: true, spacingAfter: 2 },
    ...pdfLecture.keyPoints.flatMap((kp, idx) =>
      wrapTextLines(`${idx + 1}. ${kp}`, 84).map((t) => ({ text: t, size: 10 }))
    ),
    { text: '', size: 10 },
    { text: 'LECTURE SLIDES & DETAILED NOTES', size: 11, bold: true, spacingAfter: 6 },
    ...pdfLecture.slides.flatMap((sl) => [
      {
        text: `Slide ${sl.slideNo}: ${sl.heading}`,
        size: 11,
        bold: true,
        spacingAfter: 2,
      },
      ...wrapTextLines(sl.content, 86).map((t) => ({ text: t, size: 10 })),
      { text: '', size: 8 },
    ]),
  ];

  const blob = buildMultiPagePdf(lines);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = pdfLecture.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function downloadStudyMaterialFile(material: StudyMaterial) {
  const lines = [
    'MANIPAL INSTITUTE OF TECHNOLOGY (MIT), MANIPAL',
    'A Constituent Unit of Manipal Academy of Higher Education (MAHE)',
    '====================================================================',
    `${material.courseCode} — ${material.courseName}`,
    `${material.title}`,
    `Semester ${material.semester} (${material.term}) | Type: ${material.type}`,
    `Faculty: ${material.faculty} | Length: ${material.pages} pages | Updated: ${material.updatedAt}`,
    '====================================================================',
    '',
    'OVERVIEW',
    material.excerpt,
    '',
    'KEY TOPICS COVERED',
    ...material.keyTopics.map((topic, idx) => `  ${idx + 1}. ${topic}`),
    '',
    'DETAILED NOTES & STUDY GUIDE',
    '--------------------------------------------------------------------',
    ...material.contentSections.flatMap((sec) => [sec.heading, sec.body, '']),
  ];

  const safeCode = material.courseCode.replace(/\s+/g, '_');
  triggerTextDownload(`${safeCode}_Sem${material.semester}_${material.type.replace(/\s+/g, '_')}.txt`, lines.join('\n'));
}

export function downloadSemesterGradeSheet(record: DetailedSemesterRecord, profile: RoleProfile) {
  const lines = [
    'MANIPAL ACADEMY OF HIGHER EDUCATION (MAHE)',
    'MANIPAL INSTITUTE OF TECHNOLOGY (MIT), MANIPAL',
    'OFFICIAL PROVISIONAL STATEMENT OF MARKS & GRADES',
    '================================================================================',
    `Student Name   : ${profile.name}`,
    `Registration No: ${profile.idNumber}`,
    `Programme      : B.Tech Computer Science & Engineering (${record.cycle})`,
    `Semester       : ${record.label} · ${record.term}`,
    `Status         : ${record.standing} (${record.resultDate})`,
    '================================================================================',
    '',
    'CODE      | SUBJECT                                   | CR | ATT% | CIA/20 | MID/30 | END/50 | TOT/100 | GRD | GP',
    '---------------------------------------------------------------------------------------------------------------',
    ...record.subjects.map((sub) => {
      const attPct =
        sub.totalClasses > 0 ? Math.round((sub.attended / sub.totalClasses) * 1000) / 10 : 100;
      const nameTrim = sub.name.length > 41 ? `${sub.name.slice(0, 38)}...` : sub.name.padEnd(41, ' ');
      const endStr = sub.endSem !== null ? String(sub.endSem).padStart(6, ' ') : '   TBA';
      const totStr =
        sub.totalMarks !== null
          ? String(sub.totalMarks).padStart(7, ' ')
          : `${sub.internal + sub.midSem}/50`.padStart(7, ' ');
      return [
        sub.code.padEnd(9, ' '),
        nameTrim,
        String(sub.credits).padStart(2, ' '),
        `${attPct.toFixed(0)}%`.padStart(4, ' '),
        String(sub.internal).padStart(6, ' '),
        String(sub.midSem).padStart(6, ' '),
        endStr,
        totStr,
        sub.grade.padStart(3, ' '),
        String(sub.gradePoints).padStart(2, ' '),
      ].join(' | ');
    }),
    '---------------------------------------------------------------------------------------------------------------',
    '',
    `Semester GPA (SGPA)      : ${record.gpa.toFixed(2)} ${record.status === 'Ongoing' ? '(Projected)' : ''}`,
    `Cumulative GPA (CGPA)    : ${record.cgpa.toFixed(2)}`,
    `Credits Earned/Registered: ${record.creditsEarned} / ${record.creditsRegistered}`,
    '',
    'COMPONENT BREAKDOWN PER SUBJECT:',
    ...record.subjects.map(
      (sub) =>
        `  - ${sub.code} (${sub.faculty}): Quiz 1 ${sub.quiz1}/5, Quiz 2 ${sub.quiz2}/5, Assignments ${sub.assignments}/10, Mid-Sem ${sub.midSem}/30${
          sub.endSem !== null ? `, End-Sem ${sub.endSem}/50, Total ${sub.totalMarks}/100` : ', End-Sem Scheduled'
        } | Attendance ${sub.attended}/${sub.totalClasses}`
    ),
    '',
    'Generated via MIT Manipal Academic Portal (SLCM)',
  ];

  triggerTextDownload(
    `MIT_Manipal_${profile.idNumber}_Sem${record.semester}_GradeSheet.txt`,
    lines.join('\n')
  );
}
