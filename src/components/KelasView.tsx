import React, { useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Copy,
  GraduationCap,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  UserCheck,
  BookOpen,
} from 'lucide-react';
import { useApp, type AccountRole, type OrganizationItem } from '../contexts/AppContext';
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
      {/* Header + Switchable Multi-Tenant Role Cards (ala Quizizz / Wayground) */}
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
        </div>
      )}
    </div>
  );
};
