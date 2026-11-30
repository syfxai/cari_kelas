'use client';

import React, { useEffect, useState } from 'react';

export interface KptmFormRow {
  groupClass: string;
  originalDate?: string;
  originalDay: string;
  originalTime: string;
  replacementDate?: string;
  replacementDay: string;
  replacementTime: string;
  replacementVenue: string;
}

export interface KptmDocumentData {
  lecturerName: string;
  designation?: string;
  reason?: string;
  eventDate?: string;
  eventTime?: string;
  eventVenue?: string;
  classes: KptmFormRow[];
}

interface KptmReplacementDocumentProps {
  data: KptmDocumentData;
  className?: string;
}

// Table row coordinates on the scanned official form
const ROW_COORDINATES = [
  { top: '40.66%', height: '3.07%' },
  { top: '43.73%', height: '3.05%' },
  { top: '46.78%', height: '3.08%' },
  { top: '49.86%', height: '3.08%' },
  { top: '52.93%', height: '3.08%' },
] as const;

// Helper to shorten KPTM room names (e.g. BILIK KULIAH 2-04 -> BK 2-04, MAKMAL KOMPUTER 1-01 -> MK 1-01)
const formatVenueShort = (venue: string): string => {
  if (!venue) return '-';
  return venue
    .replace(/MAKMAL KOMPUTER\s*/gi, 'MK ')
    .replace(/BILIK KULIAH\s*/gi, 'BK ')
    .replace(/BILIK TUTORIAL\s*/gi, 'BT ')
    .replace(/DEWAN KULIAH\s*/gi, 'DK ')
    .trim();
};

// Helper to format time into 2 lines so it doesn't overflow table borders
const renderFormattedTime = (timeStr: string) => {
  if (!timeStr) return '-';
  if (timeStr.includes('-') || timeStr.includes('–')) {
    const parts = timeStr.split(/[-–]/).map(s => s.trim());
    if (parts.length === 2) {
      return (
        <div className="flex flex-col items-center justify-center leading-[1.1] text-center w-full">
          <span className="whitespace-nowrap">{parts[0]} -</span>
          <span className="whitespace-nowrap">{parts[1]}</span>
        </div>
      );
    }
  }
  return <span className="text-center">{timeStr}</span>;
};

