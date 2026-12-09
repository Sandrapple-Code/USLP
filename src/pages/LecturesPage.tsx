import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  FileAudio,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Video,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, uploadFormDataWithProgress } from '../services/apiClient';
import {
  Button,
  Card,
  EmptyState,
  InputField,
  Modal,
  PageHeader,
  SectionHeader,
  SelectField,
  StatusText,
} from '../components/ui/Primitives';
import { FileUploadZone } from '../components/ui/FileUploadZone';
import { SemanticSearchPanel } from '../components/search/SemanticSearchPanel';

interface LectureRow {
  id: string;
  academic_year_id: string;
  semester_id: string;
  subject_id: string;
  professor_name: string;
  title: string;
  topic: string;
  module_name?: string | null;
  lecture_date: string;
  description?: string | null;
  video_url?: string | null;
  archived_at?: string | null;
  academic_years?: { id: string; name: string } | null;
  semesters?: { id: string; name: string; number: number } | null;
  subjects?: { id: string; code: string; name: string } | null;
  documents?: { id: string; processing_status: string; chunk_count: number; error_message?: string | null } | null;
}

interface TranscriptSegment {
  id: string;
  segment_index: number;
  start_seconds: number;
  end_seconds: number;
  timestamp_label: string;
  text: string;
}

interface LecturePlayerState {
  lecture: LectureRow;
  signedVideoUrl: string | null;
  videoUrl: string | null;
  transcript: TranscriptSegment[];
}

