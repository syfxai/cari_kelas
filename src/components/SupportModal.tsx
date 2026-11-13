'use client';

import React, { useEffect, useState } from 'react';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SupportModal({
  isOpen,
  onClose,
}: SupportModalProps): React.ReactElement | null {
  const [copied, setCopied] = useState<boolean>(false);
  const accountNumber = '131853354999';
  const formattedAccount = '1318 • 5335 • 4999';

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleCopyNumber = () => {
    navigator.clipboard.writeText(accountNumber);
    setCopied(true);
    setTimeout(() => {
      setCopied(false);
    }, 2500);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200 print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-modal-title"
    >
      {/* Backdrop click to close */}
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[90vh] z-10 animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-white shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0 shadow-2xs">
              <img
                src="/icons/support.png"
                alt="Sokong"
                className="w-5 h-5 object-contain"
              />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold tracking-wide uppercase mb-1">
                <span>Inisiatif Komuniti & Bebas Iklan</span>
              </div>
              <h2 id="support-modal-title" className="text-base sm:text-lg font-bold text-slate-950 leading-tight">
                Sokong Kos Pelayan & Pembangunan
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Tutup"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-5 text-slate-600 text-xs leading-relaxed bg-slate-50/40">
          {/* Intro Message */}
          <p className="text-slate-600 text-xs sm:text-[13px]">
            Sistem <strong>CARI KELAS</strong> dibangunkan secara sukarela dan diedarkan <strong>100% percuma tanpa sebarang iklan</strong> demi meringankan beban kerja harian para pensyarah dan pelajar. Sokongan kecil anda amat bermakna bagi membantu mengekalkan kualiti perkhidmatan dan kelancaran pelayan kami.
          </p>

          {/* 3 Value Pillars */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* 1. Kos Pelayan Awan */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200/70 shadow-2xs space-y-1.5">
              <div className="w-7 h-7 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center text-sm font-bold">
                ☁️
              </div>
              <h3 className="font-bold text-slate-900 text-xs">Kos Pelayan Awan</h3>
              <p className="text-[11px] text-slate-500 leading-normal">
                Menampung pemprosesan pelayan berkelajuan tinggi, storan arkib & ketersediaan sistem sepanjang sesi akademik.
              </p>
            </div>

            {/* 2. Kemas Kini Berterusan */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200/70 shadow-2xs space-y-1.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center text-sm font-bold">
                🔄
              </div>
              <h3 className="font-bold text-slate-900 text-xs">Kemas Kini Berterusan</h3>
              <p className="text-[11px] text-slate-500 leading-normal">
                Penyelenggaraan kod berterusan agar serasi dengan format jadual EduPage dan kemas kini terbaharu pelayar.
              </p>
            </div>

            {/* 3. Secawan Kopi */}
            <div className="p-4 bg-white rounded-2xl border border-slate-200/70 shadow-2xs space-y-1.5">
              <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center">
                <img
                  src="/icons/support.png"
                  alt=""
                  className="w-4 h-4 object-contain opacity-80"
                />
              </div>
              <h3 className="font-bold text-slate-900 text-xs">Secawan Kopi</h3>
              <p className="text-[11px] text-slate-500 leading-normal">
                Tanda penghargaan untuk masa, tenaga, dan komitmen pembangun dalam menyediakan perisian berguna untuk pendidik.
              </p>
            </div>
          </div>

          {/* Touch 'n Go eWallet Card */}
          <div className="p-5 sm:p-6 bg-white rounded-3xl border border-slate-200/90 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-4">
            <div className="text-center space-y-1">
              <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-3 py-1 rounded-full border border-slate-200/80 inline-block">
                ✨ Sumbangan Ikhlas Untuk Server & Projek ✨
              </span>
              <h3 className="text-sm font-extrabold text-slate-950 pt-1">
                Touch &apos;n Go eWallet / DuitNow
              </h3>
              <p className="text-[11px] text-slate-500">
                Penerima: <span className="font-semibold text-slate-800">Syafiq Haron</span>
              </p>
            </div>

            {/* Click to Copy Box */}
            <div
              onClick={handleCopyNumber}
              className="p-4 bg-slate-50 hover:bg-slate-100/80 rounded-2xl border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 cursor-pointer transition-all hover:scale-[1.01] active:scale-[0.99] group"
              title="Klik untuk salin no. akaun TNG eWallet"
            >
              <div className="flex items-center gap-3">
                <img
                  src="/icons/tng_ewallet.png"
                  alt="Touch 'n Go eWallet"
                  className="w-11 h-11 rounded-xl shadow-2xs object-contain shrink-0"
                />
                <div>
                  <div className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase">
                    No. Akaun TNG eWallet
                  </div>
                  <div className="text-base sm:text-lg font-black text-slate-950 tracking-wider">
                    {formattedAccount}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className={`h-9 px-4 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-900 group-hover:bg-black text-white'
                }`}
              >
                {copied ? (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <span>✓ Berjaya Disalin!</span>
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                    </svg>
                    <span>Klik Untuk Salin</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[10px] text-center text-slate-400 leading-normal">
              * Sah untuk pemindahan melalui Touch &apos;n Go eWallet, MAE, CIMB Clicks, atau mana-mana aplikasi perbankan DuitNow di Malaysia.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-100 bg-white flex items-center justify-between shrink-0 text-xs">
          <span className="text-[11px] text-slate-400">
            Terima kasih atas sokongan & doa anda! ❤️
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-all cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
