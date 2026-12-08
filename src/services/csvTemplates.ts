export type CsvTemplateKind = 'students' | 'attendance' | 'internal_marks' | 'semester_results';

const TEMPLATE_CONTENT: Record<CsvTemplateKind, { fileName: string; csv: string }> = {
  students: {
    fileName: 'mit_manipal_students_template.csv',
    csv: [
      'registration_number,full_name,email,branch,father_name,mother_name,date_of_birth,phone,address,admission_year,admission_category',
      '220905101,Aarav Kulkarni,aarav.kulkarni@learner.manipal.edu,Computer Science & Engineering,Suresh Kulkarni,Meera Kulkarni,2004-06-14,+91-9845012345,Block 14 MIT Hostels Manipal,2022,General',
    ].join('\n'),
  },
  attendance: {
    fileName: 'mit_manipal_attendance_template.csv',
    csv: [
      'registration_number,attended_classes,total_classes',
      '220905101,26,30',
    ].join('\n'),
  },
  internal_marks: {
    fileName: 'mit_manipal_internal_marks_template.csv',
    csv: [
      'registration_number,quiz1,quiz2,assignment_marks,midsem_marks,endsem_marks,grade',
      '220905101,9,8.5,18,25,42,A+',
    ].join('\n'),
  },
  semester_results: {
    fileName: 'mit_manipal_semester_results_template.csv',
    csv: [
      'registration_number,sgpa,cgpa,credits_registered,credits_earned',
      '220905101,8.92,8.76,22,22',
    ].join('\n'),
  },
};

export function downloadCsvTemplate(kind: CsvTemplateKind) {
  const tpl = TEMPLATE_CONTENT[kind];
  const blob = new Blob([tpl.csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = tpl.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
