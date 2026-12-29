import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  GraduationCap,
  Info,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Users,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import { useApp, type AccountRole, type OrganizationItem, type RecitationSubmissionItem } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { STRINGS } from '../lib/i18n';

const ROLE_OPTIONS: {
  id: AccountRole;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}[] = [
  { id: 'institusi', icon: Building2, tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
  { id: 'guru', icon: GraduationCap, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { id: 'santri', icon: Users, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { id: 'orangtua', icon: UserCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
];

export const KelasView: React.FC = () => {
  const {
    language,
    activeRole,
    setActiveRole,
    setView,
    xp,
    streakDays,
    placementLevel,
    tadarusLogs,
    tahfidzItems,
    organizations,
    createOrganization,
    myClasses,
    joinedClasses,
    teacherClassMembers,
    createClassroom,
    regenerateClassToken,
    joinClassByToken,
    removeClassMember,
    mySubmissions,
    teacherSubmissions,
    parentSubmissions,
    submitRecitationForReview,
    reviewRecitationSubmission,
    deleteRecitationSubmission,
    showToast,
  } = useApp();

  const t = STRINGS[language];

  // Institution form
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationItem['type']>('pesantren');
  const [orgCity, setOrgCity] = useState('');

  // Teacher classroom form
  const [className, setClassName] = useState('');
  const [classDesc, setClassDesc] = useState('');
  const [targetJilid, setTargetJilid] = useState(1);
  const [selectedOrgId, setSelectedOrgId] = useState('');

  // Santri / Parent join form
  const [tokenInput, setTokenInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [joining, setJoining] = useState(false);

  // Guru review queue state
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'reviewed'>('all');
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [reviewTagInput, setReviewTagInput] = useState<'mumtaz' | 'jayyid' | 'ulang'>('jayyid');
  const [reviewNoteInput, setReviewNoteInput] = useState('');

  // Santri manual recitation submission state
  const [subClassId, setSubClassId] = useState('');
  const [subSurah, setSubSurah] = useState(1);
  const [subAyah, setSubAyah] = useState(1);
  const [subNote, setSubNote] = useState('');
  const [subFeedback, setSubFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const sourceBadge = (source: RecitationSubmissionItem['source']) => {
    if (source === 'nabr') return 'Nabr Live';
    if (source === 'quranlab') return 'Quran Lab';
    return 'Manual';
  };

  const tagStyle = (tag?: RecitationSubmissionItem['reviewTag']) => {
    if (tag === 'mumtaz') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    if (tag === 'ulang') return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
  };

  const tagLabel = (tag?: RecitationSubmissionItem['reviewTag']) => {
    if (tag === 'mumtaz') return 'Mumtaz';
    if (tag === 'ulang') return 'Perlu Ulang';
    return 'Jayyid';
  };

  const handleSaveReview = async (submissionId: string) => {
    await reviewRecitationSubmission(submissionId, reviewTagInput, reviewNoteInput);
    setActiveSubId(null);
    setReviewNoteInput('');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const santriClasses = joinedClasses.filter((m) => m.memberRole === 'santri');
    const chosenClassId = subClassId || santriClasses[0]?.classId || '';
    if (!chosenClassId) {
      setSubFeedback({ ok: false, message: 'Gabung kelas terlebih dahulu menggunakan token undangan.' });
      return;
    }
    const meta = SURAHS.find((s) => s.number === subSurah) ?? SURAHS[0];
    const safeAyah = Math.min(meta.ayahCount, Math.max(1, subAyah));
    const res = await submitRecitationForReview({
      classId: chosenClassId,
      surahNumber: meta.number,
      ayahNumber: safeAyah,
      surahName: meta.name,
      source: 'manual',
      flagCount: 0,
      durationSec: 0,
      studentNote: subNote.trim() || undefined,
    });
    setSubFeedback(res);
    if (res.ok) setSubNote('');
  };

  const filteredTeacherSubs = teacherSubmissions.filter((s) =>
    queueFilter === 'all' ? true : s.status === queueFilter
  );
  const pendingTeacherCount = teacherSubmissions.filter((s) => s.status === 'pending').length;

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    await createOrganization(orgName, orgType, orgCity);
    setOrgName('');
    setOrgCity('');
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    await createClassroom(className, targetJilid, classDesc, selectedOrgId || undefined);
    setClassName('');
    setClassDesc('');
    setTargetJilid(1);
  };

  const handleJoin = async (e: React.FormEvent, role: 'santri' | 'orangtua') => {
    e.preventDefault();
    setJoining(true);
    setJoinFeedback(null);
    const res = await joinClassByToken(tokenInput, role);
    setJoinFeedback(res);
    if (res.ok) setTokenInput('');
    setJoining(false);
  };

  const copyToken = (token: string) => {
    navigator.clipboard?.writeText(token);
    showToast(`Token kelas ${token} disalin.`);
  };

  const pagesRead = tadarusLogs.reduce((acc, l) => acc + l.pagesRead, 0);

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Switchable Multi-Tenant Role Cards */}
      <div className="space-y-4">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">
            Multi-Tenant Workspace
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {t.viewTitles.kelas}
          </h1>
          <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">
            Beralih peran secara instan antara Institusi, Guru/Ustadz, Santri, dan Orang Tua dalam satu ekosistem belajar Al-Qur&apos;an terintegrasi.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLE_OPTIONS.map((r) => {
            const Icon = r.icon;
            const active = activeRole === r.id;
            return (
              <button
                key={r.id}
                onClick={() => setActiveRole(r.id)}
                className={`rounded-2xl border p-4 text-start transition-all flex items-center gap-3 ${
                  active
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:border-[#7BC49A] dark:bg-[#173024] ring-1 ring-[#0F5132]/20'
                    : 'border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] hover:border-[#0F5132]/50'
                }`}
              >
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${r.tint}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {t.roleLabels[r.id]}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {active ? 'Mode Aktif' : 'Pilih mode'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. INSTITUSI DASHBOARD */}
      {activeRole === 'institusi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Lembaga Terdaftar</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                {organizations.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Kelas Aktif</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{myClasses.length}</p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Santri &amp; Wali</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{teacherClassMembers.length}</p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Target Rata-rata</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                Jilid {myClasses.length ? Math.round(myClasses.reduce((a, c) => a + c.targetJilid, 0) / myClasses.length) : 1}
              </p>
            </div>
          </div>

          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Daftarkan Institusi / Pesantren / TPQ
            </h2>
            <form onSubmit={handleCreateOrg} className="grid sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Nama lembaga (mis. TPQ Al-Hidayah)"
                className="sm:col-span-5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value as OrganizationItem['type'])}
                className="sm:col-span-3 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2.5 text-sm"
              >
                <option value="pesantren">Pesantren</option>
                <option value="madrasah">Madrasah / TPQ</option>
                <option value="sekolah">Sekolah Islam</option>
                <option value="komunitas">Komunitas Kajian</option>
              </select>
              <input
                type="text"
                value={orgCity}
                onChange={(e) => setOrgCity(e.target.value)}
                placeholder="Kota"
                className="sm:col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] text-white px-4 py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
              >
                <Plus className="w-4 h-4" />
                <span>Simpan</span>
              </button>
            </form>

            {organizations.length > 0 && (
              <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#1E2823] grid sm:grid-cols-2 gap-3">
                {organizations.map((org) => (
                  <div
                    key={org.orgId}
                    className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-[#F8FAF8] dark:bg-[#17201C] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{org.name}</p>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] capitalize">
                        {org.type}{org.city ? ` · ${org.city}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveRole('guru')}
                      className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap"
                    >
                      Kelola Kelas →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. GURU / USTADZ DASHBOARD (Buka Kelas & Token Undangan) */}
      {activeRole === 'guru' && (
        <div className="space-y-6">
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Buka Kelas Baru &amp; Buat Token Undangan Santri
            </h2>
            <form onSubmit={handleCreateClass} className="grid sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="Nama kelas (mis. Halaqah Tahsin Pagi A)"
                className="sm:col-span-5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <select
                value={targetJilid}
                onChange={(e) => setTargetJilid(Number(e.target.value))}
                className="sm:col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2.5 text-sm"
              >
                {[1, 2, 3, 4, 5, 6].map((j) => (
                  <option key={j} value={j}>Target Jilid {j}</option>
                ))}
              </select>
              <input
                type="text"
                value={classDesc}
                onChange={(e) => setClassDesc(e.target.value)}
                placeholder="Jadwal / catatan singkat"
                className="sm:col-span-3 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] text-white px-4 py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
              >
                <Plus className="w-4 h-4" />
                <span>Buka Kelas</span>
              </button>
              {organizations.length > 0 && (
                <select
                  value={selectedOrgId}
                  onChange={(e) => setSelectedOrgId(e.target.value)}
                  className="sm:col-span-4 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                >
                  <option value="">Tanpa tautan institusi (kelas mandiri)</option>
                  {organizations.map((org) => (
                    <option key={org.orgId} value={org.orgId}>{org.name}</option>
                  ))}
                </select>
              )}
            </form>
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Daftar Kelas Anda ({myClasses.length})
            </h2>
            {myClasses.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#CFD8D1] dark:border-[#2C3A33] p-8 text-center text-sm text-[#5E6E66] dark:text-[#8FA097]">
                Belum ada kelas dibuka. Buat kelas di atas untuk mendapatkan token undangan 6 karakter bagi santri dan orang tua.
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {myClasses.map((cls) => {
                  const members = teacherClassMembers.filter((m) => m.classId === cls.classId);
                  return (
                    <article
                      key={cls.classId}
                      className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                            Target Jilid {cls.targetJilid} · {members.length} anggota
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                            {cls.name}
                          </h3>
                          {cls.description && (
                            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{cls.description}</p>
                          )}
                        </div>
                      </div>

                      {/* Invitation Token Box */}
                      <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <KeyRound className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                          <div>
                            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">Token Undangan</p>
                            <p className="font-mono text-lg font-bold tracking-[0.2em] text-[#0F5132] dark:text-[#8AD1A8]">
                              {cls.inviteToken}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => copyToken(cls.inviteToken)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Salin</span>
                          </button>
                          <button
                            onClick={() => regenerateClassToken(cls.classId)}
                            title="Buat token baru"
                            aria-label="Buat token baru"
                            className="p-1.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Joined Members Roster */}
                      {members.length > 0 && (
                        <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] text-xs">
                          {members.map((m) => (
                            <div key={m.memberId} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-medium text-[#17211C] dark:text-[#EEF2EE]">
                                  {m.displayName} <span className="text-[#5E6E66] font-normal">({m.memberRole})</span>
                                </p>
                                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                                  Jilid {m.currentJilid} · {m.xp} XP · {m.streakDays} hari streak
                                </p>
                              </div>
                              <button
                                onClick={() => removeClassMember(m.memberId)}
                                aria-label="Hapus anggota"
                                className="p-1.5 rounded-lg text-[#5E6E66] hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Guru Recitation Review Queue */}
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    Antrean Koreksi Setoran ({pendingTeacherCount} menunggu)
                  </h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    Tinjau ringkasan setoran santri dari Tadarus &amp; Tahfidz, lalu berikan tag nilai dan catatan.
                  </p>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
                {([
                  { id: 'all', label: 'Semua' },
                  { id: 'pending', label: 'Menunggu' },
                  { id: 'reviewed', label: 'Selesai' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setQueueFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      queueFilter === f.id
                        ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : 'text-[#5E6E66] dark:text-[#8FA097]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#4F5E56] dark:text-[#9FB0A7]">
              <Info className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0 mt-0.5" />
              <span>
                Rekaman audio diputar lokal di perangkat santri. Untuk berbagi berkas audio lintas perangkat ke guru, aktifkan Firebase Storage pada proyek Firebase. Antrean ini menyimpan metadata ayat, sumber mesin, jumlah catatan tajwid, dan evaluasi guru secara realtime.
              </span>
            </div>

            {filteredTeacherSubs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097] py-4 text-center">
                Belum ada setoran pada filter ini.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                {filteredTeacherSubs.map((sub) => {
                  const isEditing = activeSubId === sub.submissionId;
                  return (
                    <div key={sub.submissionId} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                              {sub.studentName}
                            </p>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]">
                              {sourceBadge(sub.source)}
                            </span>
                            {sub.status === 'reviewed' && sub.reviewTag && (
                              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${tagStyle(sub.reviewTag)}`}>
                                {tagLabel(sub.reviewTag)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
                            {sub.className} · <strong>QS. {sub.surahName}:{sub.ayahNumber}</strong> · {sub.dateKey} ·{' '}
                            {sub.flagCount} catatan tajwid{sub.durationSec > 0 ? ` · ${sub.durationSec}d` : ''}
                          </p>
                          {sub.studentNote && (
                            <p className="text-xs italic text-[#5E6E66] dark:text-[#8FA097]">
                              Santri: &ldquo;{sub.studentNote}&rdquo;
                            </p>
                          )}
                          {sub.status === 'reviewed' && sub.teacherNote && !isEditing && (
                            <p className="text-xs text-[#0F5132] dark:text-[#8AD1A8]">
                              Catatan Guru: {sub.teacherNote}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => {
                              if (isEditing) {
                                setActiveSubId(null);
                              } else {
                                setActiveSubId(sub.submissionId);
                                setReviewTagInput(sub.reviewTag || 'jayyid');
                                setReviewNoteInput(sub.teacherNote || '');
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                          >
                            {isEditing ? 'Tutup' : sub.status === 'reviewed' ? 'Edit Nilai' : 'Beri Nilai'}
                          </button>
                          <button
                            onClick={() => deleteRecitationSubmission(sub.submissionId)}
                            aria-label="Hapus setoran"
                            className="p-1.5 rounded-xl text-[#5E6E66] hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3.5 space-y-3">
                          <div className="flex flex-wrap gap-2">
                            {([
                              { id: 'mumtaz', label: 'Mumtaz' },
                              { id: 'jayyid', label: 'Jayyid' },
                              { id: 'ulang', label: 'Perlu Ulang' },
                            ] as const).map((tg) => (
                              <button
                                key={tg.id}
                                type="button"
                                onClick={() => setReviewTagInput(tg.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                  reviewTagInput === tg.id
                                    ? 'border-[#0F5132] bg-[#0F5132] text-white'
                                    : 'border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210]'
                                }`}
                              >
                                {tg.label}
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={reviewNoteInput}
                            onChange={(e) => setReviewNoteInput(e.target.value)}
                            placeholder="Tulis catatan koreksi makhraj, mad, atau penguatan hafalan..."
                            className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-3 py-2 text-xs"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleSaveReview(sub.submissionId)}
                              className="px-4 py-1.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                            >
                              Simpan Koreksi
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. SANTRI DASHBOARD (Gabung Kelas pakai Token + Ta'lim Level) */}
      {activeRole === 'santri' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-6 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Gabung Kelas dengan Token Undangan
            </h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">
              Masukkan 6 karakter token dari guru atau ustadz Anda agar progres belajar terhubung langsung ke kelas.
            </p>
            <form onSubmit={(e) => handleJoin(e, 'santri')} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder="MIS. IQ7K3M"
                className="flex-1 min-w-0 font-mono uppercase tracking-[0.2em] rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={joining || tokenInput.trim().length !== 6}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-50"
              >
                Gabung
              </button>
            </form>
            {joinFeedback && (
              <p
                className={`text-xs rounded-xl px-3 py-2 ${
                  joinFeedback.ok
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {joinFeedback.message}
              </p>
            )}

            <div className="pt-3 border-t border-[#ECEFEC] dark:border-[#1E2823] space-y-2">
              <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                Kelas yang Diikuti ({joinedClasses.filter((m) => m.memberRole === 'santri').length})
              </p>
              {joinedClasses.filter((m) => m.memberRole === 'santri').map((m) => (
                <div
                  key={m.memberId}
                  className="rounded-xl bg-[#F8FAF8] dark:bg-[#17201C] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">{m.className}</p>
                    <p className="text-[#5E6E66] dark:text-[#8FA097] font-mono">Token: {m.inviteToken}</p>
                  </div>
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Level Ta&apos;lim &amp; Ringkasan Belajar
            </h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-4">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Level Penempatan</p>
                <p className="font-mono text-xl font-semibold text-[#0F5132] dark:text-[#7BC49A] mt-1">
                  {placementLevel ? `Jilid ${placementLevel}` : 'Belum tes'}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-4">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">Total XP</p>
                <p className="font-mono text-xl font-semibold mt-1 tabular-nums">{xp}</p>
              </div>
            </div>
            <button
              onClick={() => setView('talim')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5132] text-white py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
            >
              <BookOpen className="w-4 h-4" />
              <span>{placementLevel ? `Lanjutkan Ta'lim Jilid ${placementLevel}` : "Ikuti Pre-Test Penempatan Ta'lim"}</span>
            </button>
          </section>

          {/* Santri Manual Submission & History */}
          <section className="lg:col-span-12 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleManualSubmit} className="lg:col-span-5 space-y-3">
                <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Kirim Setoran ke Guru
                </h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  Catat ayat yang sudah dibaca atau kirim langsung dari menu Tadarus / Tahfidz agar ringkasan mesin ikut terkirim.
                </p>
                {joinedClasses.filter((m) => m.memberRole === 'santri').length > 0 && (
                  <select
                    value={subClassId || joinedClasses.filter((m) => m.memberRole === 'santri')[0]?.classId || ''}
                    onChange={(e) => setSubClassId(e.target.value)}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                  >
                    {joinedClasses
                      .filter((m) => m.memberRole === 'santri')
                      .map((m) => (
                        <option key={m.classId} value={m.classId}>{m.className}</option>
                      ))}
                  </select>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={subSurah}
                    onChange={(e) => setSubSurah(Number(e.target.value))}
                    className="col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>{s.number}. {s.name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={286}
                    value={subAyah}
                    onChange={(e) => setSubAyah(Number(e.target.value))}
                    className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs font-mono tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={subNote}
                  onChange={(e) => setSubNote(e.target.value)}
                  placeholder="Catatan singkat untuk guru (opsional)"
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Kirim Setoran</span>
                </button>
                {subFeedback && (
                  <p className={`text-xs ${subFeedback.ok ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-rose-600 dark:text-rose-400'}`}>
                    {subFeedback.message}
                  </p>
                )}
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Riwayat Setoran ke Guru ({mySubmissions.length})
                </h3>
                {mySubmissions.length === 0 ? (
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                    Belum ada setoran yang dikirim ke guru.
                  </p>
                ) : (
                  <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] max-h-[300px] overflow-y-auto">
                    {mySubmissions.map((sub) => (
                      <div key={sub.submissionId} className="py-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                            QS. {sub.surahName}:{sub.ayahNumber}{' '}
                            <span className="font-normal text-[#5E6E66] dark:text-[#8FA097]">· {sub.className}</span>
                          </p>
                          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                            {sub.dateKey} · {sourceBadge(sub.source)} · {sub.flagCount} catatan tajwid
                          </p>
                          {sub.teacherNote && (
                            <p className="text-[11px] text-[#0F5132] dark:text-[#8AD1A8]">
                              Guru: {sub.teacherNote}
                            </p>
                          )}
                        </div>
                        {sub.status === 'reviewed' && sub.reviewTag ? (
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${tagStyle(sub.reviewTag)}`}>
                            {tagLabel(sub.reviewTag)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                            <Clock className="w-3 h-3" />
                            Menunggu
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 4. ORANG TUA DASHBOARD (Pantau Progres Anak) */}
      {activeRole === 'orangtua' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-5 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Hubungkan Kelas Anak
            </h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">
              Masukkan token kelas dari guru/ustadz untuk memantau kegiatan belajar dan kehadiran santri.
            </p>
            <form onSubmit={(e) => handleJoin(e, 'orangtua')} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder="MIS. IQ7K3M"
                className="flex-1 min-w-0 font-mono uppercase tracking-[0.2em] rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={joining || tokenInput.trim().length !== 6}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-50"
              >
                Tautkan
              </button>
            </form>
            {joinFeedback && (
              <p
                className={`text-xs rounded-xl px-3 py-2 ${
                  joinFeedback.ok
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {joinFeedback.message}
              </p>
            )}
          </section>

          <section className="lg:col-span-7 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              Laporan Perkembangan Belajar
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">Level Ta&apos;lim</p>
                <p className="font-mono text-lg font-semibold mt-1">Jilid {placementLevel ?? 1}</p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">Streak</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">{streakDays} hr</p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">Tadarus</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">{pagesRead.toFixed(1)} hlm</p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">Hafalan</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">{tahfidzItems.length} ayat</p>
              </div>
            </div>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
              Kelas terhubung: {joinedClasses.filter((m) => m.memberRole === 'orangtua').length} kelas.
            </p>
          </section>

          {/* Parent View: Child Recitation History Feed */}
          <section className="lg:col-span-12 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  Riwayat Bacaan &amp; Setoran Anak ({parentSubmissions.length})
                </h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                  Menampilkan setoran ayat, ringkasan tajwid, dan catatan guru dari kelas yang terhubung (tanpa data email pribadi).
                </p>
              </div>
            </div>
            {joinedClasses.filter((m) => m.memberRole === 'orangtua').length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                Tautkan token kelas anak di atas untuk memantau riwayat setoran secara langsung.
              </p>
            ) : parentSubmissions.length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                Belum ada riwayat setoran tercatat di kelas yang terhubung.
              </p>
            ) : (
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                {parentSubmissions.map((sub) => (
                  <div key={sub.submissionId} className="py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                          {sub.studentName}
                        </p>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]">
                          {sourceBadge(sub.source)}
                        </span>
                      </div>
                      <p className="text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
                        {sub.dateKey} · {sub.className} · <strong>QS. {sub.surahName}:{sub.ayahNumber}</strong> · {sub.flagCount} catatan tajwid
                      </p>
                      {sub.teacherNote && (
                        <p className="text-[#0F5132] dark:text-[#8AD1A8]">
                          Catatan Guru: {sub.teacherNote}
                        </p>
                      )}
                    </div>
                    {sub.status === 'reviewed' && sub.reviewTag ? (
                      <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${tagStyle(sub.reviewTag)}`}>
                        {tagLabel(sub.reviewTag)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        Menunggu koreksi guru
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
