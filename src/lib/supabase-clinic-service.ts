/**
 * supabase-clinic-service.ts
 * Semua query Supabase untuk fitur klinik — pengganti ClinicService (localStorage).
 */

import { createClient } from '@/lib/supabase/client';
import {
  Appointment,
  AppointmentStatus,
  Department,
  Doctor,
  MedicalRecord,
  Profile,
} from '@/types/database';

/** Tanggal hari ini format YYYY-MM-DD dalam zona waktu WIB (Asia/Jakarta) */
export function getTodayWIB(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
}

// ---------------------------------------------------------------------------
// DEPARTMENTS
// ---------------------------------------------------------------------------

export async function fetchDepartments(): Promise<Department[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('departments')
    .select('*')
    .eq('is_active', true)
    .order('name');

  if (error) throw new Error(`Gagal memuat data poli: ${error.message}`);
  return (data || []) as Department[];
}

// ---------------------------------------------------------------------------
// DOCTORS
// ---------------------------------------------------------------------------

export async function fetchDoctors(departmentId?: string): Promise<Doctor[]> {
  const supabase = createClient();
  let query = supabase
    .from('doctors')
    .select('*, department:departments(*)')
    .eq('is_active', true)
    .order('name');

  if (departmentId) {
    query = query.eq('department_id', departmentId);
  }

  const { data, error } = await query;
  if (error) throw new Error(`Gagal memuat data dokter: ${error.message}`);
  return (data || []) as Doctor[];
}

export async function findDoctorByUserId(userId: string): Promise<Doctor | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('doctors')
    .select('*, department:departments(*)')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw new Error(`Gagal mencari dokter: ${error.message}`);
  return (data as Doctor | null) ?? null;
}

