'use client';

import React, { useState } from 'react';
import KptmReplacementDocument, {
  type KptmDocumentData,
  type KptmFormRow,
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

const MALAY_WEEKDAYS = [
  'Ahad',
  'Isnin',
  'Selasa',
  'Rabu',
  'Khamis',
  'Jumaat',
  'Sabtu',
] as const;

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

const getMalayDayFromIsoDate = (isoStr: string): string => {
  if (!isoStr) return '';
  const [yStr, mStr, dStr] = isoStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d) return '';
  const date = new Date(y, m - 1, d);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return '';
  }
  return MALAY_WEEKDAYS[date.getDay()] || '';
};

const parse12hTo24h = (timeStr: string): string => {
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!match) return '';
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();
  if (Number.isNaN(hours) || Number.isNaN(minutes) || minutes < 0 || minutes > 59) {
    return '';
  }
  if (meridiem === 'AM') {
    if (hours === 12) hours = 0;
  } else if (meridiem === 'PM') {
    if (hours < 12) hours += 12;
  }
  if (hours < 0 || hours > 23) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

const parseTimeRangeTo24h = (rangeStr: string): { start: string; end: string } => {
  if (!rangeStr) return { start: '', end: '' };
  const parts = rangeStr.split(/[-–]/).map(s => s.trim());
  if (parts.length !== 2) return { start: '', end: '' };
  return {
    start: parse12hTo24h(parts[0]),
    end: parse12hTo24h(parts[1]),
  };
};

const format24hTo12h = (time24: string): string => {
  const match = time24.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time24;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (Number.isNaN(hours) || Number.isNaN(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return time24;
  }
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`;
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

  const updateClassRow = (idx: number, patch: Partial<KptmFormRow>) => {
    const nextClasses = [...data.classes];
    if (nextClasses[idx]) {
      nextClasses[idx] = {
        ...nextClasses[idx],
        ...patch,
      };
    }
    onChangeData({
      ...data,
      classes: nextClasses,
    });
  };

  const updateClassTimePart = (
    idx: number,
    field: 'originalTime' | 'replacementTime',
    part: 'start' | 'end',
    new24hValue: string
  ) => {
    if (!new24hValue) return;
    const currentRow = data.classes[idx];
    if (!currentRow) return;
    const currentRange = parseTimeRangeTo24h(currentRow[field] || '');
    const nextStart = part === 'start' ? new24hValue : currentRange.start || new24hValue;
    const nextEnd = part === 'end' ? new24hValue : currentRange.end || new24hValue;
    updateClassRow(idx, {
      [field]: `${format24hTo12h(nextStart)} - ${format24hTo12h(nextEnd)}`,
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
                  className="flex-1 min-w-0 h-9 px-3 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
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

            {/* Tarikh & Masa Kelas Asal & Ganti (Per Kelas) */}
            {data.classes.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-bold text-slate-900">
                    Tarikh &amp; Masa Spesifik Mengikut Kelas
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Ubah tarikh atau masa terus pada borang jika perlu.
                  </p>
                </div>
                {data.classes.map((cls, idx) => {
                  const origRange = parseTimeRangeTo24h(cls.originalTime || '');
                  const replRange = parseTimeRangeTo24h(cls.replacementTime || '');

                  return (
                    <div
                      key={idx}
                      className="p-3 bg-slate-50 rounded-2xl space-y-2.5 border border-slate-100 text-xs"
                    >
                      <div className="font-bold text-slate-900 flex items-center justify-between gap-2 min-w-0">
                        <span className="truncate">
                          #{idx + 1} {cls.groupClass}
                        </span>
                        <span
                          className="text-[11px] text-slate-500 font-normal truncate shrink-0 max-w-[165px]"
                          title={cls.replacementVenue}
                        >
                          {cls.replacementVenue}
                        </span>
                      </div>

                      {/* Row 1: Tarikh Asal & Tarikh Ganti */}
                      <div className="grid grid-cols-2 gap-2">
                        <div className="min-w-0">
                          <label className="text-[10px] text-slate-500 font-medium block mb-0.5 truncate">
                            Tarikh Asal ({cls.originalDay})
                          </label>
                          <input
                            type="date"
                            value={formatDisplayDateToIso(cls.originalDate || '')}
                            onChange={e => {
                              const iso = e.target.value;
                              if (!iso) {
                                updateClassRow(idx, { originalDate: '' });
                                return;
                              }
                              const nextDay = getMalayDayFromIsoDate(iso);
                              updateClassRow(idx, {
                                originalDate: formatIsoToDisplayDate(iso),
                                ...(nextDay ? { originalDay: nextDay } : {}),
                              });
                            }}
                            className="w-full min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                            title="Pilih tarikh asal daripada kalendar"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="text-[10px] text-slate-500 font-medium block mb-0.5 truncate">
                            Tarikh Ganti ({cls.replacementDay})
                          </label>
                          <input
                            type="date"
                            value={formatDisplayDateToIso(cls.replacementDate || '')}
                            onChange={e => {
                              const iso = e.target.value;
                              if (!iso) {
                                updateClassRow(idx, { replacementDate: '' });
                                return;
                              }
                              const nextDay = getMalayDayFromIsoDate(iso);
                              updateClassRow(idx, {
                                replacementDate: formatIsoToDisplayDate(iso),
                                ...(nextDay ? { replacementDay: nextDay } : {}),
                              });
                            }}
                            className="w-full min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                            title="Pilih tarikh ganti daripada kalendar"
                          />
                        </div>
                      </div>

                      {/* Row 2: Masa Asal */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-16 shrink-0 text-[10px] font-semibold text-slate-500">
                          Masa Asal
                        </span>
                        <input
                          type="time"
                          value={origRange.start}
                          onChange={e =>
                            updateClassTimePart(idx, 'originalTime', 'start', e.target.value)
                          }
                          aria-label="Masa mula asal"
                          className="flex-1 min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                        />
                        <span className="text-[11px] text-slate-400 shrink-0">–</span>
                        <input
                          type="time"
                          value={origRange.end}
                          onChange={e =>
                            updateClassTimePart(idx, 'originalTime', 'end', e.target.value)
                          }
                          aria-label="Masa tamat asal"
                          className="flex-1 min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                        />
                      </div>

                      {/* Row 3: Masa Ganti */}
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-16 shrink-0 text-[10px] font-semibold text-slate-500">
                          Masa Ganti
                        </span>
                        <input
                          type="time"
                          value={replRange.start}
                          onChange={e =>
                            updateClassTimePart(idx, 'replacementTime', 'start', e.target.value)
                          }
                          aria-label="Masa mula ganti"
                          className="flex-1 min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                        />
                        <span className="text-[11px] text-slate-400 shrink-0">–</span>
                        <input
                          type="time"
                          value={replRange.end}
                          onChange={e =>
                            updateClassTimePart(idx, 'replacementTime', 'end', e.target.value)
                          }
                          aria-label="Masa tamat ganti"
                          className="flex-1 min-w-0 h-8 px-2 bg-white border border-slate-200 rounded-lg text-[11px] font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                        />
                      </div>
                    </div>
                  );
                })}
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