export default function KptmReplacementDocument({
  data,
  className = '',
}: KptmReplacementDocumentProps) {
  const {
    lecturerName = '',
    designation = 'Pensyarah',
    reason = '',
    eventDate = '',
    eventTime = '',
    eventVenue = '',
    classes = [],
  } = data;

  const [currentDateFormatted, setCurrentDateFormatted] = useState<string>('');

  useEffect(() => {
    setCurrentDateFormatted(
      new Date().toLocaleDateString('ms-MY', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    );
  }, []);

  const pages: KptmFormRow[][] = [];
  for (let i = 0; i < Math.max(1, classes.length); i += 5) {
    pages.push(classes.slice(i, i + 5));
  }

  return (
    <div className={pages.length > 1 ? 'space-y-6 print:space-y-0' : ''}>
      {pages.map((pageClasses, pageIdx) => (
        <div
          key={pageIdx}
          className={`kptm-official-print-page relative w-full aspect-[210/297] print:w-[210mm] print:h-[297mm] mx-auto overflow-hidden bg-white select-text shadow-2xl rounded-md border border-slate-300 print:shadow-none print:rounded-none print:border-0 ${className}`}
          style={{
            fontFamily: 'Arial, Helvetica, sans-serif',
            containerType: 'inline-size',
          }}
        >
          {/* 1. The Authentic Official KPTM Scanned Form Background (served via owner-protected API) */}
          <img
            src="/api/owner/borang-template"
            alt="Borang Rasmi Jadual Penggantian Kuliah KPTM"
            className="absolute inset-0 w-full h-full object-fill pointer-events-none select-none"
          />

          {/* 2. OVERLAID DATA FIELDS (Positioned with Pixel-Perfect OCR Coordinates) */}

          {/* Nama / Name */}
          <div
            className="absolute flex items-center font-bold text-slate-950 uppercase tracking-wide truncate"
            style={{
              top: '21.5%',
              left: '19.5%',
              width: '65%',
              height: '2.4%',
              fontSize: 'clamp(10px, 1.6cqw, 15px)',
            }}
          >
            {lecturerName || ''}
          </div>

          {/* Jawatan / Designation */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '24.9%',
              left: '19.5%',
              width: '65%',
              height: '2.4%',
              fontSize: 'clamp(9px, 1.45cqw, 14px)',
            }}
          >
            {designation || 'Pensyarah'}
          </div>

          {/* Sebab / Reason */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '31.1%',
              left: '21.8%',
              width: '63%',
              height: '2.2%',
              fontSize: 'clamp(9px, 1.4cqw, 13px)',
            }}
          >
            {reason || ''}
          </div>

          {/* Tarikh / Date */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '33.0%',
              left: '21.8%',
              width: '63%',
              height: '2.2%',
              fontSize: 'clamp(9px, 1.4cqw, 13px)',
            }}
          >
            {eventDate || ''}
          </div>

          {/* Masa / Time */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '34.8%',
              left: '21.8%',
              width: '63%',
              height: '2.2%',
              fontSize: 'clamp(9px, 1.4cqw, 13px)',
            }}
          >
            {eventTime || ''}
          </div>

          {/* Tempat / Venue */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '36.7%',
              left: '21.8%',
              width: '63%',
              height: '2.2%',
              fontSize: 'clamp(9px, 1.4cqw, 13px)',
            }}
          >
            {eventVenue || ''}
          </div>

          {/* Table Rows (Up to 5 rows per official paper sheet) */}
          {ROW_COORDINATES.map((rowCoord, idx) => {
            const item = pageClasses[idx];
            if (!item) return null;
            const globalRowNumber = pageIdx * 5 + idx + 1;

            return (
              <React.Fragment key={globalRowNumber}>
                {/* No. */}
                <div
                  className="absolute flex items-center justify-center font-bold text-slate-950"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '13.18%',
                    width: '3.63%',
                    fontSize: 'clamp(8px, 1.35cqw, 13px)',
                  }}
                >
                  {globalRowNumber}
                </div>

                {/* Group / Class */}
                <div
                  className="absolute flex items-center px-1 font-bold text-slate-950 leading-[1.15] break-words overflow-hidden"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '16.81%',
                    width: '18.26%',
                    fontSize: 'clamp(7.5px, 1.15cqw, 11px)',
                  }}
                  title={item.groupClass}
                >
                  <span className="line-clamp-2">{item.groupClass}</span>
                </div>

                {/* Class Date */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium truncate"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '35.07%',
                    width: '7.21%',
                    fontSize: 'clamp(7px, 1.1cqw, 10.5px)',
                  }}
                >
                  {item.originalDate || '-'}
                </div>

                {/* Class Day */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium truncate"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '42.28%',
                    width: '7.30%',
                    fontSize: 'clamp(7.5px, 1.15cqw, 11px)',
                  }}
                >
                  {item.originalDay}
                </div>

                {/* Class Time */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium px-0.5 text-center overflow-hidden"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '49.58%',
                    width: '7.13%',
                    fontSize: 'clamp(6.5px, 0.95cqw, 9.5px)',
                  }}
                >
                  {renderFormattedTime(item.originalTime)}
                </div>

                {/* Replacement Date */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium truncate"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '56.95%',
                    width: '7.18%',
                    fontSize: 'clamp(7px, 1.1cqw, 10.5px)',
                  }}
                >
                  {item.replacementDate || '-'}
                </div>

                {/* Replacement Day */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium truncate"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '64.13%',
                    width: '7.29%',
                    fontSize: 'clamp(7.5px, 1.15cqw, 11px)',
                  }}
                >
                  {item.replacementDay}
                </div>

                {/* Replacement Time */}
                <div
                  className="absolute flex items-center justify-center text-slate-900 font-medium px-0.5 text-center overflow-hidden"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '71.42%',
                    width: '7.30%',
                    fontSize: 'clamp(6.5px, 0.95cqw, 9.5px)',
                  }}
                >
                  {renderFormattedTime(item.replacementTime)}
                </div>

                {/* Replacement Venue */}
                <div
                  className="absolute flex items-center justify-center font-bold text-slate-950 text-center leading-[1.15] px-0.5 break-words overflow-hidden"
                  style={{
                    top: rowCoord.top,
                    height: rowCoord.height,
                    left: '78.72%',
                    width: '7.25%',
                    fontSize: 'clamp(7px, 1.05cqw, 10.5px)',
                  }}
                  title={item.replacementVenue}
                >
                  <span className="line-clamp-2">{formatVenueShort(item.replacementVenue)}</span>
                </div>
              </React.Fragment>
            );
          })}

          {/* Date Lecturer (Under Prepared By) */}
          <div
            className="absolute flex items-center font-semibold text-slate-900 truncate"
            style={{
              top: '63.5%',
              left: '17.0%',
              width: '25%',
              height: '2.0%',
              fontSize: 'clamp(8.5px, 1.3cqw, 13px)',
            }}
          >
            {currentDateFormatted}
          </div>
        </div>
      ))}
    </div>
  );
}
