'use client';

import React, { useState } from 'react';

interface OwnerUnlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAuthorized: boolean;
  onAuthChanged: (authorized: boolean) => void;
}

export default function OwnerUnlockModal({
  isOpen,
  onClose,
  isAuthorized,
  onAuthChanged,
}: OwnerUnlockModalProps) {
  const [passphrase, setPassphrase] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  if (!isOpen) return null;

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim() || submitting) return;

    setSubmitting(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/owner/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passphrase }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setErrorMessage(data.message || 'Kod akses tidak sah.');
        return;
      }

      setPassphrase('');
      onAuthChanged(true);
      onClose();
    } catch {
      setErrorMessage('Ralat rangkaian semasa mengesahkan kod akses.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLock = async () => {
    if (submitting) return;
    setSubmitting(true);
    setErrorMessage('');
    try {
      await fetch('/api/owner/auth', { method: 'DELETE' });
      onAuthChanged(false);
      onClose();
    } catch {
      setErrorMessage('Gagal mengunci semula mod pemilik.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs print:hidden"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl w-full max-w-md p-6 sm:p-7 shadow-2xl border border-slate-100 space-y-5"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
              <span
                className={`w-2 h-2 rounded-full ${
                  isAuthorized ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              <span>{isAuthorized ? 'Mod Pemilik Aktif' : 'Akses Terhad Pemilik'}</span>
            </div>
            <h2 className="text-base font-extrabold text-slate-950">
              {isAuthorized ? 'Kawalan Borang Rasmi KPTM' : 'Buka Mod Pemilik'}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isAuthorized
                ? 'Borang Rasmi Penggantian Kuliah KPTM dibuka untuk pelayar ini selama 30 hari.'
                : 'Masukkan kod akses pemilik untuk membuka butang dan templat Borang Rasmi KPTM pada pelayar ini.'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {errorMessage && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
            {errorMessage}
          </div>
        )}

        {isAuthorized ? (
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleLock}
              disabled={submitting}
              className="h-9 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Mengunci...' : 'Kunci Semula'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="owner-passphrase" className="text-xs font-semibold text-slate-800">
                Kod Akses Pemilik
              </label>
              <input
                id="owner-passphrase"
                type="password"
                autoFocus
                value={passphrase}
                onChange={e => setPassphrase(e.target.value)}
                placeholder="Masukkan kod akses..."
                className="w-full h-10 px-3.5 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!passphrase.trim() || submitting}
                className="h-9 px-5 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold transition-all disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Mengesahkan...' : 'Buka Akses'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
