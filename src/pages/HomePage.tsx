import React from 'react';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Brain,
  ClipboardCheck,
  FileText,
  Search,
  UploadCloud,
} from 'lucide-react';
import { Button, Card, MitLogo, OFFICIAL_MAHE_CREST_LOGO } from '../components/ui/Primitives';

interface HomePageProps {
  onOpenLogin: () => void;
}

const FEATURES = [
  {
    icon: UploadCloud,
    title: 'Your Study Library',
    description: 'Upload your own lecture slides, notes, PDFs, Word documents, or text files.',
  },
  {
    icon: Search,
    title: 'Meaning-Based Retrieval',
    description: 'Find relevant explanations inside your indexed materials using semantic search.',
  },
  {
    icon: Bot,
    title: 'Grounded AI Tutor',
    description: 'Ask study questions and receive answers with citations to your uploaded sources.',
  },
  {
    icon: ClipboardCheck,
    title: 'Exam & MCQ Generator',
    description: 'Create practice questions from the material in your personal library.',
  },
  {
    icon: Brain,
    title: 'Study Insights',
    description: 'Summarize key ideas, explain concepts, and focus revision on selected topics.',
  },
  {
    icon: FileText,
    title: 'Progress History',
    description: 'Return to your own conversations and review generated practice tests and scores.',
  },
];

export function HomePage({ onOpenLogin }: HomePageProps) {
  return (
    <div className="min-h-screen bg-[#F7F1E7] text-[#303030] flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-[#FFFCF7] border-b border-[#E8DFCF] px-4 sm:px-8 flex items-center justify-between gap-6">
        <div className="flex items-center gap-3 min-w-0">
          <MitLogo />
          <div className="hidden md:block pl-3 border-l border-[#E8DFCF] min-w-0">
            <div className="text-sm font-bold text-[#303030] truncate leading-tight">
              MIT Manipal · RAG-SLCM
            </div>
            <div className="text-[11px] text-[#6B6358] truncate">Student AI Study Workspace</div>
          </div>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#6B6358]"
        >
          <a href="#overview" className="hover:text-[#303030] transition-colors">
            Overview
          </a>
          <a href="#features" className="hover:text-[#303030] transition-colors">
            Features
          </a>
          <a href="#workflow" className="hover:text-[#303030] transition-colors">
            How it works
          </a>
        </nav>

        <Button onClick={onOpenLogin} className="whitespace-nowrap shrink-0">
          <span>Student Sign Up / Sign In</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </header>

      <main className="flex-1">
        <section
          id="overview"
          className="max-w-[1200px] mx-auto px-4 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
              <p className="text-xs font-semibold text-[#A85314] tracking-wide">
                Manipal Institute of Technology · Project 1
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold text-[#303030] leading-[1.15] tracking-tight text-balance">
                RAG-Based Student Learning &amp; Course Management
              </h1>
              <p className="text-base text-[#6B6358] leading-relaxed max-w-2xl">
                Build a personal AI study workspace: upload your course materials, retrieve concepts
                by meaning, ask questions grounded in your files, and generate practice exams.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button onClick={onOpenLogin}>
                  <span>Create Student Account</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <a
                  href="#features"
                  className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] text-sm font-semibold text-[#303030] hover:bg-[#F5EDE1] transition-colors whitespace-nowrap"
                >
                  Explore Features
                </a>
              </div>
            </div>

            <Card className="lg:col-span-5 p-6 sm:p-8 bg-[#FDF9F2] flex flex-col justify-between gap-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#A85314]">Your private workspace</p>
                  <h2 className="text-lg font-bold text-[#303030] mt-1">
                    Study from the documents you choose
                  </h2>
                </div>
                <img
                  src={OFFICIAL_MAHE_CREST_LOGO}
                  alt="Manipal Academy of Higher Education Crest"
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 object-contain mix-blend-multiply shrink-0"
                />
              </div>

              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <UploadCloud className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#6B6358]">
                    Upload lecture slides, notes, and study documents to your own library.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <BookOpen className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#6B6358]">
                    Ask questions and get answers that cite your indexed material.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <ClipboardCheck className="w-4 h-4 text-[#C96B25] shrink-0 mt-0.5" />
                  <p className="text-xs text-[#6B6358]">
                    Generate MCQs and exam-style practice from your uploaded content.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </section>

        <section id="features" className="border-t border-[#E8DFCF] bg-[#FFFCF7]/70 py-12 sm:py-16">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-[#A85314]">Student-first study tools</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#303030] tracking-tight">
                Your documents power your insights
              </h2>
              <p className="text-sm text-[#6B6358] leading-relaxed">
                Each account has its own study library, AI conversations, and practice-test history.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card key={feature.title} className="p-6 space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#F8DFCA]/70 text-[#A85314] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-[#303030]">{feature.title}</h3>
                    <p className="text-sm text-[#6B6358] leading-relaxed">{feature.description}</p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        <section id="workflow" className="max-w-[1200px] mx-auto px-4 sm:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { step: '01', title: 'Create your account', description: 'Sign up and enter your personal workspace.' },
              { step: '02', title: 'Upload your materials', description: 'Your files are processed into searchable study chunks.' },
              { step: '03', title: 'Learn with your AI tutor', description: 'Ask, search, summarize, and generate practice exams.' },
            ].map((item) => (
              <Card key={item.step} className="p-6">
                <p className="text-xs font-bold tracking-widest text-[#B95A16]">{item.step}</p>
                <h3 className="mt-2 text-base font-bold text-[#303030]">{item.title}</h3>
                <p className="mt-2 text-sm text-[#6B6358] leading-relaxed">{item.description}</p>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E8DFCF] bg-[#FFFCF7] py-6 px-4 sm:px-8">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B6358]">
          <span>Manipal Institute of Technology (MIT), Manipal · RAG-SLCM</span>
          <span>Private student study workspaces</span>
        </div>
      </footer>
    </div>
  );
}