export function LecturesPage() {
  const { user, structure, showToast } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'teacher';

  const [lectures, setLectures] = useState<LectureRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('');
  const [professorFilter, setProfessorFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<LectureRow | null>(null);

  // Upload modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    academicYearId: '',
    semesterId: '',
    subjectId: '',
    professorName: user?.fullName || '',
    title: '',
    topic: '',
    moduleName: '',
    lectureDate: new Date().toISOString().slice(0, 10),
    description: '',
    videoUrl: '',
    transcriptText: '',
  });

  // Player modal
  const [player, setPlayer] = useState<LecturePlayerState | null>(null);
  const [playerLoading, setPlayerLoading] = useState(false);
  const [transcriptQuery, setTranscriptQuery] = useState('');
  const [pendingSeekSec, setPendingSeekSec] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const loadLectures = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ lectures: LectureRow[] }>(
        `/api/content/lectures${includeArchived && canManage ? '?includeArchived=true' : ''}`
      );
      setLectures(res.lectures);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load lectures.', 'error');
    } finally {
      setLoading(false);
    }
  }, [canManage, includeArchived, showToast]);

  useEffect(() => {
    void loadLectures();
  }, [loadLectures]);

  const professors = useMemo(() => {
    return Array.from(new Set(lectures.map((l) => l.professor_name).filter(Boolean))).sort();
  }, [lectures]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lectures.filter((l) => {
      if (yearFilter && l.academic_year_id !== yearFilter) return false;
      if (semesterFilter && l.semester_id !== semesterFilter) return false;
      if (subjectFilter && l.subject_id !== subjectFilter) return false;
      if (professorFilter && l.professor_name !== professorFilter) return false;
      if (q) {
        const hay = `${l.title} ${l.topic} ${l.professor_name} ${l.subjects?.code ?? ''} ${l.subjects?.name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lectures, professorFilter, search, semesterFilter, subjectFilter, yearFilter]);

  // Group hierarchically by Subject -> Professor
  const groupedBySubject = useMemo(() => {
    const map = new Map<string, { label: string; byProf: Map<string, LectureRow[]> }>();
    for (const lec of filtered) {
      const subKey = lec.subjects ? `${lec.subjects.code} — ${lec.subjects.name}` : 'Unassigned Subject';
      if (!map.has(subKey)) map.set(subKey, { label: subKey, byProf: new Map() });
      const profKey = lec.professor_name || 'Faculty';
      const entry = map.get(subKey)!;
      if (!entry.byProf.has(profKey)) entry.byProf.set(profKey, []);
      entry.byProf.get(profKey)!.push(lec);
    }
    return Array.from(map.values());
  }, [filtered]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setUploadPct(0);
    try {
      const fd = new FormData();
      fd.append('academicYearId', form.academicYearId);
      fd.append('semesterId', form.semesterId);
      fd.append('subjectId', form.subjectId);
      fd.append('professorName', form.professorName);
      fd.append('title', form.title);
      fd.append('topic', form.topic);
      if (form.moduleName) fd.append('moduleName', form.moduleName);
      if (form.lectureDate) fd.append('lectureDate', form.lectureDate);
      if (form.description) fd.append('description', form.description);
      if (form.videoUrl) fd.append('videoUrl', form.videoUrl);
      if (form.transcriptText) fd.append('transcriptText', form.transcriptText);
      if (mediaFile) fd.append('mediaFile', mediaFile);

      await uploadFormDataWithProgress('/api/content/lectures', fd, setUploadPct);
      showToast('Recorded lecture uploaded. Transcript preparation has started.');
      setUploadOpen(false);
      setMediaFile(null);
      setUploadPct(null);
      setForm({
        ...form,
        title: '',
        topic: '',
        moduleName: '',
        description: '',
        videoUrl: '',
        transcriptText: '',
      });
      await loadLectures();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lecture upload failed.', 'error');
    } finally {
      setSubmitting(false);
      setUploadPct(null);
    }
  };

  const openPlayer = async (lec: LectureRow, initialSeekSec: number | null = null) => {
    setPlayerLoading(true);
    setTranscriptQuery('');
    setPendingSeekSec(initialSeekSec);
    try {
      const res = await apiRequest<{
        signedVideoUrl: string | null;
        videoUrl: string | null;
        transcript: TranscriptSegment[];
      }>(`/api/content/lectures/${lec.id}/transcript`);
      setPlayer({
        lecture: lec,
        signedVideoUrl: res.signedVideoUrl,
        videoUrl: res.videoUrl,
        transcript: res.transcript,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to open lecture.', 'error');
    } finally {
      setPlayerLoading(false);
    }
  };

  const handleJumpToLectureTimestamp = (lectureId: string, timestampSec: number | null) => {
    const target = lectures.find((l) => l.id === lectureId);
    if (!target) {
      showToast('Lecture record is outside your current list.', 'warning');
      return;
    }
    void openPlayer(target, timestampSec);
  };

  const handleArchive = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    try {
      await apiRequest(`/api/content/lectures/${target.id}/archive`, { method: 'POST' });
      setArchiveTarget(null);
      showToast(`Archived "${target.title}".`, 'neutral');
      await loadLectures();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Archive failed.', 'error');
    }
  };

  const handleRestore = async (lec: LectureRow) => {
    try {
      await apiRequest(`/api/content/lectures/${lec.id}/restore`, { method: 'POST' });
      showToast(`Restored "${lec.title}".`);
      await loadLectures();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    }
  };

  const seekTo = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      void videoRef.current.play().catch(() => {});
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="MIT Manipal · Recorded Lectures"
        title="Recorded Lecture Repository"
        subtitle="Browse recorded lectures by academic year, semester, subject, and faculty member, complete with searchable timestamped transcripts."
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadLectures()} disabled={loading}>
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
            {canManage && (
              <Button onClick={() => setUploadOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>Upload Recorded Lecture</span>
              </Button>
            )}
          </>
        }
      />

      {/* Hierarchical Filter Bar */}
      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label htmlFor="lec-search" className="text-xs font-semibold text-[#303030] block mb-1.5">
              Filter by Title / Topic
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-[#6B6358] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="lec-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search lectures..."
                className="min-h-[44px] w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] pl-9 pr-3 text-sm"
              />
            </div>
          </div>
          <SelectField id="lec-fy" label="Academic Year" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
            <option value="">All Years</option>
            {structure.academicYears.map((y) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </SelectField>
          <SelectField id="lec-fs" label="Semester" value={semesterFilter} onChange={(e) => setSemesterFilter(e.target.value)}>
            <option value="">All Semesters</option>
            {structure.semesters.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </SelectField>
          <SelectField id="lec-fsub" label="Subject" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
            <option value="">All Subjects</option>
            {structure.subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </SelectField>
          <SelectField id="lec-fp" label="Professor" value={professorFilter} onChange={(e) => setProfessorFilter(e.target.value)}>
            <option value="">All Professors</option>
            {professors.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </SelectField>
        </div>
        {canManage && (
          <label className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-[#303030]">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => setIncludeArchived(e.target.checked)}
              className="accent-[#B95A16]"
            />
            Include archived lectures
          </label>
        )}
      </Card>

      {/* Semantic Lecture & Timestamp Search */}
      <SemanticSearchPanel
        defaultCategory="lecture_transcript"
        hideCategoryFilter
        compact
        title="Semantic Lecture & Timestamp Search"
        placeholder="Search concepts discussed in lectures (e.g. 'Banker's algorithm safety check')..."
        onOpenLectureTimestamp={handleJumpToLectureTimestamp}
      />

      {/* Subject -> Professor -> Lectures Tree */}
      {groupedBySubject.length === 0 ? (
        <Card className="p-6">
          <EmptyState
            title="No recorded lectures available"
            description={
              canManage
                ? 'Upload an MP4/MP3 lecture recording or authorized video link with transcript to make it available to enrolled students.'
                : 'No lectures have been published for your enrolled subjects matching the current filters.'
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          {groupedBySubject.map((group) => (
            <Card key={group.label} className="p-6 space-y-5">
              <SectionHeader title={group.label} subtitle="Grouped by teaching faculty." />
              {Array.from(group.byProf.entries()).map(([profName, profLectures]) => (
                <div key={profName} className="space-y-3">
                  <div className="text-xs font-bold text-[#A85314] border-b border-[#EFE6D8] pb-1.5">
                    Professor: {profName} ({profLectures.length} recording{profLectures.length === 1 ? '' : 's'})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {profLectures.map((lec) => {
                      const st = lec.documents?.processing_status;
                      const tone =
                        st === 'Indexed successfully'
                          ? 'success'
                          : st === 'Failed'
                            ? 'error'
                            : st
                              ? 'warning'
                              : 'neutral';
                      return (
                        <div
                          key={lec.id}
                          className="rounded-2xl bg-[#FDF9F2] border border-[#E8DFCF] p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B6358]">
                              <span>{lec.academic_years?.name} · {lec.semesters?.name}</span>
                              <span className="tabular-nums">{lec.lecture_date}</span>
                            </div>
                            <h3 className="text-sm font-bold text-[#303030] mt-1.5">{lec.title}</h3>
                            {lec.archived_at && <StatusText tone="neutral" label="Archived" />}
                            <p className="text-xs text-[#6B6358] mt-0.5">
                              Topic: {lec.topic}{lec.module_name ? ` · ${lec.module_name}` : ''}
                            </p>
                          </div>

                          <div className="space-y-2.5 pt-2 border-t border-[#EFE6D8]">
                            {st && (
                              <StatusText
                                tone={tone}
                                label={
                                  st === 'Indexed successfully'
                                    ? 'Transcript ready'
                                    : st === 'Failed'
                                      ? 'Transcript unavailable'
                                      : 'Preparing transcript'
                                }
                              />
                            )}
                            <div className="flex items-center justify-between gap-2">
                              <Button
                                variant="secondary"
                                className="min-h-[38px] text-xs flex-1"
                                onClick={() => void openPlayer(lec)}
                              >
                                <Play className="w-3.5 h-3.5" />
                                <span>Watch &amp; Transcript</span>
                              </Button>
                              {canManage && (
                                <Button
                                  variant="ghost"
                                  className="min-h-[38px] px-2.5"
                                  onClick={() =>
                                    lec.archived_at
                                      ? void handleRestore(lec)
                                      : setArchiveTarget(lec)
                                  }
                                  title={lec.archived_at ? 'Restore lecture' : 'Archive lecture'}
                                >
                                  {lec.archived_at ? (
                                    <RotateCcw className="w-4 h-4 text-[#2B6B41]" />
                                  ) : (
                                    <Archive className="w-4 h-4 text-[#A85314]" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </Card>
          ))}
        </div>
      )}

      {/* Upload Lecture Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        maxWidth="max-w-3xl"
        title="Upload Recorded Lecture"
        subtitle="Upload an MP4/WebM/MP3/WAV lecture recording or link an authorized video URL. Transcripts are generated automatically for uploaded recordings."
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <SelectField id="up-ly" label="Academic Year" value={form.academicYearId} onChange={(e) => setForm({ ...form, academicYearId: e.target.value })} required>
              <option value="">Select Year</option>
              {structure.academicYears.map((y) => (
                <option key={y.id} value={y.id}>{y.name}</option>
              ))}
            </SelectField>
            <SelectField id="up-lsem" label="Semester" value={form.semesterId} onChange={(e) => setForm({ ...form, semesterId: e.target.value })} required>
              <option value="">Select Semester</option>
              {structure.semesters.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </SelectField>
            <SelectField id="up-lsub" label="Subject" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })} required>
              <option value="">Select Subject</option>
              {structure.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </SelectField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField id="up-ltitle" label="Lecture Title" placeholder="e.g. Lecture 14: Deadlock Avoidance & Banker's Algorithm" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            <InputField id="up-ltopic" label="Core Topic" placeholder="e.g. Banker's Algorithm" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })} required />
            <InputField id="up-lprof" label="Professor Name" value={form.professorName} onChange={(e) => setForm({ ...form, professorName: e.target.value })} required />
            <InputField id="up-ldate" label="Lecture Date" type="date" value={form.lectureDate} onChange={(e) => setForm({ ...form, lectureDate: e.target.value })} />
          </div>

          <FileUploadZone
            id="lec-media-file"
            label="Recorded Lecture Media File (Optional if Video URL provided)"
            accept=".mp4,.webm,.mp3,.wav,.m4a,.ogg"
            maxSizeMb={120}
            helperText="MP4, WebM, MP3, WAV, or M4A"
            file={mediaFile}
            onFileSelect={setMediaFile}
            uploadProgress={uploadPct}
          />

          <InputField
            id="up-lurl"
            label="Or Authorized Video URL (Optional)"
            type="url"
            placeholder="https://..."
            value={form.videoUrl}
            onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
          />

          <div>
            <label htmlFor="up-ltrans" className="text-xs font-semibold text-[#303030] block mb-1.5">
              Optional Transcript Text (Supports [MM:SS] timestamps; generated automatically for uploaded media if left blank)
            </label>
            <textarea
              id="up-ltrans"
              rows={4}
              value={form.transcriptText}
              onChange={(e) => setForm({ ...form, transcriptText: e.target.value })}
              placeholder="[00:00] Today we cover..."
              className="w-full rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] p-3 text-sm text-[#303030]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setUploadOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              <FileAudio className="w-4 h-4" />
              <span>{submitting ? 'Uploading...' : 'Upload Lecture'}</span>
            </Button>
          </div>
        </form>
      </Modal>

      {/* Lecture Player + Timestamped Transcript Modal */}
      <Modal
        open={Boolean(player) || playerLoading}
        onClose={() => setPlayer(null)}
        maxWidth="max-w-4xl"
        title={player ? player.lecture.title : 'Loading Lecture...'}
        subtitle={
          player
            ? `${player.lecture.subjects?.code ?? ''} · ${player.lecture.professor_name} · ${player.lecture.topic}`
            : undefined
        }
      >
        {playerLoading || !player ? (
          <p className="text-sm text-[#6B6358]">Loading signed media stream & transcript segments...</p>
        ) : (
          <div className="space-y-5">
            {player.signedVideoUrl || player.videoUrl ? (
              <video
                ref={videoRef}
                controls
                onLoadedMetadata={() => {
                  if (pendingSeekSec !== null && videoRef.current) {
                    videoRef.current.currentTime = pendingSeekSec;
                    setPendingSeekSec(null);
                  }
                }}
                src={player.signedVideoUrl || player.videoUrl || undefined}
                className="w-full rounded-xl bg-[#1E1A17] max-h-[380px]"
              />
            ) : (
              <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-6 text-center text-xs text-[#6B6358]">
                <Video className="w-6 h-6 mx-auto mb-2 text-[#C96B25]" />
                No direct video stream attached; transcript segments are listed below.
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#303030]">
                  Timestamped Transcript ({player.transcript.length} segments)
                </h3>
                <input
                  type="text"
                  value={transcriptQuery}
                  onChange={(e) => setTranscriptQuery(e.target.value)}
                  placeholder="Search inside transcript..."
                  className="min-h-[38px] rounded-xl bg-[#FFFCF7] border border-[#DDD1BE] px-3 text-xs w-full sm:w-64"
                />
              </div>

              {player.transcript.length === 0 ? (
                <p className="text-xs text-[#6B6358]">
                  Transcript is still being prepared for this lecture. Please check back shortly.
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto divide-y divide-[#EFE6D8] border border-[#E8DFCF] rounded-xl px-4">
                  {player.transcript
                    .filter((s) => !transcriptQuery.trim() || s.text.toLowerCase().includes(transcriptQuery.trim().toLowerCase()))
                    .map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => seekTo(seg.start_seconds)}
                        className="w-full text-left py-2.5 flex items-start gap-3 hover:bg-[#FDF9F2] cursor-pointer"
                      >
                        <span className="text-xs font-bold text-[#A85314] tabular-nums shrink-0 mt-0.5">
                          [{seg.timestamp_label}]
                        </span>
                        <span className="text-xs text-[#303030] leading-relaxed">{seg.text}</span>
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive recorded lecture?"
        subtitle="Students will no longer see this lecture or retrieve its transcript in semantic search. It can be restored later."
        maxWidth="max-w-lg"
      >
        {archiveTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[#303030]">
              <span className="font-semibold">{archiveTarget.title}</span>
              {archiveTarget.subjects && ` · ${archiveTarget.subjects.code} — ${archiveTarget.subjects.name}`}
              {` · ${archiveTarget.professor_name}`}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setArchiveTarget(null)}>
                Cancel
              </Button>
              <Button onClick={() => void handleArchive()}>
                <Archive className="w-4 h-4" />
                <span>Archive lecture</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
