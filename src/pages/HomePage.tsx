import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  CalendarClock,
  ClipboardCheck,
  FileText,
  GraduationCap,
  ShieldCheck,
  Users,
  Video,
} from 'lucide-react';
import {
  Button,
  Card,
  MitLogo,
  OFFICIAL_MAHE_CREST_LOGO,
} from '../components/ui/Primitives';

interface HomePageProps {
  onOpenLogin: () => void;
}

const ACADEMIC_MODULES = [
  {
    icon: GraduationCap,
    title: 'Academic Records & SLCM',
    description:
      'Track subject-wise attendance, internal assessments, end-semester marks, SGPA/CGPA transcripts, and weekly timetables.',
  },
  {
    icon: BookOpen,
    title: 'Subject & Module LMS',
    description:
      'Access module-organized lecture PDFs, lab manuals, reference notes, assignment submissions, grading feedback, and course notices.',
  },
  {
    icon: Video,
    title: 'Recorded Lectures',
    description:
      'Review faculty-recorded sessions organized by academic year, semester, and subject with searchable timestamped transcripts.',
  },
  {
    icon: FileText,
    title: 'PYQ Examination Archive',
    description:
      'Browse and download previous year Mid-Sem, End-Sem, and Make-Up question papers filtered by subject, semester, and exam type.',
  },
  {
    icon: Bot,
    title: 'AI Study Assistant',
    description:
      'Query course concepts, lecture explanations, past examination topics, and personal academic progress with direct source references.',
  },
  {
    icon: ClipboardCheck,
    title: 'Practice Test Generator',
    description:
      'Build customizable MCQ, True/False, and Short Answer practice exams drawn directly from enrolled course materials and past papers.',
  },
];

const PORTAL_ROLES = [
  {
    icon: GraduationCap,
    role: 'Student Portal',
    summary:
      'Create your own account to browse published course resources, recorded lectures, PYQs, AI study support, and practice tests. An administrator links your official profile for private academic records.',
  },
  {
    icon: Users,
    role: 'Faculty Workspace',
    summary:
      'Dedicated course-management workspace for assigned subjects and sections: attendance entry, internal marks, recorded lecture uploads, module PDFs, assignments, grading, and announcements.',
  },
  {
    icon: ShieldCheck,
    role: 'Academic Administration',
    summary:
      'Institutional controls for student lifecycle management, faculty provisioning, academic years, semesters, sections, timetables, bulk record imports, audit logs, and system settings.',
  },
];

