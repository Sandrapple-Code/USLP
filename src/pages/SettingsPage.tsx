import React, { useRef, useState } from 'react';
import { Image as ImageIcon, RotateCcw, Save, Shield, Trash2, Upload } from 'lucide-react';
import { useAcademic } from '../context/AcademicContext';
import {
  Button,
  Card,
  InputField,
  MitLogo,
  PageHeader,
  SelectField,
} from '../components/ui/Primitives';

export function SettingsPage() {
  const {
    role,
    profile,
    customLogoUrl,
    setCustomLogoUrl,
    reduceMotion,
    setReduceMotion,
    emailAlerts,
    setEmailAlerts,
    attendanceAlerts,
    setAttendanceAlerts,
    systemConfig,
    updateSystemConfig,
    resetDemoData,
    showToast,
  } = useAcademic();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [academicYear, setAcademicYear] = useState(systemConfig.academicYear);
  const [activeTerm, setActiveTerm] = useState(systemConfig.activeTerm);
  const [minAttendancePct, setMinAttendancePct] = useState(String(systemConfig.minAttendancePct));
  const [allowPyq, setAllowPyq] = useState(systemConfig.allowStudentPyqDownload);
  const [autoApproveLec, setAutoApproveLec] = useState(systemConfig.autoApproveFacultyLectures);

  const handleLogoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file (PNG, SVG, JPG, or WebP).', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomLogoUrl(reader.result);
        showToast('Official MIT Manipal logo applied with original proportions.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAdminSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSystemConfig({
      academicYear: academicYear.trim() || '2026–27',
      activeTerm,
      minAttendancePct: Math.min(90, Math.max(60, Number(minAttendancePct) || 75)),
      allowStudentPyqDownload: allowPyq,
      autoApproveFacultyLectures: autoApproveLec,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your MIT Manipal profile preferences, institutional logo branding, and accessibility controls"
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Profile Summary & Logo Upload */}
        <div className="xl:col-span-6 space-y-6">
          <Card className="p-6">
            <h2 className="text-base font-bold text-[#2B2B2B] mb-4">Active Academic Profile</h2>
            <div className="flex items-center gap-4 pb-5 border-b border-[#E8DFCF]">
              <div className="w-14 h-14 rounded-2xl bg-[#E78733] text-[#1D1916] font-[Montserrat] font-bold text-lg flex items-center justify-center shrink-0">
                {profile.initials}
              </div>
              <div className="min-w-0">
                <div className="text-base font-bold text-[#2B2B2B]">{profile.name}</div>
                <div className="text-xs text-[#6B6358] mt-0.5">{profile.subtitle}</div>
                <div className="text-xs text-[#6B6358] mt-0.5">{profile.email}</div>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[#6B6358]">Identifier</span>
                <div className="font-semibold text-[#2B2B2B] mt-0.5 tabular-nums">
                  {profile.idNumber}
                </div>
              </div>
              <div>
                <span className="text-[#6B6358]">Department</span>
                <div className="font-semibold text-[#2B2B2B] mt-0.5">{profile.department}</div>
              </div>
            </div>
          </Card>

          {/* Official MIT Manipal Logo Upload (preserves exact colours & proportions) */}
          <Card className="p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#2B2B2B] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#C96B25]" />
                  <span>MIT Manipal Institutional Logo</span>
                </h2>
                <p className="text-xs text-[#6B6358] mt-1">
                  The official Manipal Academy of Higher Education logo is embedded in its original
                  colours and aspect ratio. You can optionally upload a different departmental mark
                  below.
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FDF9F2] border border-[#E8DFCF] p-5 flex items-center justify-between gap-4">
              <MitLogo collapsed={false} />
              <span className="text-xs font-medium text-[#6B6358]">
                {customLogoUrl ? 'Custom override active' : 'Official MAHE logo active'}
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleLogoFile}
              className="hidden"
              aria-label="Upload official MIT Manipal logo image"
            />
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-4 h-4" />
                <span>Upload Logo File</span>
              </Button>
              {customLogoUrl && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCustomLogoUrl(null);
                    showToast('Restored default institutional emblem.', 'neutral');
                  }}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Remove Custom Logo</span>
                </Button>
              )}
            </div>
          </Card>
        </div>

        {/* Accessibility, Alerts & Role-Scoped Admin System Settings */}
        <div className="xl:col-span-6 space-y-6">
          <Card className="p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-[#2B2B2B]">Notifications & Accessibility</h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                Light theme is locked to MIT Manipal’s warm-beige institutional palette.
              </p>
            </div>

            <div className="divide-y divide-[#E8DFCF]">
              <ToggleRow
                id="toggle-reduced-motion"
                title="Reduce Motion"
                description="Disable card hover lifts and transitions in addition to your OS reduced-motion setting."
                checked={reduceMotion}
                onChange={setReduceMotion}
              />
              <ToggleRow
                id="toggle-attendance-alerts"
                title="Attendance Compliance Alerts"
                description={`Warn immediately when any subject approaches ${systemConfig.minAttendancePct}% minimum attendance.`}
                checked={attendanceAlerts}
                onChange={setAttendanceAlerts}
              />
              <ToggleRow
                id="toggle-email-alerts"
                title="MAHE Email Digests"
                description="Receive LMS assignment deadline reminders and Impartus upload summaries."
                checked={emailAlerts}
                onChange={setEmailAlerts}
              />
            </div>
          </Card>

          {role === 'admin' && (
            <Card className="p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#C96B25]" />
                <h2 className="text-base font-bold text-[#2B2B2B]">
                  Institutional System Configuration
                </h2>
              </div>
              <form onSubmit={handleSaveAdminSettings} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <InputField
                    id="sys-year"
                    label="Academic Year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                  />
                  <SelectField
                    id="sys-term"
                    label="Active Semester Term"
                    value={activeTerm}
                    onChange={(e) => setActiveTerm(e.target.value)}
                  >
                    <option value="Odd Semester (Aug – Dec)">Odd Semester (Aug – Dec)</option>
                    <option value="Even Semester (Jan – May)">Even Semester (Jan – May)</option>
                    <option value="Summer Make-Up Term">Summer Make-Up Term</option>
                  </SelectField>
                </div>
                <InputField
                  id="sys-min-att"
                  label="Minimum Attendance Threshold (%)"
                  type="number"
                  min={60}
                  max={90}
                  value={minAttendancePct}
                  onChange={(e) => setMinAttendancePct(e.target.value)}
                />
                <div className="divide-y divide-[#E8DFCF] border-t border-[#E8DFCF]">
                  <ToggleRow
                    id="sys-pyq-dl"
                    title="Allow Student PYQ Downloads"
                    description="Enable direct formatted downloads across approved question papers."
                    checked={allowPyq}
                    onChange={setAllowPyq}
                  />
                  <ToggleRow
                    id="sys-auto-lec"
                    title="Auto-Approve Faculty Impartus Uploads"
                    description="Publish faculty lecture recordings immediately without moderation queue."
                    checked={autoApproveLec}
                    onChange={setAutoApproveLec}
                  />
                </div>
                <div className="pt-2 flex justify-end">
                  <Button type="submit">
                    <Save className="w-4 h-4" />
                    <span>Save Institutional Policy</span>
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-[#2B2B2B]">Reset Local Preview State</h2>
              <p className="text-xs text-[#6B6358] mt-0.5">
                Restore the original MIT Manipal CSE 5th Semester mock dataset across all roles.
              </p>
            </div>
            <Button variant="secondary" onClick={resetDemoData}>
              <RotateCcw className="w-4 h-4" />
              <span>Reset Demo Data</span>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  id,
  title,
  description,
  checked,
  onChange,
}: {
  id: string;
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="py-4 first:pt-1 last:pb-0 flex items-center justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer pr-2">
        <div className="text-sm font-semibold text-[#2B2B2B]">{title}</div>
        <div className="text-xs text-[#6B6358] mt-0.5 leading-relaxed">{description}</div>
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          checked ? 'bg-[#E78733]' : 'bg-[#D9CCB8]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full bg-[#FFFCF7] shadow-xs transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
