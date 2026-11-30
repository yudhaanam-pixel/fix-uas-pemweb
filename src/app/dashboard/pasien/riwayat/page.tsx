'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { DashboardLayout } from '@/components/dashboard/dashboard-layout';
import { useAuth } from '@/lib/auth-context';
import { Appointment, MedicalRecord } from '@/types/database';
import { formatDateIndo, getStatusBadge } from '@/lib/utils';
import { fetchPatientAppointments, fetchPatientMedicalRecords } from '@/lib/supabase-clinic-service';
import {
  Activity,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Heart,
  Image as ImageIcon,
  Pill,
  Stethoscope,
  Thermometer,
} from 'lucide-react';
import { toast } from 'sonner';

export default function PatientHistoryPage() {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<MedicalRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!user) return;
    try {
      const [appts, records] = await Promise.all([
        fetchPatientAppointments(user.id),
        fetchPatientMedicalRecords(user.id),
      ]);
      setAppointments(appts);
      setMedicalRecords(records);
      if (records.length > 0) {
        setSelectedRecord((prev) => prev ?? records[0]);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal memuat riwayat kunjungan.');
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (isLoading) {
    return (
      <DashboardLayout requiredRole="pasien">
        <div className="flex items-center justify-center h-64">
          <div className="text-center space-y-2">
            <div className="h-8 w-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-slate-500">Memuat riwayat kunjungan...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout requiredRole="pasien">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            Riwayat Kunjungan &amp; Rekam Medis
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Lihat arsip pemeriksaan dokter, diagnosa, resep obat, dan dokumen lampiran medis Anda.
          </p>
        </div>

        {appointments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-xs text-center">
            <FileText className="h-12 w-12 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-800">Belum Ada Riwayat Kunjungan</h3>
            <p className="text-xs text-slate-500 mt-1">
              Riwayat pemeriksaan akan otomatis tercatat di sini setelah kunjungan dokter selesai.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: List of Visits */}
            <div className="lg:col-span-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Daftar Kunjungan ({appointments.length})
              </h2>

              {appointments.map((apt) => {
                const badge = getStatusBadge(apt.status);
                const hasRecord = medicalRecords.some((r) => r.appointment_id === apt.id);
                const isSelected = selectedRecord?.appointment_id === apt.id;

                return (
                  <div
                    key={apt.id}
                    onClick={() => {
                      const rec = medicalRecords.find((r) => r.appointment_id === apt.id);
                      if (rec) setSelectedRecord(rec);
                    }}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${isSelected
                      ? 'bg-blue-50/70 border-blue-400 shadow-sm'
                      : 'bg-white border-slate-200 shadow-xs hover:border-slate-300'
                      }`}
                  >
                    <div className="flex items-center justify-between mb-2 gap-2">
                      <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md whitespace-nowrap">
                        {apt.queue_code}
                      </span>
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border whitespace-nowrap ${badge.badgeClass}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${badge.dotClass}`} />
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <p className="font-bold text-sm text-slate-900">{apt.doctor?.title || 'Dokter Spesialis'}</p>
                    <p className="text-xs text-blue-600 font-medium">
                      {apt.doctor?.specialization || apt.doctor?.department?.name}
                    </p>

                    <div className="flex items-center gap-3 mt-2 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDateIndo(apt.appointment_date)}
                      </span>
                    </div>

                    {hasRecord && (
                      <div className="mt-2 flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Rekam medis tersedia</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Right: Medical Record Detail */}
            <div className="lg:col-span-7">
              {selectedRecord ? (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 sm:p-8 space-y-6">
                  {/* Record Header */}
                  <div className="flex items-start justify-between pb-4 border-b border-slate-100 gap-4">
                    <div>
                      <span className="inline-block text-xs font-mono font-bold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-200">
                        REKAM MEDIS
                      </span>
                      <h2 className="text-xl font-extrabold text-slate-900 mt-2">
                        {selectedRecord.doctor?.title || 'Dokter'}
                      </h2>
                      <p className="text-xs text-blue-600 font-medium">
                        {selectedRecord.doctor?.specialization}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatDateIndo(selectedRecord.created_at || '')}
                      </p>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p className="text-slate-500">ICD-10</p>
                      <p className="font-mono font-bold text-slate-800 text-sm">
                        {selectedRecord.diagnosis_icd10 || '-'}
                      </p>
                    </div>
                  </div>

                  {/* Diagnosis */}
                  <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200">
                    <p className="font-bold text-blue-800 text-xs uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Stethoscope className="h-4 w-4" /> Diagnosa Dokter
                    </p>
                    <p className="text-slate-900 font-semibold text-sm">
                      {selectedRecord.diagnosis_description}
                    </p>
                  </div>

                  {/* Vital Signs */}
                  {(selectedRecord.systolic || selectedRecord.temperature || selectedRecord.weight) && (
                    <div>
                      <p className="font-bold text-slate-700 text-xs uppercase tracking-wider mb-3 flex items-center gap-1.5">
                        <Activity className="h-4 w-4 text-blue-600" /> Tanda-Tanda Vital
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {selectedRecord.systolic && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                            <Heart className="h-4 w-4 text-rose-500 mx-auto mb-1" />
                            <p className="text-[10px] text-slate-500 uppercase font-bold">Tekanan</p>
                            <p className="font-bold text-slate-800 text-sm">
                              {selectedRecord.systolic}/{selectedRecord.diastolic}
                            </p>
                            <p className="text-[10px] text-slate-400">mmHg</p>
                          </div>
                        )}
                        {selectedRecord.temperature && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                            <Thermometer className="h-4 w-4 text-orange-500 mx-auto mb-1" />
                            <p className="text-[10px] text-slate-500 uppercase font-bold">Suhu</p>
                            <p className="font-bold text-slate-800 text-sm">{selectedRecord.temperature}°C</p>
                          </div>
                        )}
                        {selectedRecord.heart_rate && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                            <Clock className="h-4 w-4 text-blue-500 mx-auto mb-1" />
                            <p className="text-[10px] text-slate-500 uppercase font-bold">Nadi</p>
                            <p className="font-bold text-slate-800 text-sm">{selectedRecord.heart_rate} bpm</p>
                          </div>
                        )}
                        {selectedRecord.weight && selectedRecord.height && (
                          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center">
                            <Activity className="h-4 w-4 text-emerald-500 mx-auto mb-1" />
                            <p className="text-[10px] text-slate-500 uppercase font-bold">BB / TB</p>
                            <p className="font-bold text-slate-800 text-sm">
                              {selectedRecord.weight}kg / {selectedRecord.height}cm
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* SOAP Details */}
                  <div className="space-y-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-1">
                        Anamnesis &amp; Keluhan (Subjective)
                      </p>
                      <p className="text-slate-700 leading-relaxed">{selectedRecord.anamnesis}</p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-1">
                        Pemeriksaan Fisik (Objective)
                      </p>
                      <p className="text-slate-700 leading-relaxed">
                        {selectedRecord.physical_examination || 'Dalam batas normal'}
                      </p>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                      <p className="font-bold text-slate-800 uppercase tracking-wider text-[11px] mb-1">
                        Rencana Terapi &amp; Tindakan (Plan)
                      </p>
                      <p className="text-slate-700 leading-relaxed">
                        {selectedRecord.therapy_plan || 'Tirah baring dan kontrol berkala.'}
                      </p>
                    </div>
                  </div>

                  {/* Electronic Prescription */}
                  {selectedRecord.prescription_text && (
                    <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-5 space-y-2">
                      <p className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                        <Pill className="h-4 w-4 text-blue-600" /> Resep Obat &amp; Anjuran Minum:
                      </p>
                      <pre className="font-mono text-xs text-slate-800 whitespace-pre-wrap leading-relaxed bg-white/80 p-3 rounded-xl border border-blue-100">
                        {selectedRecord.prescription_text}
                      </pre>
                    </div>
                  )}

                  {/* Attachments */}
                  {selectedRecord.attachment_urls && selectedRecord.attachment_urls.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <ImageIcon className="h-4 w-4 text-blue-600" /> Lampiran Berkas (Cloudflare R2):
                        </p>
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
                          Tersimpan Aman
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        {selectedRecord.attachment_urls.map((url, i) => (
                          <a
                            key={i}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group block relative rounded-2xl overflow-hidden border border-slate-200 shadow-xs hover:border-blue-400 transition-all"
                          >
                            <img
                              src={url}
                              alt={`Lampiran ${i + 1}`}
                              className="h-32 w-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <div className="p-2 bg-white text-[11px] font-bold text-slate-700 truncate flex items-center justify-between">
                              <span>Lampiran Dokumen #{i + 1}</span>
                              <Download className="h-3.5 w-3.5 text-blue-600" />
                            </div>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 shadow-xs text-center">
                  <p className="text-sm font-bold text-slate-700">Pilih salah satu kunjungan di sebelah kiri</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Detail rekam medis lengkap akan ditampilkan di sini.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