export function HomePage({ onOpenLogin }: HomePageProps) {
  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#303030] flex flex-col">
      {/* Permanent Institutional Top Bar */}
      <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-4 sm:px-8 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <MitLogo />
          <div className="hidden md:block pl-3 border-l border-[#E8DFCF] min-w-0">
            <div className="text-sm font-bold text-[#303030] truncate leading-tight">
              MIT Manipal Academic Portal
            </div>
            <div className="text-[11px] text-[#6B6358] truncate">
              Unified Academic &amp; Learning Platform
            </div>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B6358]"
        >
          <a
            href="#overview"
            className="hover:text-[#303030] transition-colors whitespace-nowrap shrink-0"
          >
            Overview
          </a>
          <a
            href="#modules"
            className="hover:text-[#303030] transition-colors whitespace-nowrap shrink-0"
          >
            Academics
          </a>
          <a
            href="#portals"
            className="hover:text-[#303030] transition-colors whitespace-nowrap shrink-0"
          >
            Portals
          </a>
        </nav>

        <div className="flex items-center shrink-0">
          <Button onClick={onOpenLogin} className="whitespace-nowrap shrink-0">
            <span>Student Sign Up / Sign In</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section
          id="overview"
          className="max-w-[1200px] mx-auto px-4 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold text-[#A85314] tracking-wide">
                Manipal Institute of Technology · Manipal Academy of Higher Education
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#303030] leading-[1.15] tracking-tight text-balance">
                Your Student Learning Portal
              </h1>
              <p className="text-base text-[#6B6358] leading-relaxed max-w-2xl">
                Create your own account to explore published course materials, recorded lectures,
                past papers, AI study assistance, and practice tests. Your private academic records
                stay protected until an administrator links your student profile.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button onClick={onOpenLogin}>
                  <span>Create Student Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <a
                  href="#modules"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] text-sm font-semibold text-[#303030] hover:bg-[#F5EDE1] transition-colors whitespace-nowrap"
                >
                  Explore Modules
                </a>
              </div>
            </div>

            <Card className="lg:col-span-5 p-6 sm:p-8 bg-[#FDF9F2] flex flex-col justify-between gap-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#A85314]">Institutional Access</p>
                  <h2 className="text-lg font-bold text-[#303030] mt-1">
                    Role-Verified Academic Workspace
                  </h2>
                </div>
                <img
                  src={OFFICIAL_MAHE_CREST_LOGO}
                  alt="Manipal Academy of Higher Education Crest"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-contain mix-blend-multiply shrink-0"
                />
              </div>

              <div className="divide-y divide-[#E8DFCF] text-sm">
                <div className="py-3 flex items-start gap-3">
                  <CalendarClock className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#303030]">Complete Semester Continuity</div>
                    <p className="text-xs text-[#6B6358] mt-0.5">
                      Review attendance, internal marks, SGPA/CGPA transcripts, and course materials
                      from current and past semesters.
                    </p>
                  </div>
                </div>
                <div className="py-3 flex items-start gap-3">
                  <BookOpen className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#303030]">Subject &amp; Module Structure</div>
                    <p className="text-xs text-[#6B6358] mt-0.5">
                      Lectures, syllabus notes, assignments, and past question papers organized
                      cleanly under each enrolled course.
                    </p>
                  </div>
                </div>
                <div className="py-3 flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#303030]">Private Institutional Records</div>
                    <p className="text-xs text-[#6B6358] mt-0.5">
                      Students can self-register. Private academic records remain role-scoped and
                      are linked by an administrator.
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Academic Modules Section */}
        <section
          id="modules"
          className="border-t border-[#E8DFCF] bg-[#FFFCF7]/70 py-12 sm:py-16"
        >
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#A85314]">Integrated Academic Suite</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#303030] tracking-tight">
                Everything Needed Across the Semester
              </h2>
              <p className="text-sm text-[#6B6358] leading-relaxed">
                Designed specifically for MIT Manipal workflows—bringing academic records, learning
                materials, lecture recordings, and exam preparation together.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {ACADEMIC_MODULES.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Card key={mod.title} className="p-6 space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F8DFCA]/70 text-[#A85314] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#303030]">{mod.title}</h3>
                    <p className="text-sm text-[#6B6358] leading-relaxed">{mod.description}</p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* Role Portals Section */}
        <section id="portals" className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#A85314]">Role-Based Portals</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#303030] tracking-tight">
                Dedicated Workspaces for Every Campus Role
              </h2>
            </div>
            <Button onClick={onOpenLogin} className="shrink-0">
              <span>Proceed to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {PORTAL_ROLES.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.role} className="p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2.5 text-[#A85314]">
                      <Icon className="w-5 h-5" />
                      <h3 className="text-base font-bold text-[#303030]">{item.role}</h3>
                    </div>
                    <p className="text-sm text-[#6B6358] leading-relaxed">{item.summary}</p>
                  </div>
                  <div className="pt-3 border-t border-[#EFE6D8]">
                    <button
                      type="button"
                      onClick={onOpenLogin}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B95A16] hover:text-[#9C4810] cursor-pointer"
                    >
                      <span>{item.role === 'Student Portal' ? 'Create account / Sign in' : 'Sign in to workspace'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </Card>
              );
            })}
          </div>
        </section>
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-[#E8DFCF] bg-[#FFFCF7] py-6 px-4 sm:px-8">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6358]">
          <span>Manipal Institute of Technology (MIT), Manipal · Academic Portal</span>
          <span>Student, Faculty &amp; Administrative Access</span>
        </div>
      </footer>
    </div>
  );
}