/** Fallback: ambil dokter pertama (untuk mode demo saat user_id = NULL di DB) */
export async function fetchFirstDoctor(): Promise<Doctor | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('doctors')
    .select('*, department:departments(*)')
    .eq('is_active', true)
    .order('name')
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Gagal memuat dokter: ${error.message}`);
  return (data as Doctor | null) ?? null;
}

// ---------------------------------------------------------------------------
// QUEUE NUMBER
// ---------------------------------------------------------------------------

export async function getNextQueueNumber(
  doctorId: string,
  date: string,
  deptCode: string
): Promise<{ queueNumber: number; queueCode: string }> {
  const supabase = createClient();
  const { count, error } = await supabase
    .from('appointments')
    .select('*', { count: 'exact', head: true })
    .eq('doctor_id', doctorId)
    .eq('appointment_date', date)
    .neq('status', 'batal');

  if (error) throw new Error(`Gagal menghitung antrean: ${error.message}`);
  const queueNumber = (count ?? 0) + 1;
  const queueCode = `${deptCode}-${String(queueNumber).padStart(3, '0')}`;
  return { queueNumber, queueCode };
}

/** Periksa ketersediaan kuota dokter untuk tanggal tertentu */
export async function checkDoctorQuotaSupabase(
  doctorId: string,
  date: string
): Promise<{ booked: number; quota: number; isFull: boolean; remaining: number }> {
  const supabase = createClient();

  // Ambil kuota dari jadwal dokter pada hari tersebut
  const dayOfWeek = new Date(date).getDay(); // 0 = Minggu
  const isoDow = dayOfWeek === 0 ? 7 : dayOfWeek; // 1=Senin … 7=Minggu

  const [quotaResult, bookedResult] = await Promise.all([
    supabase
      .from('schedules')
      .select('quota_per_day')
      .eq('doctor_id', doctorId)
      .eq('day_of_week', isoDow)
      .eq('is_active', true)
      .maybeSingle(),
    supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('doctor_id', doctorId)
      .eq('appointment_date', date)
      .neq('status', 'batal'),
  ]);

  const quota: number = (quotaResult.data as { quota_per_day?: number } | null)?.quota_per_day ?? 20;
  const booked = bookedResult.count ?? 0;
  return {
    booked,
    quota,
    isFull: booked >= quota,
    remaining: Math.max(0, quota - booked),
  };
}

// ---------------------------------------------------------------------------
// APPOINTMENTS
// ---------------------------------------------------------------------------

export async function bookAppointmentSupabase(params: {
  patientId: string;
  patientName: string;
  patientNik?: string | null;
  patientPhone?: string | null;
  doctorId: string;
  date: string;
  complaint?: string;
  deptCode: string;
  isWalkIn?: boolean;
}): Promise<{ success: boolean; appointment?: Appointment; error?: string }> {
  try {
    const { queueNumber, queueCode } = await getNextQueueNumber(
      params.doctorId,
      params.date,
      params.deptCode
    );

    const supabase = createClient();
    const { data, error } = await supabase
      .from('appointments')
      .insert({
        patient_id: params.patientId,
        patient_name: params.patientName,
        patient_nik: params.patientNik ?? null,
        patient_phone: params.patientPhone ?? null,
        doctor_id: params.doctorId,
        appointment_date: params.date,
        queue_number: queueNumber,
        queue_code: queueCode,
        status: params.isWalkIn ? 'check_in' : 'menunggu',
        complaint: params.complaint || 'Pemeriksaan rutin / keluhan umum',
        is_walk_in: Boolean(params.isWalkIn),
        check_in_time: params.isWalkIn ? new Date().toISOString() : null,
      })
      .select('*')
      .single();

    if (error) return { success: false, error: `Gagal mendaftar: ${error.message}` };
    return { success: true, appointment: data as Appointment };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Terjadi kesalahan tidak terduga.';
    return { success: false, error: msg };
  }
}

export async function fetchPatientAppointments(patientId: string): Promise<Appointment[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('appointments')
    .select('*, doctor:doctors(*, department:departments(*))')
    .eq('patient_id', patientId)
    .order('appointment_date', { ascending: false })
    .order('queue_number', { ascending: true });

  if (error) throw new Error(`Gagal memuat riwayat antrean: ${error.message}`);
  return (data || []) as Appointment[];
}

export async function fetchDoctorTodayAppointments(
  doctorId: string,
  date: string
): Promise<Appointment[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('appointments')
    .select('*, patient:profiles(*)')
    .eq('doctor_id', doctorId)
    .eq('appointment_date', date)
    .order('queue_number');

  if (error) throw new Error(`Gagal memuat antrean pasien: ${error.message}`);
  return (data || []) as Appointment[];
}

export async function fetchAllTodayAppointments(date: string): Promise<{
  appointments: Appointment[];
  doctors: Doctor[];
}> {
  const supabase = createClient();
  const [apptResult, docResult] = await Promise.all([
    supabase
      .from('appointments')
      .select('*')
      .eq('appointment_date', date)
      .order('queue_number'),
    supabase.from('doctors').select('*, department:departments(*)'),
  ]);

  if (apptResult.error) throw new Error(`Gagal memuat antrean: ${apptResult.error.message}`);
  if (docResult.error) throw new Error(`Gagal memuat dokter: ${docResult.error.message}`);

  const appointments = (apptResult.data || []) as Appointment[];
  const doctors = (docResult.data || []) as Doctor[];

  const patientIds = [...new Set(appointments.flatMap((a) => (a.patient_id ? [a.patient_id] : [])))];
  const appointmentIds = appointments.map((a) => a.id);

  const [profilesResult, recordsResult] = await Promise.all([
    patientIds.length
      ? supabase.from('profiles').select('*').in('id', patientIds)
      : Promise.resolve({ data: [] as Profile[], error: null }),
    appointmentIds.length
      ? supabase.from('medical_records').select('*').in('appointment_id', appointmentIds)
      : Promise.resolve({ data: [] as MedicalRecord[], error: null }),
  ]);

  if (profilesResult.error) throw new Error(`Gagal memuat profil: ${profilesResult.error.message}`);
  if (recordsResult.error) throw new Error(`Gagal memuat rekam medis: ${recordsResult.error.message}`);

  const profiles = (profilesResult.data || []) as Profile[];
  const records = (recordsResult.data || []) as MedicalRecord[];

  return {
    doctors,
    appointments: appointments.map((a) => ({
      ...a,
      doctor: doctors.find((d) => d.id === a.doctor_id),
      patient: profiles.find((p) => p.id === a.patient_id),
      medical_record: records.find((r) => r.appointment_id === a.id),
    })),
  };
}

export async function updateAppointmentStatusSupabase(
  id: string,
  status: AppointmentStatus
): Promise<Appointment | null> {
  const supabase = createClient();
  const nowIso = new Date().toISOString();
  const updates: Record<string, string> = { status, updated_at: nowIso };

  if (status === 'check_in') updates.check_in_time = nowIso;
  if (status === 'diperiksa') updates.called_time = nowIso;
  if (status === 'selesai') updates.completed_time = nowIso;

  const { data, error } = await supabase
    .from('appointments')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw new Error(`Gagal update status: ${error.message}`);
  return data as Appointment;
}

// ---------------------------------------------------------------------------
// MEDICAL RECORDS
// ---------------------------------------------------------------------------

export async function fetchPatientMedicalRecords(patientId: string): Promise<MedicalRecord[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('medical_records')
    .select('*, doctor:doctors(*, department:departments(*)), appointment:appointments(*)')
    .eq('patient_id', patientId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(`Gagal memuat rekam medis: ${error.message}`);
  return (data || []) as MedicalRecord[];
}

export async function saveMedicalRecordSupabase(
  record: Omit<MedicalRecord, 'id' | 'created_at' | 'updated_at' | 'doctor' | 'patient' | 'appointment'>
): Promise<MedicalRecord> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('medical_records')
    .upsert(record, { onConflict: 'appointment_id' })
    .select('*')
    .single();

  if (error) throw new Error(`Gagal menyimpan rekam medis: ${error.message}`);

  // Tandai appointment selesai
  await updateAppointmentStatusSupabase(record.appointment_id, 'selesai');

  return data as MedicalRecord;
}
