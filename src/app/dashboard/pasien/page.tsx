'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { useAuth } from '@/lib/auth-context';
import { Appointment, Doctor, Department } from '@/types/database';
import { formatDateIndo, formatRupiah, getStatusBadge } from '@/lib/utils';
import {
  bookAppointmentSupabase,
  checkDoctorQuotaSupabase,
  fetchDepartments,
  fetchDoctors,
  fetchPatientAppointments,
  getTodayWIB,
  updateAppointmentStatusSupabase,
} from '@/lib/supabase-clinic-service';
import {
  Activity,
  Calendar,
  Clock,
  FileText,
  Sparkles,
  Ticket,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

export default function PatientDashboard() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isBooking, setIsBooking] = useState(false);

  // Booking form state
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [today, setToday] = useState('');
  const [complaint, setComplaint] = useState('');
  const [quotaInfo, setQuotaInfo] = useState<{
    booked: number;
    quota: number;
    isFull: boolean;
    remaining: number;
  } | null>(null);

  // Load departments, doctors, and patient appointments from Supabase
  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const todayWIB = getTodayWIB();
      setToday(todayWIB);
      setSelectedDate(todayWIB);

      const [depts, docs, appts] = await Promise.all([
        fetchDepartments(),
        fetchDoctors(),
        fetchPatientAppointments(user.id),
      ]);
      setDepartments(depts);
      setDoctors(docs);
      setAppointments(appts);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat data.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Check quota whenever doctor/date changes
  useEffect(() => {
    if (!selectedDoctorId || !selectedDate) {
      setQuotaInfo(null);
      return;
    }
    let cancelled = false;
    checkDoctorQuotaSupabase(selectedDoctorId, selectedDate)
      .then((info) => { if (!cancelled) setQuotaInfo(info); })
      .catch(() => setQuotaInfo(null));
    return () => { cancelled = true; };
  }, [selectedDoctorId, selectedDate]);

  // Find active appointment for today or upcoming
  const activeAppointment = appointments.find(
    (a) => a.status === 'menunggu' || a.status === 'check_in' || a.status === 'diperiksa'
  );

  const availableDoctors = selectedDeptId
    ? doctors.filter((d) => d.department_id === selectedDeptId)
    : doctors;

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctorId || !selectedDate || !user) {
      toast.error('Harap pilih poliklinik, dokter, dan tanggal kunjungan.');
      return;
    }

    const selectedDoctor = doctors.find((d) => d.id === selectedDoctorId);
    const deptCode = selectedDoctor?.department?.code || 'POL';

    setIsBooking(true);
    const res = await bookAppointmentSupabase({
      patientId: user.id,
      patientName: user.full_name || 'Pasien',
      patientNik: user.nik,
      patientPhone: user.phone,
      doctorId: selectedDoctorId,
      date: selectedDate,
      complaint: complaint || 'Pemeriksaan rutin',
      deptCode,
    });
    setIsBooking(false);

    if (res.success && res.appointment) {
      toast.success(`Berhasil! Nomor antrean Anda: ${res.appointment.queue_code}`);
      setComplaint('');
      // Refresh appointments list
      void loadData();
    } else {
      toast.error(res.error || 'Gagal mendaftar');
    }
  };

  const handleCancelAppointment = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin membatalkan antrean ini?')) return;
    try {
      await updateAppointmentStatusSupabase(id, 'batal');
      toast.info('Antrean telah dibatalkan');
      void loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal membatalkan antrean.');
    }
  };

  if (isLoading) {
    return (
      <DashboardLayout requiredRole="pasien">
        <div className="flex items-center justify-center h-64">
          <div className="text-center space-y-2">
            <div className="h-8 w-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Memuat data dari Supabase...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout requiredRole="pasien">
      <div className="space-y-8">
        {/* Top Welcome Banner */}
        <div className="rounded-2xl bg-gradient-to-r from-white via-white to-blue-50/80 border border-blue-200/80 p-6 sm:p-8 shadow-xs relative overflow-hidden">
          <div className="relative z-10 max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 border border-blue-200">
              <Sparkles className="h-3.5 w-3.5" /> Portal Pasien Terintegrasi
            </span>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              Halo, {user?.full_name || 'Bapak/Ibu Pasien'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Pantau tiket antrean aktif Anda hari ini atau lakukan pendaftaran kunjungan dokter untuk jadwal mendatang dengan verifikasi kuota otomatis.
            </p>
          </div>
        </div>

        {/* ACTIVE E-TICKET CARD */}
        {activeAppointment ? (
          <div className="rounded-2xl bg-white border border-blue-300 border-t-4 border-t-blue-600 shadow-sm p-6 sm:p-8 relative overflow-hidden">
            <div className="inline-flex sm:absolute sm:top-0 sm:right-0 bg-blue-600 text-white text-[11px] font-bold px-4 py-1.5 rounded-full sm:rounded-none sm:rounded-bl-2xl uppercase tracking-wider items-center gap-1.5 mb-4 sm:mb-0">
              <Ticket className="h-3.5 w-3.5" />
              <span>E-Tiket Antrean Aktif</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Queue Big Code */}
              <div className="lg:col-span-5 text-center lg:text-left border-b lg:border-b-0 lg:border-r border-slate-200 pb-6 lg:pb-0 lg:pr-6">
                <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
                  Nomor Antrean Anda
                </p>
                <p className="text-5xl sm:text-6xl font-extrabold font-mono text-blue-600 tracking-tight my-2">
                  {activeAppointment.queue_code}
                </p>

                {(() => {
                  const badge = getStatusBadge(activeAppointment.status);
                  return (
                    <div
                      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full border text-xs font-semibold mt-1 ${badge.badgeClass}`}
                    >
                      <span className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
                      <span>{badge.label}</span>
                    </div>
                  );
                })()}

                <div className="mt-4 flex items-center justify-center lg:justify-start gap-2 text-xs text-slate-500">
                  <Calendar className="h-4 w-4 text-blue-600" />
                  <span>{formatDateIndo(activeAppointment.appointment_date)}</span>
                </div>
              </div>

              {/* Doctor and Clinic details */}
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Dokter Spesialis</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {activeAppointment.doctor?.title || 'Dokter'}
                    </p>
                    <p className="text-blue-600 font-medium">
                      {activeAppointment.doctor?.specialization}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Ruang &amp; Meja</p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {activeAppointment.doctor?.room_number || 'Ruang 101'}
                    </p>
                    <p className="text-slate-500">Gedung Poliklinik Lantai 1</p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700">
                  <p className="font-bold flex items-center gap-1.5 text-blue-700">
                    <Clock className="h-4 w-4" /> Petunjuk Kedatangan:
                  </p>
                  <p className="mt-1 text-slate-600">
                    Setibanya di klinik, harap menuju <strong>Meja Resepsionis / Front Office</strong> untuk konfirmasi kedatangan (Check-in). Setelah itu, silakan menunggu di ruang tunggu sesuai nomor antrean.
                  </p>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    onClick={() => handleCancelAppointment(activeAppointment.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <XCircle className="h-4 w-4" />
                    <span>Batalkan Antrean</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs text-center space-y-2">
            <Ticket className="h-10 w-10 text-blue-400 mx-auto" />
            <h3 className="font-bold text-sm text-slate-800">Tidak Ada Antrean Aktif Hari Ini</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Anda belum memiliki janji temu yang aktif. Gunakan formulir di bawah ini untuk membuat janji temu baru.
            </p>
          </div>
        )}

        {/* BOOKING SECTION */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Booking Form Card */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-5 w-5 text-blue-600" />
                <span>Pendaftaran Kunjungan Poliklinik Baru</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Pilih poliklinik tujuan dan jadwal dokter. Sistem akan memeriksa sisa kuota secara otomatis.
              </p>
            </div>

            <form onSubmit={handleBook} className="space-y-4">
              {/* Poliklinik */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Pilih Poliklinik *
                </label>
                <select
                  value={selectedDeptId}
                  onChange={(e) => {
                    setSelectedDeptId(e.target.value);
                    const docs = doctors.filter((d) => d.department_id === e.target.value);
                    setSelectedDoctorId(docs[0]?.id || '');
                  }}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                >
                  <option value="">-- Pilih Poliklinik --</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Dokter */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Pilih Dokter Spesialis *
                </label>
                <select
                  value={selectedDoctorId}
                  onChange={(e) => setSelectedDoctorId(e.target.value)}
                  required
                  disabled={!selectedDeptId}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-100"
                >
                  <option value="">-- Pilih Dokter --</option>
                  {availableDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title} - {doc.specialization} ({formatRupiah(doc.consultation_fee)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tanggal */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Tanggal Kunjungan *
                </label>
                <input
                  type="date"
                  min={today}
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              {/* Kuota Check Display */}
              {quotaInfo && (
                <div
                  className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
                    quotaInfo.isFull
                      ? 'bg-rose-50 border-rose-200 text-rose-800'
                      : 'bg-blue-50 border-blue-200 text-blue-800 font-medium'
                  }`}
                >
                  <span>Ketersediaan Kuota Dokter:</span>
                  <span className="font-bold">
                    {quotaInfo.isFull
                      ? `Penuh (${quotaInfo.booked}/${quotaInfo.quota})`
                      : `Tersedia ${quotaInfo.remaining} dari ${quotaInfo.quota} Pasien`}
                  </span>
                </div>
              )}

              {/* Keluhan */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1">
                  Keluhan Pasien (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={complaint}
                  onChange={(e) => setComplaint(e.target.value)}
                  placeholder="Ceritakan keluhan singkat yang dirasakan..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>

              <button
                type="submit"
                disabled={quotaInfo?.isFull || !selectedDoctorId || isBooking}
                className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-semibold py-3 text-xs shadow-sm shadow-blue-600/20 transition-all cursor-pointer"
              >
                {isBooking
                  ? 'Mendaftarkan...'
                  : quotaInfo?.isFull
                  ? 'Kuota Penuh - Pilih Jadwal Lain'
                  : 'Daftar Kunjungan & Ambil Tiket'}
              </button>
            </form>
          </div>

          {/* Quick Doctor Details Preview */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                Informasi Pasien Terdaftar
              </h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Nama Lengkap:</span>
                  <span className="font-bold text-slate-800">{user?.full_name}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">NIK KTP:</span>
                  <span className="font-mono text-slate-800">{user?.nik || '-'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Nomor Telepon:</span>
                  <span className="font-mono text-slate-800">{user?.phone || '-'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Golongan Darah:</span>
                  <span className="font-bold text-blue-700">{user?.blood_type || 'O+'}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-100">
                  <span className="text-slate-500">Riwayat Alergi:</span>
                  <span className="text-rose-600 font-semibold">{user?.allergies || 'Tidak ada'}</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-6 text-xs text-slate-700 space-y-2">
              <p className="font-bold flex items-center gap-2 text-blue-700">
                <Activity className="h-4 w-4" /> Alur Pelayanan Klinik:
              </p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 text-xs">
                <li>Lakukan pendaftaran online melalui form ini.</li>
                <li>Dapatkan nomor antrean unik poliklinik.</li>
                <li>Lakukan Check-in di Front Office saat tiba.</li>
                <li>Tunggu panggilan dokter di ruang tunggu.</li>
                <li>Pemeriksaan &amp; rekam medis digital selesai.</li>
              </ol>
            </div>

            {/* Riwayat antrean terakhir */}
            {appointments.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
                <h3 className="font-bold text-xs text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-blue-600" /> Riwayat Antrean Terakhir
                </h3>
                {appointments.slice(0, 3).map((apt) => {
                  const badge = getStatusBadge(apt.status);
                  return (
                    <div key={apt.id} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-50 last:border-0">
                      <div>
                        <span className="font-mono font-bold text-blue-700">{apt.queue_code}</span>
                        <span className="text-slate-500 ml-2">{formatDateIndo(apt.appointment_date)}</span>
                      </div>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badge.badgeClass}`}>
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
