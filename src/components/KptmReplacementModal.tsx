'use client';

import React, { useState } from 'react';
import KptmReplacementDocument, {
  type KptmDocumentData,
} from './KptmReplacementDocument';

interface KptmReplacementModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: KptmDocumentData;
  onChangeData: (data: KptmDocumentData) => void;
}

const COMMON_REASONS = [
  'Cuti Umum / Kelepasan Am',
  'Cuti Peristiwa / Cuti Khas',
  'Cuti Rehat / Cuti Rehat Khas (CRK)',
  'Cuti Sakit (MC)',
  'Mesyuarat Jabatan / Pengurusan',
  'Kursus / Latihan Profesional',
  'Bengkel Akademik',
  'Tugasan Rasmi Luar Kampus',
  'Program Hal Ehwal Pelajar (HEP)',
];

const formatIsoToDisplayDate = (isoStr: string): string => {
  if (!isoStr) return '';
  const [y, m, d] = isoStr.split('-');
  if (y && m && d) {
    return `${d}/${m}/${y}`;
  }
  return isoStr;
};

const formatDisplayDateToIso = (displayStr: string): string => {
  if (!displayStr) return '';
  const parts = displayStr.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    if (d && m && y && y.length === 4) {
      return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
  }
  return '';
};

export default function KptmReplacementModal({
  isOpen,
  onClose,
  data,
  onChangeData,
}: KptmReplacementModalProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'edit'>('preview');

  if (!isOpen) return null;

  const totalPages = Math.max(1, Math.ceil(data.classes.length / 5));

  const handlePrint = () => {
    window.print();
  };

  const updateField = (field: keyof KptmDocumentData, value: string) => {
    onChangeData({
      ...data,
      [field]: value,
    });
  };

  const updateClassDate = (
    idx: number,
    field: 'originalDate' | 'replacementDate',
    val: string
  ) => {
    const nextClasses = [...data.classes];
    if (nextClasses[idx]) {
      nextClasses[idx] = {
        ...nextClasses[idx],
        [field]: val,
      };
    }
    onChangeData({
      ...data,
      classes: nextClasses,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/65 backdrop-blur-xs print:hidden animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-6xl max-h-[95vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
        {/* Modal Top Bar */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
              <img
                src="/icons/kptm_logo.png"
                alt="KPTM"
                className="w-7 h-7 object-contain"
              />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-slate-950 flex items-center gap-2">
                <span>Borang Rasmi Jadual Penggantian Kuliah KPTM</span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                  Format Asal {totalPages} Halaman A4
                </span>
              </h2>
              <p className="text-[11px] text-slate-500">
                KOD: KPTM.COOO.AD.PU.06.01-00 • Lapisan data terus atas templat imbasan rasmi kolej
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Mobile Tab Switcher */}
            <div className="sm:hidden flex bg-slate-100 p-0.5 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  activeTab === 'preview'
                    ? 'bg-white shadow-2xs text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                Pratonton
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                  activeTab === 'edit'
                    ? 'bg-white shadow-2xs text-slate-900'
                    : 'text-slate-600'
                }`}
              >
                Isi Maklumat
              </button>
            </div>

            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-xs hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
              <span>Cetak / Simpan PDF</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
              title="Tutup"
            >
              <svg
                className="w-5 h-5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Modal Main Body (2 Columns on Desktop) */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-0 bg-slate-100/70">
          {/* Left Column: Metadata Inputs (4 cols) */}
          <div
            className={`lg:col-span-5 p-5 sm:p-6 overflow-y-auto space-y-4 border-r border-slate-200/70 bg-white ${
              activeTab === 'edit' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-1">
                Lengkapkan Butiran Penggantian
              </h3>
              <p className="text-[11px] text-slate-500">
                Maklumat ini akan diletakkan tepat pada garisan borang rasmi KPTM secara automatik.
              </p>
            </div>

            {/* Jawatan / Designation */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Jawatan / Designation
              </label>
              <input
                type="text"
                value={data.designation || ''}
                onChange={e => updateField('designation', e.target.value)}
                placeholder="cth: Pensyarah / Pensyarah Kanan"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            {/* Sebab / Reason */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold text-slate-700">
                Sebab / Reason
              </label>
              <select
                onChange={e => {
                  if (e.target.value !== 'custom') {
                    updateField('reason', e.target.value);
                  }
                }}
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                defaultValue=""
              >
                <option value="" disabled>
                  -- Pilih Sebab Lazim --
                </option>
                {COMMON_REASONS.map(r => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
                <option value="custom">Taip Sebab Sendiri...</option>
              </select>
              <input
                type="text"
                value={data.reason || ''}
                onChange={e => updateField('reason', e.target.value)}
                placeholder="cth: Mesyuarat Penyelarasan Akademik Sesi"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            {/* Tarikh Program / Acara */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                <span>Tarikh Program / Cuti (Date)</span>
                <span className="text-[10px] text-slate-400 font-normal">Pilih kalendar atau taip</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={formatDisplayDateToIso(data.eventDate || '')}
                  onChange={e => {
                    if (e.target.value) {
                      updateField('eventDate', formatIsoToDisplayDate(e.target.value));
                    }
                  }}
                  className="h-9 px-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer shrink-0"
                  title="Pilih tarikh daripada kalendar"
                />
                <input
                  type="text"
                  value={data.eventDate || ''}
                  onChange={e => updateField('eventDate', e.target.value)}
                  placeholder="cth: 18/11/2026 atau 18 - 19 Nov 2026"
                  className="flex-1 h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
                />
              </div>
            </div>

            {/* Masa Program / Acara */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Masa Program / Cuti (Time)
              </label>
              <input
                type="text"
                value={data.eventTime || ''}
                onChange={e => updateField('eventTime', e.target.value)}
                placeholder="cth: 08:30 AM - 05:00 PM"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            {/* Tempat Program / Acara */}
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-slate-700">
                Tempat Program / Acara (Venue)
              </label>
              <input
                type="text"
                value={data.eventVenue || ''}
                onChange={e => updateField('eventVenue', e.target.value)}
                placeholder="cth: Bilik Mesyuarat Aras 2, KPTM Ipoh"
                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            {/* Tarikh Kelas Asal & Ganti (Per Kelas) */}
            {data.classes.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold text-slate-900">
                  Tarikh Spesifik Mengikut Kelas (Pilihan)
                </div>
                {data.classes.map((cls, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-slate-50 rounded-2xl space-y-2 border border-slate-100 text-xs"
                  >
                    <div className="font-bold text-slate-900 flex justify-between">
                      <span>
                        #{idx + 1} {cls.groupClass}
                      </span>
                      <span className="text-slate-500 font-normal">
                        {cls.replacementVenue}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                          Tarikh Asal ({cls.originalDay})
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={formatDisplayDateToIso(cls.originalDate || '')}
                            onChange={e => {
                              if (e.target.value) {
                                updateClassDate(idx, 'originalDate', formatIsoToDisplayDate(e.target.value));
                              }
                            }}
                            className="h-8 px-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer shrink-0"
                            title="Pilih tarikh daripada kalendar"
                          />
                          <input
                            type="text"
                            value={cls.originalDate || ''}
                            onChange={e =>
                              updateClassDate(idx, 'originalDate', e.target.value)
                            }
                            placeholder="DD/MM/YYYY"
                            className="flex-1 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 font-medium block mb-0.5">
                          Tarikh Ganti ({cls.replacementDay})
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="date"
                            value={formatDisplayDateToIso(cls.replacementDate || '')}
                            onChange={e => {
                              if (e.target.value) {
                                updateClassDate(idx, 'replacementDate', formatIsoToDisplayDate(e.target.value));
                              }
                            }}
                            className="h-8 px-1 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer shrink-0"
                            title="Pilih tarikh daripada kalendar"
                          />
                          <input
                            type="text"
                            value={cls.replacementDate || ''}
                            onChange={e =>
                              updateClassDate(
                                idx,
                                'replacementDate',
                                e.target.value
                              )
                            }
                            placeholder="DD/MM/YYYY"
                            className="flex-1 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Live A4 Visual Preview (7 cols) */}
          <div
            className={`lg:col-span-7 p-4 sm:p-6 overflow-y-auto flex justify-center items-start ${
              activeTab === 'preview' ? 'block' : 'hidden lg:block'
            }`}
          >
            <div className="w-full max-w-[620px]">
              <KptmReplacementDocument data={data} />
            </div>
          </div>
        </div>

        {/* Modal Bottom Bar */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-between shrink-0 text-xs">
          <div className="text-slate-500 text-[11px] flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
            <span>
              {totalPages > 1
                ? `Format A4 tepat (${totalPages} halaman — sambungan automatik untuk ${data.classes.length} kelas).`
                : 'Format A4 tepat (1 halaman tunggal tanpa limpahan ke muka surat 2).'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="h-9 px-5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-xs hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"
                />
              </svg>
              <span>Cetak / Simpan PDF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
