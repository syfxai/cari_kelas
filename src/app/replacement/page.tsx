'use client';

import { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  DAY_LABELS,
  DAYS,
  type MultiPlannedSlotItem,
  type ReplacementOption,
  type ReplacementResult,
  type RoomOption,
  type SmartSuggestionOption,
  type TeacherData,
  type TimetableSlot,
} from '@/lib/types';
import { parseRoomBadge } from '@/lib/roomUtils';
import KptmReplacementDocument, {
  type KptmDocumentData,
  type KptmFormRow,
} from '@/components/KptmReplacementDocument';
import KptmReplacementModal from '@/components/KptmReplacementModal';
import OwnerUnlockModal from '@/components/OwnerUnlockModal';

const STORAGE_KEYS = {
  TEACHER: 'kptm_replacement_teacher',
  CLASS: 'kptm_replacement_class',
  SLOT: 'kptm_replacement_slot',
} as const;

const PERIODS = [
  { period: 1, start: '08:00', end: '09:00', label: '1 (8:00 - 9:00)' },
  { period: 2, start: '09:00', end: '10:00', label: '2 (9:00 - 10:00)' },
  { period: 3, start: '10:00', end: '11:00', label: '3 (10:00 - 11:00)' },
  { period: 4, start: '11:00', end: '12:00', label: '4 (11:00 - 12:00)' },
  { period: 5, start: '12:00', end: '13:00', label: '5 (12:00 - 1:00)' },
  { period: 6, start: '13:00', end: '14:00', label: '6 (1:00 - 2:00)' },
  { period: 7, start: '14:00', end: '15:00', label: '7 (2:00 - 3:00)' },
  { period: 8, start: '15:00', end: '16:00', label: '8 (3:00 - 4:00)' },
  { period: 9, start: '16:00', end: '17:00', label: '9 (4:00 - 5:00)' },
  { period: 10, start: '17:00', end: '18:00', label: '10 (5:00 - 6:00)' },
] as const;

const DAY_CODES: Record<string, string> = {
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
  Friday: 'Fri',
};

const KPTM_MAKMAL_KOMPUTER = [
  'MAKMAL KOMPUTER 1-01',
  'MAKMAL KOMPUTER 1-02',
  'MAKMAL KOMPUTER 2-03',
  'MAKMAL KOMPUTER 2-04',
  'MAKMAL KOMPUTER 2-05',
  'MAKMAL KOMPUTER 2-06',
  'MAKMAL KOMPUTER 3-07',
  'MAKMAL KOMPUTER 3-08',
  'MAKMAL KOMPUTER 3-09',
  'MAKMAL KOMPUTER 3-10',
  'MAKMAL KOMPUTER 3-11',
  'MAKMAL KOMPUTER 3-12',
] as const;

const KPTM_BILIK_KULIAH = [
  'BILIK KULIAH 1-01',
  'BILIK KULIAH 1-02',
  'BILIK KULIAH 2-03',
  'BILIK KULIAH 2-04',
  'BILIK KULIAH 2-05',
  'BILIK KULIAH 2-06',
  'BILIK KULIAH 2-07',
  'BILIK KULIAH 2-08',
  'BILIK KULIAH 2-09',
  'BILIK KULIAH 2-10',
  'BILIK KULIAH 3-11',
  'BILIK KULIAH 3-12 & 3-13',
  'BILIK KULIAH 3-14 & 3-15',
  'BILIK KULIAH 3-16 & 3-17',
  'BILIK KULIAH 4-18',
  'BILIK KULIAH 4-19',
  'BILIK KULIAH 4-20',
  'BILIK KULIAH 4-21',
  'BILIK KULIAH 4-22',
  'BILIK KULIAH 4-23',
  'BILIK TUTORIAL 2-01',
  'BILIK TUTORIAL 2-02',
  'BILIK TUTORIAL 3-03',
  'BILIK TUTORIAL 3-04',
] as const;

const timeToMinutes = (timeStr: string): number => {
  if (!timeStr) return 0;
  const [h, m] = timeStr.split(':').map(Number);
  let hour = h;
  if (hour >= 1 && hour <= 7) {
    hour += 12;
  }
  return hour * 60 + (m || 0);
};

const formatTime = (time: string): string => {
  if (!time) return '';
  const [hStr, mStr] = time.split(':');
  let hours = parseInt(hStr, 10);
  const minutes = parseInt(mStr, 10);
  if (hours >= 1 && hours <= 7) {
    hours += 12;
  }
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${String(minutes).padStart(2, '0')} ${suffix}`;
};

const formatSlot = (slot: { day: string; time: string; timeEnd: string }): string =>
  `${DAY_LABELS[slot.day] || slot.day}, ${formatTime(slot.time)} - ${formatTime(slot.timeEnd)}`;

type MemoSegment = { bold?: string; text?: string };

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderMemoLines = (
  rows: MemoSegment[][],
  platform: 'whatsapp' | 'telegram'
): { text: string; html?: string } => {
  const text = rows
    .map(row =>
      row
        .map(seg => {
          if (seg.bold !== undefined) {
            return platform === 'whatsapp' ? `*${seg.bold}*` : seg.bold;
          }
          return seg.text || '';
        })
        .join('')
    )
    .join('\n');

  if (platform === 'whatsapp') {
    return { text };
  }

  const html = rows
    .map(row =>
      row
        .map(seg => {
          if (seg.bold !== undefined) {
            return `<b>${escapeHtml(seg.bold)}</b>`;
          }
          return escapeHtml(seg.text || '');
        })
        .join('')
    )
    .join('<br>');

  return { text, html };
};

const copyMemoToClipboard = async (text: string, html?: string): Promise<void> => {
  if (
    html &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([text], { type: 'text/plain' }),
        }),
      ]);
      return;
    } catch {
      // Fallback to plain text if browser blocks rich clipboard write
    }
  }
  await navigator.clipboard.writeText(text);
};

export default function ReplacementPage() {
  const [teacherNames, setTeacherNames] = useState<string[]>([]);
  const [teacherName, setTeacherName] = useState<string>('');
  const [teacher, setTeacher] = useState<TeacherData | null>(null);
  const [className, setClassName] = useState<string>('');
  const [sourceKey, setSourceKey] = useState<string>('');
  const [result, setResult] = useState<ReplacementResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingTeacher, setLoadingTeacher] = useState<boolean>(false);
  const [autoPlanningLoading, setAutoPlanningLoading] = useState<boolean>(false);
  const [message, setMessage] = useState<string>('');
  const [copiedPlatform, setCopiedPlatform] = useState<'whatsapp' | 'telegram' | null>(null);
  const [includeOriginalSlotInMemo, setIncludeOriginalSlotInMemo] = useState<boolean>(true);

  // Mode: 'single' (Standard 1 Class) or 'multi' (Advance Multi-Class Planner)
  const [plannerMode, setPlannerMode] = useState<'single' | 'multi'>('single');

  // Multi-Class Planning States
  const [selectedMultiKeys, setSelectedMultiKeys] = useState<string[]>([]);
  const [multiPlans, setMultiPlans] = useState<Record<string, MultiPlannedSlotItem>>({});
  const [classSchedules, setClassSchedules] = useState<Record<string, TimetableSlot[]>>({});
  const [multiVariantIndex, setMultiVariantIndex] = useState<number>(0);
  const [multiTotalVariants, setMultiTotalVariants] = useState<number>(1);
  const [showOriginalSchedule, setShowOriginalSchedule] = useState<boolean>(true);
  const [expandedMultiKeys, setExpandedMultiKeys] = useState<string[]>([]);
  const multiRequestIdRef = useRef<number>(0);

  const toggleExpandedMultiKey = (key: string) => {
    setExpandedMultiKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const allMultiExpanded =
    selectedMultiKeys.length > 0 &&
    selectedMultiKeys.every(k => expandedMultiKeys.includes(k));

  const toggleAllMultiExpanded = () => {
    setExpandedMultiKeys(allMultiExpanded ? [] : [...selectedMultiKeys]);
  };

  // View & Filter States (Single Mode)
  const [viewMode, setViewMode] = useState<'matrix' | 'list'>('matrix');
  const [durationFilter, setDurationFilter] = useState<string>('match_source');
  const [excludeOnline, setExcludeOnline] = useState<boolean>(true);
  const [roomCategoryFilter, setRoomCategoryFilter] = useState<string>('all');
  const [roomSearchQuery, setRoomSearchQuery] = useState<string>('');

  // Selected / Expanded Slot State (Single Mode)
  const [activeSlotOption, setActiveSlotOption] = useState<ReplacementOption | null>(null);
  const [selectedRoomName, setSelectedRoomName] = useState<string>('');
  const detailsPanelRef = useRef<HTMLDivElement>(null);

  // Owner Mode & Official KPTM Form States
  const [isOwnerAuthorized, setIsOwnerAuthorized] = useState<boolean>(false);
  const [isPublicKptmForm, setIsPublicKptmForm] = useState<boolean>(false);
  const [isOwnerModalOpen, setIsOwnerModalOpen] = useState<boolean>(false);
  const [isKptmModalOpen, setIsKptmModalOpen] = useState<boolean>(false);
  const [printedDate, setPrintedDate] = useState<string>('');
  const ownerTapCountRef = useRef<number>(0);
  const ownerTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getSavedSemester = useCallback((): string => {
    if (typeof window !== 'undefined') {
      const local = localStorage.getItem('kptm_semester');
      if (local) return local;
      const match = document.cookie.match(/kptm_semester=([^;]+)/);
      if (match) return decodeURIComponent(match[1]);
    }
    return 'current';
  }, []);

  useEffect(() => {
    setPrintedDate(
      new Date().toLocaleDateString('ms-MY', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    );
  }, []);

  useEffect(() => {
    let isMounted = true;

    const checkOwnerStatus = async () => {
      try {
        const res = await fetch('/api/owner/auth', { cache: 'no-store' });
        const data = await res.json();
        if (isMounted && data.success) {
          setIsOwnerAuthorized(Boolean(data.authorized));
          setIsPublicKptmForm(Boolean(data.isPublic));
        }
      } catch {
        // Fail closed
      }
    };

    checkOwnerStatus();

    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('owner') === '1') {
        setIsOwnerModalOpen(true);
        urlParams.delete('owner');
        const nextQuery = urlParams.toString();
        const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOwnerModalOpen(prev => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      isMounted = false;
      window.removeEventListener('keydown', handleKeyDown);
      if (ownerTapTimerRef.current) {
        clearTimeout(ownerTapTimerRef.current);
      }
    };
  }, []);

  const handleOwnerBadgeTap = () => {
    ownerTapCountRef.current += 1;
    if (ownerTapTimerRef.current) {
      clearTimeout(ownerTapTimerRef.current);
    }
    if (ownerTapCountRef.current >= 5) {
      ownerTapCountRef.current = 0;
      setIsOwnerModalOpen(true);
      return;
    }
    ownerTapTimerRef.current = setTimeout(() => {
      ownerTapCountRef.current = 0;
    }, 2500);
  };

  // 1. Initial Load: Fetch all teacher names and restore from URL query param or localStorage
  useEffect(() => {
    let isMounted = true;

    const initializeData = async () => {
      try {
        const sem = getSavedSemester();
        const res = await fetch(`/api/teachers?semester=${encodeURIComponent(sem)}&t=${Date.now()}`, {
          cache: 'no-store',
        });
        const data = await res.json();
        if (data.success && isMounted) {
          const names: string[] = data.data;
          setTeacherNames(names);

          if (typeof window !== 'undefined') {
            const urlParams = new URLSearchParams(window.location.search);
            const queryTeacher = urlParams.get('teacher');
            const savedTeacher = localStorage.getItem(STORAGE_KEYS.TEACHER);
            const savedClass = localStorage.getItem(STORAGE_KEYS.CLASS);
            const savedSlot = localStorage.getItem(STORAGE_KEYS.SLOT);

            const activeTeacher = (queryTeacher && names.includes(queryTeacher))
              ? queryTeacher
              : (savedTeacher && names.includes(savedTeacher) ? savedTeacher : '');

            if (activeTeacher) {
              setTeacherName(activeTeacher);
              const teacherRes = await fetch(
                `/api/teachers?name=${encodeURIComponent(activeTeacher)}&semester=${encodeURIComponent(sem)}&t=${Date.now()}`,
                { cache: 'no-store' }
              );
              const teacherData = await teacherRes.json();
              if (teacherData.success && isMounted) {
                const currentTeacher: TeacherData = teacherData.data;
                setTeacher(currentTeacher);

                const classesTaught = Array.from(
                  new Set(
                    currentTeacher.slots
                      .flatMap((slot: TimetableSlot) =>
                        slot.class ? slot.class.split(',').map(c => c.trim()) : []
                      )
                      .filter(Boolean)
                  )
                ).sort();

                if (!queryTeacher && savedClass && classesTaught.includes(savedClass)) {
                  setClassName(savedClass);
                  if (savedSlot) {
                    setSourceKey(savedSlot);
                  }
                }
              }
            }
          }
        }
      } catch {
        if (isMounted) {
          setMessage('Gagal memuatkan senarai pensyarah dari sistem.');
        }
      }
    };

    initializeData();

    const handleGlobalUpdate = () => {
      initializeData();
    };

    window.addEventListener('timetable-updated', handleGlobalUpdate);
    window.addEventListener('semester-changed', handleGlobalUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('timetable-updated', handleGlobalUpdate);
      window.removeEventListener('semester-changed', handleGlobalUpdate);
    };
  }, [getSavedSemester]);

  // 2. Extract classes that THIS specific teacher actually teaches
  const classesTaughtByTeacher = useMemo(() => {
    if (!teacher || !teacher.slots) return [];
    const classSet = new Set<string>();
    teacher.slots.forEach((slot: TimetableSlot) => {
      if (slot.class) {
        slot.class.split(',').forEach((c: string) => {
          const trimmed = c.trim();
          if (trimmed) classSet.add(trimmed);
        });
      }
    });
    return Array.from(classSet).sort();
  }, [teacher]);

  // 3. Extract unique slots for this teacher (used in multi-planner)
  const allTeacherSlots = useMemo(() => {
    if (!teacher || !teacher.slots) return [];
    const seen = new Set<string>();
    const list: TimetableSlot[] = [];
    teacher.slots.forEach((slot: TimetableSlot) => {
      const key = `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}-${slot.class}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push(slot);
      }
    });
    return list;
  }, [teacher]);

  // 4. Extract slots that this teacher teaches for the selected class (single mode)
  const classSlotsForTeacher = useMemo(() => {
    if (!teacher || !className) return [];
    const matchingSlots = teacher.slots.filter((slot: TimetableSlot) => {
      if (!slot.class) return false;
      const classList = slot.class.split(',').map((c: string) => c.trim());
      return classList.includes(className);
    });

    const seen = new Set<string>();
    const uniqueSlots: TimetableSlot[] = [];

    matchingSlots.forEach((slot: TimetableSlot) => {
      const key = `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}`;
      if (!seen.has(key)) {
        seen.add(key);
        uniqueSlots.push(slot);
      }
    });

    return uniqueSlots;
  }, [teacher, className]);

  // Handle Lecturer Selection
  const handleTeacherChange = async (name: string) => {
    setTeacherName(name);
    setClassName('');
    setSourceKey('');
    setResult(null);
    setActiveSlotOption(null);
    setSelectedMultiKeys([]);
    setExpandedMultiKeys([]);
    setMultiPlans({});
    setClassSchedules({});
    setMultiVariantIndex(0);
    setMultiTotalVariants(1);
    setMessage('');

    if (typeof window !== 'undefined') {
      if (name) {
        localStorage.setItem(STORAGE_KEYS.TEACHER, name);
        localStorage.removeItem(STORAGE_KEYS.CLASS);
        localStorage.removeItem(STORAGE_KEYS.SLOT);
      } else {
        localStorage.removeItem(STORAGE_KEYS.TEACHER);
        localStorage.removeItem(STORAGE_KEYS.CLASS);
        localStorage.removeItem(STORAGE_KEYS.SLOT);
        setTeacher(null);
        return;
      }
    }

    if (!name) {
      setTeacher(null);
      return;
    }

    setLoadingTeacher(true);
    try {
      const sem = getSavedSemester();
      const response = await fetch(
        `/api/teachers?name=${encodeURIComponent(name)}&semester=${encodeURIComponent(sem)}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await response.json();
      if (data.success) {
        setTeacher(data.data);
      } else {
        setMessage(data.message || 'Gagal mengambil maklumat jadual pensyarah.');
      }
    } catch {
      setMessage('Ralat rangkaian semasa memuatkan data pensyarah.');
    } finally {
      setLoadingTeacher(false);
    }
  };

  // Handle Class Selection
  const handleClassChange = (selectedName: string) => {
    setClassName(selectedName);
    setSourceKey('');
    setResult(null);
    setActiveSlotOption(null);
    setMessage('');

    if (typeof window !== 'undefined') {
      if (selectedName) {
        localStorage.setItem(STORAGE_KEYS.CLASS, selectedName);
        localStorage.removeItem(STORAGE_KEYS.SLOT);
      } else {
        localStorage.removeItem(STORAGE_KEYS.CLASS);
        localStorage.removeItem(STORAGE_KEYS.SLOT);
      }
    }

    // Auto-select if single slot
    if (teacher && selectedName) {
      const slots = teacher.slots.filter((slot: TimetableSlot) => {
        if (!slot.class) return false;
        return slot.class.split(',').map((c: string) => c.trim()).includes(selectedName);
      });
      if (slots.length === 1) {
        const singleSlot = slots[0];
        const key = `${singleSlot.day}-${singleSlot.time}-${singleSlot.timeEnd}-${singleSlot.subject}`;
        setSourceKey(key);
        if (typeof window !== 'undefined') {
          localStorage.setItem(STORAGE_KEYS.SLOT, key);
        }
      }
    }
  };

  // Handle Slot Selection
  const handleSlotChange = (key: string) => {
    setSourceKey(key);
    setResult(null);
    setActiveSlotOption(null);
    setMessage('');

    if (typeof window !== 'undefined') {
      if (key) {
        localStorage.setItem(STORAGE_KEYS.SLOT, key);
      } else {
        localStorage.removeItem(STORAGE_KEYS.SLOT);
      }
    }
  };

  // Reset entire selection
  const handleReset = () => {
    setTeacherName('');
    setTeacher(null);
    setClassName('');
    setSourceKey('');
    setResult(null);
    setActiveSlotOption(null);
    setSelectedMultiKeys([]);
    setExpandedMultiKeys([]);
    setMultiPlans({});
    setClassSchedules({});
    setMultiVariantIndex(0);
    setMultiTotalVariants(1);
    setMessage('');
    if (typeof window !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.TEACHER);
      localStorage.removeItem(STORAGE_KEYS.CLASS);
      localStorage.removeItem(STORAGE_KEYS.SLOT);
    }
  };

  const selectedSourceSlot = useMemo(() => {
    if (!sourceKey || !classSlotsForTeacher.length) return null;
    return (
      classSlotsForTeacher.find(
        (slot: TimetableSlot) =>
          `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}` === sourceKey
      ) || null
    );
  }, [sourceKey, classSlotsForTeacher]);

  const sourceDurationHours = useMemo(() => {
    if (!selectedSourceSlot) return 1;
    const diff = (timeToMinutes(selectedSourceSlot.timeEnd) - timeToMinutes(selectedSourceSlot.time)) / 60;
    return Math.max(1, Math.round(diff));
  }, [selectedSourceSlot]);

  // Execute replacement check (Single Mode)
  const checkOptions = async () => {
    if (!teacher || !className || !selectedSourceSlot) return;
    setLoading(true);
    setMessage('');
    setResult(null);
    setActiveSlotOption(null);

    try {
      const sem = getSavedSemester();
      const response = await fetch(`/api/replacement/options?semester=${encodeURIComponent(sem)}`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacher: teacher.name,
          class_name: className,
          source_day: selectedSourceSlot.day,
          source_time: selectedSourceSlot.time,
          source_time_end: selectedSourceSlot.timeEnd,
          classroom: selectedSourceSlot.classroom || '',
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.detail || data.message || 'Gagal menyemak slot ganti.');
      }
      setResult(data.data);
      setDurationFilter('match_source');

      // Auto-select first available slot if present
      if (data.data.available.length > 0) {
        const firstAvail = data.data.available[0];
        setActiveSlotOption(firstAvail);
        const validRooms = getFilteredRooms(firstAvail.rooms);
        setSelectedRoomName(validRooms[0]?.name || '');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Gagal menyemak pilihan slot ganti.');
    } finally {
      setLoading(false);
    }
  };

  // Filter rooms for a slot based on room filters
  const getFilteredRooms = useCallback((rooms?: RoomOption[]) => {
    if (!rooms) return [];
    return rooms.filter(room => {
      if (excludeOnline && room.isOnline) return false;
      if (roomCategoryFilter !== 'all' && room.category !== roomCategoryFilter) return false;
      if (roomSearchQuery.trim()) {
        return room.name.toLowerCase().includes(roomSearchQuery.toLowerCase().trim());
      }
      return true;
    });
  }, [excludeOnline, roomCategoryFilter, roomSearchQuery]);

  // Map Available and Conflicts into Matrix Lookup: day -> time -> option
  const matrixData = useMemo(() => {
    if (!result) return null;

    const targetDuration =
      durationFilter === 'match_source'
        ? result.source.durationHours || sourceDurationHours
        : durationFilter === 'all'
        ? null
        : parseInt(durationFilter, 10);

    const availableMap: Record<string, Record<string, ReplacementOption>> = {};
    const conflictMap: Record<string, Record<string, ReplacementOption>> = {};

    DAYS.forEach(day => {
      availableMap[day] = {};
      conflictMap[day] = {};
    });

    // Populate available
    result.available.forEach(opt => {
      if (targetDuration === null || (opt.durationHours || 1) === targetDuration) {
        if (availableMap[opt.day]) {
          availableMap[opt.day][opt.time] = opt;
        }
      }
    });

    // Populate conflicts
    result.conflicts.forEach(opt => {
      if (targetDuration === null || (opt.durationHours || 1) === targetDuration) {
        if (conflictMap[opt.day]) {
          conflictMap[opt.day][opt.time] = opt;
        }
      }
    });

    return { availableMap, conflictMap };
  }, [result, durationFilter, sourceDurationHours]);

  // Handle user clicking a slot cell
  const handleSelectSlot = (option: ReplacementOption) => {
    setActiveSlotOption(option);
    const validRooms = getFilteredRooms(option.rooms);
    setSelectedRoomName(validRooms[0]?.name || '');

    // Smooth scroll into details panel
    setTimeout(() => {
      detailsPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 100);
  };

  // Copy slot summary details for WhatsApp / Telegram Memo (Single Mode)
  const handleCopyMemo = async (platform: 'whatsapp' | 'telegram' = 'whatsapp') => {
    if (!selectedSourceSlot || !teacher || !activeSlotOption) return;
    const roomToUse = selectedRoomName || (getFilteredRooms(activeSlotOption.rooms)[0]?.name ?? 'Bilik Kosong');
    const rows: MemoSegment[][] = [
      [{ text: '📢 ' }, { bold: 'CADANGAN KELAS GANTI' }],
      [{ text: '• ' }, { bold: 'Pensyarah:' }, { text: ` ${teacher.name}` }],
      [{ text: '• ' }, { bold: 'Kelas:' }, { text: ` ${className}` }],
      [{ text: '• ' }, { bold: 'Subjek:' }, { text: ` ${selectedSourceSlot.subject}` }],
      ...(includeOriginalSlotInMemo
        ? [[{ text: '• ' }, { bold: 'Slot Asal:' }, { text: ` ${formatSlot(selectedSourceSlot)} (${selectedSourceSlot.classroom || 'Bilik Asal'})` }]]
        : []),
      [
        { text: '• ' },
        { bold: 'Slot Ganti:' },
        { text: ` ${DAY_LABELS[activeSlotOption.day] || activeSlotOption.day}, ${formatTime(activeSlotOption.time)} – ${formatTime(activeSlotOption.timeEnd)}` },
      ],
      [{ text: '• ' }, { bold: 'Lokasi Ganti:' }, { text: ` ${roomToUse}` }],
    ];

    const payload = renderMemoLines(rows, platform);
    await copyMemoToClipboard(payload.text, payload.html);
    setCopiedPlatform(platform);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kptm-usage-success', { detail: { type: 'single_memo_copied', platform } }));
    }
    setTimeout(() => {
      setCopiedPlatform(prev => (prev === platform ? null : prev));
    }, 2200);
  };

  // ==================== MULTI-CLASS PLANNER HANDLERS ====================

  // Auto-distribute slots intelligently via API
  const applySmartDistribution = async (slotsToPlan: TimetableSlot[], variant: number = 0) => {
    const reqId = ++multiRequestIdRef.current;

    if (!teacher || slotsToPlan.length === 0) {
      setSelectedMultiKeys([]);
      setMultiPlans({});
      setClassSchedules({});
      setMultiVariantIndex(0);
      setMultiTotalVariants(1);
      return;
    }

    setAutoPlanningLoading(true);
    try {
      const sem = getSavedSemester();
      const res = await fetch(`/api/replacement/multi?semester=${encodeURIComponent(sem)}`, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          teacher: teacher.name,
          slots: slotsToPlan,
          variant,
        }),
      });

      const data = await res.json();
      if (reqId !== multiRequestIdRef.current) return;

      if (data.success && data.data) {
        setMultiPlans(data.data);
        setClassSchedules(data.classSchedules || {});
        setMultiVariantIndex(typeof data.variantIndex === 'number' ? data.variantIndex : 0);
        setMultiTotalVariants(typeof data.totalVariants === 'number' ? data.totalVariants : 1);
      }
    } catch (err) {
      console.error('Smart distribution error:', err);
    } finally {
      if (reqId === multiRequestIdRef.current) {
        setAutoPlanningLoading(false);
      }
    }
  };

  const toggleMultiSlotSelection = (slot: TimetableSlot) => {
    const key = `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}-${slot.class}`;
    if (selectedMultiKeys.includes(key)) {
      const nextKeys = selectedMultiKeys.filter(k => k !== key);
      setSelectedMultiKeys(nextKeys);
      setExpandedMultiKeys(prev => prev.filter(k => k !== key));
      setMultiPlans(old => {
        const copy = { ...old };
        delete copy[key];
        return copy;
      });
    } else {
      const nextKeys = [...selectedMultiKeys, key];
      setSelectedMultiKeys(nextKeys);
      const currentSelectedSlots = allTeacherSlots.filter(s => {
        const k = `${s.day}-${s.time}-${s.timeEnd}-${s.subject}-${s.class}`;
        return nextKeys.includes(k);
      });
      applySmartDistribution(currentSelectedSlots, 0);
    }
  };

  const selectAllTeacherSlots = () => {
    const allKeys = allTeacherSlots.map(
      s => `${s.day}-${s.time}-${s.timeEnd}-${s.subject}-${s.class}`
    );
    setSelectedMultiKeys(allKeys);
    applySmartDistribution(allTeacherSlots, 0);
  };

  const clearAllMultiSelections = () => {
    multiRequestIdRef.current += 1;
    setSelectedMultiKeys([]);
    setExpandedMultiKeys([]);
    setMultiPlans({});
    setClassSchedules({});
    setMultiVariantIndex(0);
    setMultiTotalVariants(1);
  };

  const applySuggestionToSlot = (key: string, suggestion: SmartSuggestionOption) => {
    setMultiPlans(prev => {
      const current = prev[key];
      if (!current) return prev;
      return {
        ...prev,
        [key]: {
          ...current,
          targetDay: suggestion.day,
          targetPeriod: suggestion.period,
          durationHours: suggestion.durationHours,
          targetTimeStart: suggestion.timeStart,
          targetTimeEnd: suggestion.timeEnd,
          targetRoom: suggestion.roomName,
          availableRooms: suggestion.availableRooms,
          noFreeSlot: false,
        },
      };
    });
  };

  const fetchRoomsForMultiItem = async (
    key: string,
    dayOverride?: string,
    startOverride?: string,
    endOverride?: string
  ) => {
    const item = multiPlans[key];
    if (!item) return;

    const day = dayOverride || item.targetDay;
    const start = startOverride || item.targetTimeStart;
    const end = endOverride || item.targetTimeEnd;

    setMultiPlans(prev => ({
      ...prev,
      [key]: { ...prev[key], loadingRooms: true },
    }));

    try {
      const sem = getSavedSemester();
      const res = await fetch(
        `/api/rooms?day=${encodeURIComponent(day)}&time=${encodeURIComponent(
          start
        )}&time_end=${encodeURIComponent(end)}&semester=${encodeURIComponent(sem)}&t=${Date.now()}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (data.success && data.data) {
        const targetCat = item.originalCategory;
        const availableList = (data.data.available || []) as RoomOption[];
        const allAvail: RoomOption[] = availableList.map(r => ({
          id: r.id || r.name,
          name: r.name,
          category: r.category,
          isOnline: r.isOnline,
        }));

        const matching = allAvail.filter(r => {
          if (targetCat === 'lab') return r.category === 'lab';
          if (targetCat === 'lecture') return r.category === 'lecture';
          if (targetCat === 'online') return Boolean(r.isOnline);
          return true;
        });

        const finalRooms = matching.length > 0 ? matching : allAvail;

        setMultiPlans(prev => {
          const prevItem = prev[key];
          if (!prevItem) return prev;
          return {
            ...prev,
            [key]: {
              ...prevItem,
              availableRooms: finalRooms,
              loadingRooms: false,
              targetRoom:
                finalRooms.length > 0 && !finalRooms.some(r => r.name === prevItem.targetRoom)
                  ? finalRooms[0].name
                  : prevItem.targetRoom,
            },
          };
        });
      }
    } catch {
      setMultiPlans(prev => ({
        ...prev,
        [key]: { ...prev[key], loadingRooms: false },
      }));
    }
  };

  const updateMultiPlanField = (
    key: string,
    field: 'targetDay' | 'targetPeriod' | 'durationHours' | 'targetRoom',
    val: string | number
  ) => {
    const current = multiPlans[key];
    if (!current) return;

    let nextDay = current.targetDay;
    let nextPeriod = current.targetPeriod;
    let nextDuration = current.durationHours;
    let nextRoom = current.targetRoom;

    if (field === 'targetDay') {
      nextDay = String(val);
    } else if (field === 'targetPeriod') {
      nextPeriod = Number(val);
      if (nextPeriod + nextDuration - 1 > 10) {
        nextDuration = Math.max(1, 11 - nextPeriod);
      }
    } else if (field === 'durationHours') {
      nextDuration = Number(val);
      if (nextPeriod + nextDuration - 1 > 10) {
        nextPeriod = Math.max(1, 11 - nextDuration);
      }
    } else if (field === 'targetRoom') {
      nextRoom = String(val);
    }

    const startH = nextPeriod + 7;
    const endH = startH + nextDuration;
    const startStr = `${String(startH).padStart(2, '0')}:00`;
    const endStr = `${String(endH).padStart(2, '0')}:00`;

    setMultiPlans(prev => {
      const latest = prev[key];
      if (!latest) return prev;
      return {
        ...prev,
        [key]: {
          ...latest,
          targetDay: nextDay,
          targetPeriod: nextPeriod,
          durationHours: nextDuration,
          targetTimeStart: startStr,
          targetTimeEnd: endStr,
          targetRoom: nextRoom,
          noFreeSlot: false,
        },
      };
    });

    if (field === 'targetDay' || field === 'targetPeriod' || field === 'durationHours') {
      fetchRoomsForMultiItem(key, nextDay, startStr, endStr);
    }
  };

  // Cross-collision checks for planned items (teacher, student classes, rooms, Solat Jumaat, batch)
  const multiPlanCollisions = useMemo(() => {
    const collisions: Record<string, string[]> = {};
    selectedMultiKeys.forEach(key => {
      collisions[key] = [];
    });

    for (let i = 0; i < selectedMultiKeys.length; i++) {
      const keyA = selectedMultiKeys[i];
      const planA = multiPlans[keyA];
      if (!planA) continue;

      const aStart = timeToMinutes(planA.targetTimeStart);
      const aEnd = timeToMinutes(planA.targetTimeEnd);

      // 1 & 2. Check time & physical room overlap with other planned items in batch
      for (let j = i + 1; j < selectedMultiKeys.length; j++) {
        const keyB = selectedMultiKeys[j];
        const planB = multiPlans[keyB];
        if (!planB) continue;

        if (planA.targetDay === planB.targetDay) {
          const bStart = timeToMinutes(planB.targetTimeStart);
          const bEnd = timeToMinutes(planB.targetTimeEnd);

          if (aStart < bEnd && aEnd > bStart) {
            collisions[keyA].push(
              `Pertembungan waktu dengan kelas ${planB.sourceSlot.class || planB.sourceSlot.subject}`
            );
            collisions[keyB].push(
              `Pertembungan waktu dengan kelas ${planA.sourceSlot.class || planA.sourceSlot.subject}`
            );
          }

          const aIsPhysical =
            Boolean(planA.targetRoom) &&
            planA.targetRoom !== 'Tiada Bilik' &&
            !planA.targetRoom.toUpperCase().includes('ONLINE');
          const bIsPhysical =
            Boolean(planB.targetRoom) &&
            planB.targetRoom !== 'Tiada Bilik' &&
            !planB.targetRoom.toUpperCase().includes('ONLINE');

          if (aIsPhysical && bIsPhysical && planA.targetRoom === planB.targetRoom && aStart < bEnd && aEnd > bStart) {
            collisions[keyA].push(`Pertembungan bilik (${planA.targetRoom})`);
            collisions[keyB].push(`Pertembungan bilik (${planB.targetRoom})`);
          }
        }
      }

      // 3. Check against ALL of the teacher's regular weekly slots
      if (teacher && teacher.slots) {
        teacher.slots.forEach(slot => {
          if (slot.day.toLowerCase() === planA.targetDay.toLowerCase()) {
            const sStart = timeToMinutes(slot.time);
            const sEnd = timeToMinutes(slot.timeEnd || slot.time);
            if (aStart < sEnd && aEnd > sStart) {
              collisions[keyA].push(
                `Jadual asal pensyarah (${slot.subject}${slot.class ? ` - ${slot.class}` : ''})`
              );
            }
          }
        });
      }

      // 4. Check against ALL student class schedules
      const classNames = (planA.sourceSlot.class || '')
        .split(',')
        .map(c => c.trim())
        .filter(Boolean);
      classNames.forEach(cn => {
        const studentSlots = classSchedules[cn.toLowerCase()] || [];
        studentSlots.forEach(cs => {
          if (cs.day.toLowerCase() === planA.targetDay.toLowerCase()) {
            const csStart = timeToMinutes(cs.time);
            const csEnd = timeToMinutes(cs.timeEnd || cs.time);
            if (aStart < csEnd && aEnd > csStart) {
              collisions[keyA].push(
                `Pelajar ${cn} ada kelas (${cs.subject}${cs.teacher ? ` / ${cs.teacher}` : ''})`
              );
            }
          }
        });
      });

      // 5. Check Friday Solat Jumaat & college end-of-day bound
      if (planA.targetDay === 'Friday' && aStart < 840 && aEnd > 720) {
        collisions[keyA].push('Waktu Solat Jumaat / Rehat (12:00 PM – 2:00 PM)');
      }
      if (aEnd > 1080) {
        collisions[keyA].push('Melebihi waktu tamat kolej (6:00 PM)');
      }

      // 6. Check room availability
      if (planA.noFreeSlot) {
        collisions[keyA].push('Tiada slot lapang serentak untuk pensyarah, pelajar & bilik');
      } else if (
        !planA.loadingRooms &&
        planA.targetRoom &&
        planA.targetRoom !== 'Tiada Bilik' &&
        Array.isArray(planA.availableRooms)
      ) {
        if (planA.availableRooms.length === 0) {
          collisions[keyA].push('Tiada bilik kosong pada waktu ini');
        } else if (!planA.availableRooms.some(r => r.name === planA.targetRoom)) {
          collisions[keyA].push(`Bilik ${planA.targetRoom} sedang digunakan pada waktu ini`);
        }
      }
    }

    Object.keys(collisions).forEach(k => {
      collisions[k] = Array.from(new Set(collisions[k]));
    });

    return collisions;
  }, [selectedMultiKeys, multiPlans, teacher, classSchedules]);

  const totalCollisionsCount = useMemo(() => {
    return Object.values(multiPlanCollisions).reduce((acc, curr) => acc + curr.length, 0);
  }, [multiPlanCollisions]);

  // Export handlers
  const handlePrintSchedule = () => {
    window.print();
  };

  const handleDownloadCSV = () => {
    if (!teacher || selectedMultiKeys.length === 0) return;
    const rows = [
      [
        'No',
        'Pensyarah',
        'Kod Kelas',
        'Subjek',
        'Hari Asal',
        'Masa Asal',
        'Bilik Asal',
        'Hari Ganti',
        'Masa Ganti',
        'Bilik Ganti',
        'Status',
      ],
      ...selectedMultiKeys.map((key, idx) => {
        const plan = multiPlans[key];
        if (!plan) return [];
        const slot = plan.sourceSlot;
        const statusLabel = (multiPlanCollisions[key] || []).length > 0 ? 'Konflik' : 'Sah';
        return [
          String(idx + 1),
          `"${teacher.name}"`,
          `"${slot.class}"`,
          `"${slot.subject}"`,
          `"${DAY_LABELS[slot.day] || slot.day}"`,
          `"${formatTime(slot.time)} - ${formatTime(slot.timeEnd)}"`,
          `"${slot.classroom || '-'}"`,
          `"${DAY_LABELS[plan.targetDay] || plan.targetDay}"`,
          `"${formatTime(plan.targetTimeStart)} - ${formatTime(plan.targetTimeEnd)}"`,
          `"${plan.targetRoom}"`,
          `"${statusLabel}"`,
        ];
      }).filter(r => r.length > 0),
    ];

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + rows.map(e => e.join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Jadual_Ganti_${teacher.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopyMultiMemo = async (platform: 'whatsapp' | 'telegram' = 'whatsapp') => {
    if (!teacher || selectedMultiKeys.length === 0) return;
    const scheduledDate = new Date().toLocaleDateString('ms-MY', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const rows: MemoSegment[][] = [
      [{ text: '📢 ' }, { bold: 'JADUAL KELAS GANTI' }],
      [{ bold: 'Pensyarah:' }, { text: ` ${teacher.name}` }],
      [{ bold: 'Tarikh Penjadualan:' }, { text: ` ${scheduledDate}` }],
      [{ bold: 'Jumlah Kelas Ganti:' }, { text: ` ${selectedMultiKeys.length} Sesi` }],
      [],
    ];

    selectedMultiKeys.forEach((key, idx) => {
      const plan = multiPlans[key];
      if (!plan) return;
      const slot = plan.sourceSlot;
      rows.push([{ text: '📌 ' }, { bold: `${idx + 1}. ${slot.class} — ${slot.subject}` }]);
      if (includeOriginalSlotInMemo) {
        rows.push([
          { text: '• ' },
          { bold: 'Slot Asal:' },
          {
            text: ` ${DAY_LABELS[slot.day] || slot.day}, ${formatTime(slot.time)} – ${formatTime(
              slot.timeEnd
            )} (${slot.classroom || 'Bilik Asal'})`,
          },
        ]);
      }
      rows.push([
        { text: '• ' },
        { bold: 'Slot Ganti:' },
        {
          text: ` ${DAY_LABELS[plan.targetDay] || plan.targetDay}, ${formatTime(
            plan.targetTimeStart
          )} – ${formatTime(plan.targetTimeEnd)}`,
        },
      ]);
      rows.push([{ text: '• ' }, { bold: 'Lokasi Ganti:' }, { text: ` ${plan.targetRoom}` }]);
      rows.push([]);
    });

    rows.push([{ text: 'Sila ambil perhatian kepada semua pelajar berkenaan. Terima kasih!' }]);
    rows.push([{ text: '— ' }, { bold: 'Kolej Poly-Tech MARA Ipoh' }]);

    const payload = renderMemoLines(rows, platform);
    await copyMemoToClipboard(payload.text, payload.html);
    setCopiedPlatform(platform);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kptm-usage-success', { detail: { type: 'multi_memo_copied', platform } }));
    }
    setTimeout(() => {
      setCopiedPlatform(prev => (prev === platform ? null : prev));
    }, 2500);
  };

  const canSubmit = Boolean(teacher && className && selectedSourceSlot && !loading);

  type KptmClassOverride = {
    originalDate: string;
    replacementDate: string;
    originalDay?: string;
    originalTime?: string;
    replacementDay?: string;
    replacementTime?: string;
    replacementVenue?: string;
  };

  const [kptmFormMeta, setKptmFormMeta] = useState<{
    designation: string;
    reason: string;
    eventDate: string;
    eventTime: string;
    eventVenue: string;
    classOverrides: Record<number, KptmClassOverride>;
  }>({
    designation: 'Pensyarah',
    reason: '',
    eventDate: '',
    eventTime: '',
    eventVenue: '',
    classOverrides: {},
  });

  const defaultKptmClasses: KptmFormRow[] = useMemo(() => {
    if (plannerMode === 'multi' && selectedMultiKeys.length > 0) {
      const items: KptmFormRow[] = [];
      selectedMultiKeys.forEach(key => {
        const plan = multiPlans[key];
        if (plan) {
          const slot = plan.sourceSlot;
          items.push({
            groupClass: slot.class || '-',
            originalDate: '',
            originalDay: DAY_LABELS[slot.day] || slot.day,
            originalTime: `${formatTime(slot.time)} - ${formatTime(slot.timeEnd)}`,
            replacementDate: '',
            replacementDay: DAY_LABELS[plan.targetDay] || plan.targetDay,
            replacementTime: `${formatTime(plan.targetTimeStart)} - ${formatTime(plan.targetTimeEnd)}`,
            replacementVenue: plan.targetRoom || '-',
          });
        }
      });
      return items;
    }

    if (selectedSourceSlot && activeSlotOption) {
      const roomToUse =
        selectedRoomName ||
        (getFilteredRooms(activeSlotOption.rooms)[0]?.name ?? 'Bilik Kosong');
      return [
        {
          groupClass: className || selectedSourceSlot.class || '-',
          originalDate: '',
          originalDay: DAY_LABELS[selectedSourceSlot.day] || selectedSourceSlot.day,
          originalTime: `${formatTime(selectedSourceSlot.time)} - ${formatTime(selectedSourceSlot.timeEnd)}`,
          replacementDate: '',
          replacementDay: DAY_LABELS[activeSlotOption.day] || activeSlotOption.day,
          replacementTime: `${formatTime(activeSlotOption.time)} - ${formatTime(activeSlotOption.timeEnd)}`,
          replacementVenue: roomToUse,
        },
      ];
    }

    return [];
  }, [
    plannerMode,
    selectedMultiKeys,
    multiPlans,
    selectedSourceSlot,
    activeSlotOption,
    selectedRoomName,
    className,
    getFilteredRooms,
  ]);

  const handleKptmDataChange = (updated: KptmDocumentData) => {
    const nextOverrides: Record<number, KptmClassOverride> = {};
    updated.classes.forEach((c, idx) => {
      const def = defaultKptmClasses[idx];
      nextOverrides[idx] = {
        originalDate: c.originalDate || '',
        replacementDate: c.replacementDate || '',
        originalDay: def && c.originalDay !== def.originalDay ? c.originalDay : undefined,
        originalTime: def && c.originalTime !== def.originalTime ? c.originalTime : undefined,
        replacementDay: def && c.replacementDay !== def.replacementDay ? c.replacementDay : undefined,
        replacementTime: def && c.replacementTime !== def.replacementTime ? c.replacementTime : undefined,
        replacementVenue:
          def && c.replacementVenue !== def.replacementVenue ? c.replacementVenue : undefined,
      };
    });
    setKptmFormMeta({
      designation: updated.designation || 'Pensyarah',
      reason: updated.reason || '',
      eventDate: updated.eventDate || '',
      eventTime: updated.eventTime || '',
      eventVenue: updated.eventVenue || '',
      classOverrides: nextOverrides,
    });
  };

  const kptmDocumentData: KptmDocumentData = useMemo(() => {
    const classes: KptmFormRow[] = defaultKptmClasses.map((def, idx) => {
      const ov = kptmFormMeta.classOverrides[idx];
      if (!ov) return def;
      return {
        ...def,
        originalDate: ov.originalDate || '',
        originalDay: ov.originalDay ?? def.originalDay,
        originalTime: ov.originalTime ?? def.originalTime,
        replacementDate: ov.replacementDate || '',
        replacementDay: ov.replacementDay ?? def.replacementDay,
        replacementTime: ov.replacementTime ?? def.replacementTime,
        replacementVenue: ov.replacementVenue ?? def.replacementVenue,
      };
    });

    return {
      lecturerName: teacher?.name || '',
      designation: kptmFormMeta.designation,
      reason: kptmFormMeta.reason,
      eventDate: kptmFormMeta.eventDate,
      eventTime: kptmFormMeta.eventTime,
      eventVenue: kptmFormMeta.eventVenue,
      classes,
    };
  }, [defaultKptmClasses, teacher, kptmFormMeta]);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 print:hidden">
        <div className="space-y-1">
          <div
            onClick={handleOwnerBadgeTap}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 text-slate-800 text-xs font-semibold select-none"
          >
            <span className="w-2 h-2 rounded-full bg-[#3f8ceb] animate-pulse" />
            <span>Penjana Kelas Ganti Pintar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">
            Cari Kelas Ganti & Bilik Kosong
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-2xl">
            Pilih pensyarah dan kelas untuk menyemak slot waktu lapang pada jadual matriks mingguan tanpa pertembungan waktu.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isOwnerAuthorized && !isPublicKptmForm && (
            <button
              type="button"
              onClick={() => setIsOwnerModalOpen(true)}
              className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-3 py-2 rounded-xl transition-all cursor-pointer inline-flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>Mod Pemilik</span>
            </button>
          )}
          {(teacherName || className || sourceKey || selectedMultiKeys.length > 0) && (
            <button
              onClick={handleReset}
              className="text-xs font-semibold text-slate-700 hover:text-slate-950 px-4 py-2 rounded-xl border border-slate-900 bg-transparent hover:bg-slate-900 hover:text-white hover:scale-[1.02] transition-all duration-200 cursor-pointer"
            >
              Set Semula Pilihan
            </button>
          )}
        </div>
      </div>

      {/* Mode Switcher Toggle (Standard vs Lanjutan) */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-3 rounded-2xl shadow-2xs border border-slate-100 print:hidden">
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setPlannerMode('single')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              plannerMode === 'single'
                ? 'bg-white text-slate-950 shadow-sm scale-[1.01]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Standard
          </button>
          <button
            type="button"
            onClick={() => setPlannerMode('multi')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              plannerMode === 'multi'
                ? 'bg-slate-900 text-white shadow-sm scale-[1.01]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lanjutan
          </button>
        </div>

        <div className="text-xs text-slate-500 hidden sm:block">
          {plannerMode === 'single'
            ? 'Pilih 1 kelas asal & cari slot ganti terbaik'
            : 'Rancang beberapa kelas ganti serentak berserta muat turun jadual'}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ======================== 1. MOD STANDARD (SINGLE CLASS) ================== */}
      {/* ========================================================================= */}
      {plannerMode === 'single' && (
        <div className="space-y-8 print:hidden">
          {/* Step Workflow Guide Card */}
          <div className="p-5 sm:p-6 bg-white rounded-3xl shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-[#3f8ceb] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                1→2
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                  <span>Aliran Kerja 2 Langkah:</span>
                  <span className="text-[11px] font-semibold text-[#3f8ceb] bg-sky-50 px-2.5 py-0.5 rounded-full">
                    Langkah 1: Jadual Pensyarah → Langkah 2: Cari Kelas Ganti
                  </span>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Belum pasti slot mana hendak diganti? Semak jadual pensyarah dahulu untuk melihat jadual penuh 10 waktu.
                </p>
              </div>
            </div>
            <Link
              href="/teachers"
              className="h-9 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold hover:scale-[1.02] transition-all inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <span>Buka Jadual Pensyarah</span>
            </Link>
          </div>

          {/* Step 1-2-3 Selection Form - 100% Perfectly Aligned Baseline */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-950">
                Pilih Slot Kelas Asal
              </h2>
              {(teacherName || className) && (
                <span className="text-xs font-medium text-slate-400">
                  Pilihan diingati dalam pelayar
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
              {/* Step 1: Lecturer Select */}
              <div className="space-y-1.5">
                <div className="h-5 flex items-center justify-between">
                  <label htmlFor="select-teacher" className="text-xs font-semibold text-slate-800">
                    1. Nama Pensyarah
                  </label>
                  <Link
                    href="/teachers"
                    className="text-[11px] text-[#3f8ceb] hover:underline font-semibold inline-flex items-center gap-1"
                  >
                    <span>Jadual Penuh →</span>
                  </Link>
                </div>
                <select
                  id="select-teacher"
                  value={teacherName}
                  onChange={e => handleTeacherChange(e.target.value)}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors cursor-pointer"
                >
                  <option value="">Pilih Pensyarah</option>
                  {teacherNames.map(name => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                {loadingTeacher && (
                  <p className="text-[11px] text-slate-400">
                    Memuatkan jadual pensyarah...
                  </p>
                )}
              </div>

              {/* Step 2: Class Select */}
              <div className="space-y-1.5">
                <div className="h-5 flex items-center justify-between">
                  <label htmlFor="select-class" className="text-xs font-semibold text-slate-800">
                    2. Kelas yang Diajar
                  </label>
                </div>
                <select
                  id="select-class"
                  value={className}
                  onChange={e => handleClassChange(e.target.value)}
                  disabled={!teacher || classesTaughtByTeacher.length === 0}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <option value="">
                    {!teacher
                      ? 'Pilih pensyarah dahulu'
                      : classesTaughtByTeacher.length === 0
                      ? 'Tiada kelas ditemui'
                      : 'Pilih Kod Kelas'}
                  </option>
                  {classesTaughtByTeacher.map(cls => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 3: Slot selection */}
              <div className="space-y-1.5">
                <div className="h-5 flex items-center justify-between">
                  <label htmlFor="select-slot" className="text-xs font-semibold text-slate-800">
                    3. Sesi Kelas Asal
                  </label>
                </div>
                <select
                  id="select-slot"
                  value={sourceKey}
                  onChange={e => handleSlotChange(e.target.value)}
                  disabled={!className || classSlotsForTeacher.length === 0}
                  className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  <option value="">
                    {!className ? 'Pilih kelas dahulu' : 'Pilih slot waktu'}
                  </option>
                  {classSlotsForTeacher.map((slot: TimetableSlot) => {
                    const key = `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}`;
                    return (
                      <option key={key} value={key}>
                        {formatSlot(slot)} · {slot.subject} {slot.classroom ? `(${slot.classroom})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Source Slot Context Display */}
            {selectedSourceSlot && (
              <div className="rounded-2xl bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <span>{selectedSourceSlot.subject}</span>
                    <span className="text-[11px] font-semibold text-slate-700 bg-white px-2.5 py-0.5 rounded-md shadow-2xs">
                      Tempoh Asal: {sourceDurationHours} Jam
                    </span>
                  </div>
                  <div className="text-slate-500 flex flex-wrap items-center gap-x-2">
                    <span>{formatSlot(selectedSourceSlot)}</span>
                    <span>•</span>
                    <span>Kelas: {className}</span>
                    {selectedSourceSlot.classroom && (
                      <>
                        <span>•</span>
                        <span>Bilik Asal: {selectedSourceSlot.classroom}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Action Button */}
            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                onClick={checkOptions}
                disabled={!canSubmit}
                className="h-10 px-6 bg-[#3f8ceb] hover:bg-[#3280e2] text-white rounded-xl text-xs font-semibold shadow-sm hover:scale-[1.02] transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Menyemak Jadual...' : 'Cari Pilihan Slot Ganti →'}
              </button>

              {message && (
                <p className="text-xs text-rose-600 font-medium">
                  {message}
                </p>
              )}
            </div>
          </section>

          {/* Results Section */}
          {result && matrixData && (
            <section className="space-y-6">
              <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-6">
                {/* Header & Controls */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">
                      Jadual Ketersediaan Slot Mingguan
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {result.available.length} slot lapang ditemui sepanjang minggu Isnin – Jumaat
                    </p>
                  </div>

                  {/* View Switcher & Filters */}
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={durationFilter}
                      onChange={e => setDurationFilter(e.target.value)}
                      className="h-9 px-3 bg-slate-50 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#3f8ceb]"
                    >
                      <option value="match_source">
                        Ikut Asal ({result.source.durationHours || sourceDurationHours} Jam)
                      </option>
                      <option value="1">1 Jam</option>
                      <option value="2">2 Jam</option>
                      <option value="3">3 Jam</option>
                      <option value="all">Semua Durasi</option>
                    </select>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl text-xs">
                      <button
                        onClick={() => setViewMode('matrix')}
                        className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer text-xs font-semibold ${
                          viewMode === 'matrix'
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        Jadual Matriks
                      </button>
                      <button
                        onClick={() => setViewMode('list')}
                        className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer text-xs font-semibold ${
                          viewMode === 'list'
                            ? 'bg-white text-slate-950 shadow-sm'
                            : 'text-slate-600 hover:text-slate-950'
                        }`}
                      >
                        Senarai Ringkas
                      </button>
                    </div>
                  </div>
                </div>

                {/* FORMAT JADUAL MATRIKS MINGGUAN GAYA APPLE (1px Outline to Fill) */}
                {viewMode === 'matrix' && (
                  <div className="p-1 overflow-x-auto lg:overflow-x-visible timetable-scroll-container">
                    <table className="w-full min-w-[760px] lg:min-w-0 table-fixed text-center border-separate border-spacing-1 sm:border-spacing-1.5 text-xs">
                      <thead>
                        <tr>
                          <th className="w-[54px] sm:w-[76px] p-1 sm:p-2 font-bold text-center text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-600 bg-slate-100/80 rounded-xl">
                            Hari
                          </th>
                          {PERIODS.map(p => (
                            <th
                              key={p.period}
                              className="p-1 sm:p-2 bg-slate-50 rounded-xl font-medium border border-slate-100/80"
                            >
                              <div className="font-extrabold text-slate-900 text-[10px] sm:text-[11px]">
                                <span className="sm:hidden">W{p.period}</span>
                                <span className="hidden sm:inline">Waktu {p.period}</span>
                              </div>
                              <div className="text-[9px] text-slate-400 font-medium whitespace-nowrap mt-0.5">
                                {p.start.slice(0, 2)}–{p.end.slice(0, 2)}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {DAYS.map(day => {
                          return (
                            <tr key={day}>
                              {/* Day Row Header */}
                              <td className="p-1 sm:p-2 bg-slate-50/90 rounded-xl align-middle text-center border border-slate-100">
                                <div className="font-black text-slate-900 text-[11px] sm:text-xs">
                                  {DAY_CODES[day] || day.slice(0, 3).toUpperCase()}
                                </div>
                                <div className="text-[9px] text-slate-400 font-medium hidden sm:block mt-0.5">
                                  {DAY_LABELS[day] || day}
                                </div>
                              </td>

                              {/* 10 Period Cells */}
                              {PERIODS.map(p => {
                                const availSlot = matrixData.availableMap[day]?.[p.start];
                                const conflictSlot = matrixData.conflictMap[day]?.[p.start];
                                const isSource =
                                  selectedSourceSlot?.day.toLowerCase() === day.toLowerCase() &&
                                  selectedSourceSlot?.time === p.start;
                                const isMentorConflict = Boolean(
                                  conflictSlot?.reasons?.some(r =>
                                    r.slot?.subject?.toLowerCase().includes('mentor')
                                  )
                                );
                                const isBreakConflict = Boolean(
                                  conflictSlot?.reasons?.some(r => r.type === 'break')
                                );
                                const isSelectedActive =
                                  activeSlotOption?.day === day && activeSlotOption?.time === p.start;

                                // 1. Available Slot Cell (Gaya Apple 1px Outline to Fill)
                                if (availSlot) {
                                  const validRooms = getFilteredRooms(availSlot.rooms);
                                  return (
                                    <td
                                      key={p.period}
                                      onClick={() => handleSelectSlot(availSlot)}
                                      className="p-0 align-middle"
                                      title={`Klik untuk pilih slot ${DAY_LABELS[day]} Waktu ${p.period}`}
                                    >
                                      <div
                                        className={`rounded-2xl p-2.5 min-h-[64px] transition-all duration-200 flex flex-col items-center justify-center cursor-pointer ${
                                          isSelectedActive
                                            ? 'bg-[#3f8ceb] text-white shadow-lg shadow-sky-500/20 scale-[1.03]'
                                            : 'bg-white border border-[#3f8ceb] text-[#3f8ceb] hover:bg-[#3f8ceb] hover:text-white hover:scale-[1.02] shadow-2xs group'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1 font-extrabold text-[11px] tracking-tight">
                                          <span
                                            className={`w-1.5 h-1.5 rounded-full ${
                                              isSelectedActive ? 'bg-white' : 'bg-[#3f8ceb] group-hover:bg-white'
                                            }`}
                                          />
                                          <span>{isSelectedActive ? 'DIPILIH' : 'LAPANG'}</span>
                                        </div>

                                        <div
                                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-lg mt-1 transition-colors ${
                                            isSelectedActive
                                              ? 'bg-white/20 text-white'
                                              : 'bg-slate-50 text-[#3f8ceb] group-hover:bg-white/20 group-hover:text-white'
                                          }`}
                                        >
                                          {validRooms.length} bilik
                                        </div>
                                      </div>
                                    </td>
                                  );
                                }

                                // 2. Source Slot Cell
                                if (isSource) {
                                  return (
                                    <td key={p.period} className="p-0 align-middle">
                                      <div className="bg-slate-950 text-white rounded-2xl p-2.5 min-h-[64px] flex flex-col items-center justify-center shadow-xs">
                                        <span className="font-bold text-[11px] text-white">Slot Asal</span>
                                        <span className="text-[10px] font-medium text-slate-400 mt-0.5">Diganti</span>
                                      </div>
                                    </td>
                                  );
                                }

                                // 3. Special: Mentor Mentee or Solat Jumaat break
                                if (isMentorConflict && conflictSlot) {
                                  return (
                                    <td key={p.period} className="p-0 align-middle">
                                      <div className="bg-slate-100 rounded-2xl p-2.5 min-h-[64px] flex flex-col items-center justify-center text-slate-600 text-[10px] leading-tight">
                                        <span className="font-bold text-slate-800">Mentor</span>
                                        <span className="font-bold text-slate-800">Mentee</span>
                                      </div>
                                    </td>
                                  );
                                }

                                if (isBreakConflict && conflictSlot) {
                                  return (
                                    <td
                                      key={p.period}
                                      className="p-0 align-middle"
                                      title="Waktu Rehat / Solat Jumaat (12:00 PM – 2:00 PM)"
                                    >
                                      <div className="bg-amber-50/70 border border-amber-200/70 rounded-2xl p-2.5 min-h-[64px] flex flex-col items-center justify-center text-amber-800 text-[10px] leading-tight">
                                        <span className="font-bold">Solat</span>
                                        <span className="font-bold">Jumaat</span>
                                      </div>
                                    </td>
                                  );
                                }

                                // 4. Conflict Cell
                                if (conflictSlot) {
                                  const reasonText = conflictSlot.reasons?.[0]?.message || 'Ada Kelas';
                                  return (
                                    <td key={p.period} className="p-0 align-middle" title={reasonText}>
                                      <div className="bg-slate-50 rounded-2xl p-2.5 min-h-[64px] flex flex-col items-center justify-center text-slate-400 text-[10px] leading-tight opacity-70">
                                        <span className="truncate max-w-[76px] font-medium text-slate-600">
                                          {reasonText.replace('Pensyarah', 'Pensy.')}
                                        </span>
                                      </div>
                                    </td>
                                  );
                                }

                                // 5. Empty / Out of bounds
                                return (
                                  <td key={p.period} className="p-0 align-middle">
                                    <div className="bg-slate-50/50 rounded-2xl min-h-[64px]" />
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* FORMAT SENARAI RINGKAS (LIST VIEW) */}
                {viewMode === 'list' && (
                  <div className="rounded-2xl overflow-hidden bg-slate-50 p-2">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="text-slate-600 font-bold">
                          <th className="p-3">Hari</th>
                          <th className="p-3">Waktu</th>
                          <th className="p-3">Tempoh</th>
                          <th className="p-3">Bilik Kosong</th>
                          <th className="p-3 text-right">Tindakan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/60">
                        {result.available.map((opt, idx) => {
                          const validRooms = getFilteredRooms(opt.rooms);
                          const isSelected =
                            activeSlotOption?.day === opt.day && activeSlotOption?.time === opt.time;
                          return (
                            <tr
                              key={idx}
                              onClick={() => handleSelectSlot(opt)}
                              className={`hover:bg-white rounded-xl transition-all cursor-pointer ${
                                isSelected ? 'bg-white font-bold shadow-sm' : ''
                              }`}
                            >
                              <td className="p-3 font-semibold text-slate-900">{DAY_LABELS[opt.day] || opt.day}</td>
                              <td className="p-3 font-semibold text-slate-800">{formatTime(opt.time)} – {formatTime(opt.timeEnd)}</td>
                              <td className="p-3 text-slate-500">{opt.periodLabel}</td>
                              <td className="p-3 text-[#3f8ceb] font-semibold">{validRooms.length} bilik fizikal</td>
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); handleSelectSlot(opt); }}
                                  className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-xl hover:bg-black hover:scale-[1.02] transition-all cursor-pointer"
                                >
                                  Pilih
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* EXPANDABLE DETAILS & ROOM SELECTOR PANEL */}
                {activeSlotOption && (
                  <div
                    ref={detailsPanelRef}
                    className="mt-6 p-6 sm:p-8 rounded-3xl bg-slate-50 space-y-5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80">
                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-[#3f8ceb] bg-sky-100/70 px-3 py-1 rounded-full">
                          ✓ Slot Dipilih
                        </span>
                        <h3 className="text-base font-extrabold text-slate-950 mt-1">
                          {DAY_LABELS[activeSlotOption.day] || activeSlotOption.day}, {formatTime(activeSlotOption.time)} – {formatTime(activeSlotOption.timeEnd)} ({activeSlotOption.periodLabel})
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isOwnerAuthorized && (
                          <button
                            type="button"
                            onClick={() => setIsKptmModalOpen(true)}
                            className="h-10 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                          >
                            <img
                              src="/icons/kptm_logo.png"
                              alt="KPTM"
                              className="w-4 h-4 object-contain shrink-0"
                            />
                            <span>Borang Rasmi KPTM</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyMemo('whatsapp')}
                          className="h-10 px-4 bg-[#29a71a] hover:bg-[#239217] text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <img
                            src="/icons/whatsapp.png"
                            alt="WhatsApp"
                            className="w-4 h-4 object-contain shrink-0"
                          />
                          <span>{copiedPlatform === 'whatsapp' ? '✓ WhatsApp Disalin!' : 'Salin Memo WhatsApp'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMemo('telegram')}
                          className="h-10 px-4 bg-[#229ED9] hover:bg-[#1c8cc2] text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                        >
                          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                            <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                          </svg>
                          <span>{copiedPlatform === 'telegram' ? '✓ Telegram Disalin!' : 'Salin Memo Telegram'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Room Selector Inside Panel */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800">
                          Pilih Bilik Kosong ({getFilteredRooms(activeSlotOption.rooms).length} pilihan):
                        </span>

                        <div className="flex items-center gap-2">
                          <select
                            value={roomCategoryFilter}
                            onChange={e => setRoomCategoryFilter(e.target.value)}
                            className="h-8 px-2.5 bg-white rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#3f8ceb]"
                          >
                            <option value="all">Semua Kategori</option>
                            <option value="lab">Makmal Komputer</option>
                            <option value="lecture">Bilik Kuliah</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Cari bilik..."
                            value={roomSearchQuery}
                            onChange={e => setRoomSearchQuery(e.target.value)}
                            className="h-8 px-3 bg-white rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3f8ceb] w-32"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-3 bg-white rounded-2xl shadow-2xs">
                        {getFilteredRooms(activeSlotOption.rooms).length === 0 ? (
                          <span className="text-xs text-slate-400 p-2">Tiada bilik fizikal sepadan.</span>
                        ) : (
                          getFilteredRooms(activeSlotOption.rooms).map(room => (
                            <button
                              key={room.id}
                              onClick={() => setSelectedRoomName(room.name)}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                selectedRoomName === room.name
                                  ? 'bg-slate-900 text-white shadow-xs scale-[1.02]'
                                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                              }`}
                            >
                              {room.name}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Preview of Memo */}
                    <div className="p-4 sm:p-5 bg-white rounded-2xl shadow-2xs text-xs text-slate-700 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                        <div className="font-extrabold text-slate-950">CADANGAN KELAS GANTI</div>
                        <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includeOriginalSlotInMemo}
                            onChange={e => setIncludeOriginalSlotInMemo(e.target.checked)}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                          />
                          <span>Sertakan Slot Asal</span>
                        </label>
                      </div>
                      <div>• Pensyarah: {teacher?.name}</div>
                      <div>• Kelas: {className}</div>
                      <div>• Subjek: {selectedSourceSlot?.subject}</div>
                      {includeOriginalSlotInMemo && (
                        <div>• Slot Asal: {selectedSourceSlot ? formatSlot(selectedSourceSlot) : ''}</div>
                      )}
                      <div>• Slot Ganti: {DAY_LABELS[activeSlotOption.day] || activeSlotOption.day}, {formatTime(activeSlotOption.time)} – {formatTime(activeSlotOption.timeEnd)}</div>
                      <div>• Lokasi Ganti: <span className="font-bold text-slate-950">{selectedRoomName || 'Bilik Kosong'}</span></div>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* =================== 2. MOD LANJUTAN (MULTI-CLASS PLANNER) ================ */}
      {/* ========================================================================= */}
      {plannerMode === 'multi' && (
        <div className="space-y-8 print:hidden">
          {/* Top Lecturer Selector for Multi-Planner */}
          <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="space-y-0.5">
                <h2 className="text-base font-bold text-slate-950">
                  Langkah 1: Pilih Pensyarah
                </h2>
                <p className="text-xs text-slate-500">
                  Pilih pensyarah untuk memuatkan senarai semua sesi kelas yang diajar.
                </p>
              </div>
              {teacher && (
                <span className="text-xs font-semibold text-[#3f8ceb] bg-sky-50 px-3 py-1 rounded-full">
                  {allTeacherSlots.length} sesi mengajar ditemui
                </span>
              )}
            </div>

            <div className="max-w-md space-y-1.5">
              <label htmlFor="multi-select-teacher" className="text-xs font-semibold text-slate-800">
                Nama Pensyarah
              </label>
              <select
                id="multi-select-teacher"
                value={teacherName}
                onChange={e => handleTeacherChange(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 focus:outline-none focus:border-slate-400 transition-colors cursor-pointer"
              >
                <option value="">Pilih Pensyarah</option>
                {teacherNames.map(name => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* Multi-Slot Picker Checkboxes */}
          {teacher && allTeacherSlots.length > 0 && (
            <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <h2 className="text-base font-bold text-slate-950">
                    Langkah 2: Pilih Sesi-Sesi Asal yang Ingin Diganti ({selectedMultiKeys.length} dipilih)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Tandakan 2, 3, atau lebih kelas yang anda ingin susun jadual gantinya secara serentak.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllTeacherSlots}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                  >
                    Pilih Semua
                  </button>
                  {selectedMultiKeys.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllMultiSelections}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold transition-all cursor-pointer"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
              </div>

              {/* Slot Table */}
              <div className="overflow-x-auto lg:overflow-x-visible rounded-2xl border border-slate-100">
                <table className="w-full table-fixed text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-slate-700 font-bold">
                      <th className="py-3 px-3 w-12 text-center">
                        <input
                          type="checkbox"
                          checked={allTeacherSlots.length > 0 && selectedMultiKeys.length === allTeacherSlots.length}
                          onChange={(e) => {
                            if (e.target.checked) {
                              selectAllTeacherSlots();
                            } else {
                              clearAllMultiSelections();
                            }
                          }}
                          className="w-5 h-5 rounded-md accent-[#3f8ceb] text-[#3f8ceb] focus:ring-0 cursor-pointer"
                          title="Pilih Semua"
                        />
                      </th>
                      <th className="py-3 px-3 w-40 sm:w-48">Kod Kelas / Seksyen</th>
                      <th className="py-3 px-3 w-40 sm:w-48">Subjek</th>
                      <th className="py-3 px-3 w-48 sm:w-56">Hari & Waktu Asal</th>
                      <th className="py-3 px-2 w-16 sm:w-20 text-center">Durasi</th>
                      <th className="py-3 px-3 w-36 sm:w-44">Bilik Asal</th>
                      <th className="py-3 px-3 w-24 sm:w-28 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {allTeacherSlots.map((slot) => {
                      const key = `${slot.day}-${slot.time}-${slot.timeEnd}-${slot.subject}-${slot.class}`;
                      const isChecked = selectedMultiKeys.includes(key);
                      const diff = (timeToMinutes(slot.timeEnd) - timeToMinutes(slot.time)) / 60;
                      const duration = Math.max(1, Math.round(diff));

                      return (
                        <tr
                          key={key}
                          onClick={() => toggleMultiSlotSelection(slot)}
                          className={`cursor-pointer transition-colors select-none active:bg-sky-100/60 ${
                            isChecked
                              ? 'bg-sky-50/70 hover:bg-sky-50/90'
                              : 'bg-white hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3.5 px-3 text-center">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleMultiSlotSelection(slot)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-5 h-5 rounded-md accent-[#3f8ceb] text-[#3f8ceb] focus:ring-0 cursor-pointer"
                              aria-label={`Pilih ${slot.class || slot.subject}`}
                            />
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            {slot.class || <span className="text-slate-400 italic font-medium">Sesi Khas</span>}
                          </td>
                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {slot.subject}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            <span className="font-semibold text-slate-800">{DAY_LABELS[slot.day] || slot.day}</span>, {formatTime(slot.time)} – {formatTime(slot.timeEnd)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className="inline-block px-2.5 py-0.5 bg-slate-100 text-slate-700 font-semibold rounded-md text-[11px]">
                              {duration} Jam
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {slot.classroom ? (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold shadow-2xs ${
                                  parseRoomBadge(slot.classroom).bgClass
                                } ${parseRoomBadge(slot.classroom).textClass}`}
                              >
                                <img
                                  src={parseRoomBadge(slot.classroom).iconUrl}
                                  alt=""
                                  className="w-3.5 h-3.5 object-contain shrink-0 inline-block"
                                />
                                <span>{parseRoomBadge(slot.classroom).code}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 text-xs italic">Tiada Bilik</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            {isChecked ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3f8ceb] bg-sky-100/80 px-2.5 py-0.5 rounded-full">
                                ✓ Dipilih
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Belum dipilih
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Step 3: Detailed Interactive Planner for Selected Slots */}
          {selectedMultiKeys.length > 0 && (
            <section className="bg-white rounded-3xl p-5 sm:p-7 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base font-bold text-slate-950">
                      Langkah 3: Tetapkan Waktu & Bilik Ganti ({selectedMultiKeys.length} Sesi)
                    </h2>
                    {totalCollisionsCount === 0 ? (
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 shadow-2xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1">
                        ✓ Bebas Konflik (Pensyarah, Pelajar & Bilik)
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-rose-700 bg-rose-50 shadow-2xs px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        <span>{totalCollisionsCount} Pertembungan Dikesan</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    Klik mana-mana sesi untuk ubah waktu, hari, atau bilik ganti secara manual.
                  </p>
                </div>

                <div className="flex items-center flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={toggleAllMultiExpanded}
                    className="h-9 px-3 rounded-xl text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-all inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <svg
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                        allMultiExpanded ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                    <span>{allMultiExpanded ? 'Tutup Semua' : 'Buka Semua'}</span>
                  </button>
                  {multiTotalVariants > 1 && (
                    <span className="bg-slate-100 text-slate-700 border border-slate-200/80 px-2.5 py-1.5 rounded-xl text-[11px] font-bold">
                      Variasi {multiVariantIndex + 1} / {multiTotalVariants}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const selectedSlots = allTeacherSlots.filter(s => {
                        const k = `${s.day}-${s.time}-${s.timeEnd}-${s.subject}-${s.class}`;
                        return selectedMultiKeys.includes(k);
                      });
                      const nextVariant =
                        multiTotalVariants > 1
                          ? (multiVariantIndex + 1) % multiTotalVariants
                          : multiVariantIndex + 1;
                      applySmartDistribution(selectedSlots, nextVariant);
                    }}
                    disabled={autoPlanningLoading}
                    className="h-9 px-3.5 bg-[#3f8ceb] hover:bg-[#3280e2] text-white rounded-xl text-xs font-semibold shadow-xs hover:scale-[1.02] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {autoPlanningLoading ? (
                      <>
                        <svg className="animate-spin h-3.5 w-3.5 text-white shrink-0" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        <span>Menyusun...</span>
                      </>
                    ) : (
                      <>
                        <img
                          src="/icons/sparkles.png"
                          alt=""
                          className="w-4 h-4 object-contain shrink-0"
                        />
                        <span>Susun Semula Pintar</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Assignment Cards List (Collapsible Accordion, collapsed by default) */}
              <div className="space-y-2.5">
                {selectedMultiKeys.map((key, idx) => {
                  const plan = multiPlans[key];
                  if (!plan) return null;
                  const slot = plan.sourceSlot;
                  const collisions = multiPlanCollisions[key] || [];
                  const hasConflict = collisions.length > 0;
                  const isExpanded = expandedMultiKeys.includes(key);
                  const isLab = plan.originalCategory === 'lab';
                  const isLecture = plan.originalCategory === 'lecture';
                  const isOnline = plan.originalCategory === 'online';
                  const targetRoomBadge = parseRoomBadge(plan.targetRoom || '');

                  return (
                    <div
                      key={key}
                      className={`rounded-2xl border transition-all overflow-hidden ${
                        hasConflict
                          ? 'border-rose-200 bg-rose-50/20'
                          : isExpanded
                          ? 'border-slate-300/90 bg-white shadow-[0_4px_20px_-4px_rgba(0,0,0,0.06)]'
                          : 'border-slate-200/70 bg-white hover:border-slate-300'
                      }`}
                    >
                      {/* Collapsible Compact Summary Header */}
                      <button
                        type="button"
                        onClick={() => toggleExpandedMultiKey(key)}
                        aria-expanded={isExpanded}
                        className="w-full px-4 py-3 text-left flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 cursor-pointer hover:bg-slate-50/70 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-slate-900 text-white font-bold text-[11px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-950 truncate">
                                {slot.class} — {slot.subject}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Asal: {DAY_LABELS[slot.day] || slot.day}, {formatTime(slot.time)} – {formatTime(slot.timeEnd)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center flex-wrap lg:flex-nowrap gap-2 shrink-0 pl-8 lg:pl-0">
                          {/* Assigned Replacement Summary Chip */}
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100/90 text-slate-800 text-[11px] font-semibold">
                            <span className="text-slate-400">→</span>
                            <span>
                              {DAY_LABELS[plan.targetDay] || plan.targetDay}, {formatTime(plan.targetTimeStart)} – {formatTime(plan.targetTimeEnd)}
                            </span>
                          </span>

                          {/* Target Room Badge */}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold ${targetRoomBadge.bgClass} ${targetRoomBadge.textClass}`}
                            title={plan.targetRoom}
                          >
                            <img
                              src={targetRoomBadge.iconUrl}
                              alt=""
                              className="w-3 h-3 object-contain shrink-0"
                            />
                            <span>{targetRoomBadge.code || plan.targetRoom || 'Tiada Bilik'}</span>
                          </span>

                          {/* Conflict / Clear Pill */}
                          {hasConflict ? (
                            <span className="text-[11px] font-bold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5 shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              <span>{collisions.length} Konflik</span>
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 shrink-0">
                              <span>✓ Bebas</span>
                            </span>
                          )}

                          {/* Expand/Collapse Indicator */}
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 pl-1">
                            <span className="hidden sm:inline">{isExpanded ? 'Tutup' : 'Ubah'}</span>
                            <svg
                              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                            </svg>
                          </span>
                        </div>
                      </button>

                      {/* Collapsible Expanded Editor Body */}
                      {isExpanded && (
                        <div className="px-4 sm:px-5 pb-5 pt-4 border-t border-slate-100 bg-slate-50/30 space-y-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            {isLab && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 rounded-md">
                                <img src="/icons/makmal-komputer.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0 inline-block" />
                                <span>Makmal Asal: {slot.classroom || 'Makmal Asal'}</span>
                              </span>
                            )}
                            {isLecture && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-md">
                                <img src="/icons/bilik-kuliah.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0 inline-block" />
                                <span>Bilik Kuliah Asal: {slot.classroom || 'Bilik Asal'}</span>
                              </span>
                            )}
                            {isOnline && (
                              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-sky-800 bg-sky-50 border border-sky-200/80 px-2 py-0.5 rounded-md">
                                <img src="/icons/online.png" alt="" className="w-3.5 h-3.5 object-contain shrink-0 inline-block" />
                                <span>Atas Talian</span>
                              </span>
                            )}
                          </div>

                          {hasConflict && (
                            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200/80 text-[11px] text-rose-800 space-y-1">
                              <div className="font-bold text-rose-900">Sebab Pertembungan Dikesan:</div>
                              <ul className="list-disc list-inside space-y-0.5">
                                {collisions.map((reason, rIdx) => (
                                  <li key={rIdx}>{reason}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Quick Suggestions Chips Across Different Days */}
                          {plan.suggestions && plan.suggestions.length > 0 && (
                            <div className="p-3 bg-white rounded-2xl border border-slate-200/70 space-y-2">
                              <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-slate-700 flex items-center gap-1.5">
                                  <span>Cadangan {isLab ? 'Makmal' : 'Bilik'} Lapang Merentas Hari</span>
                                  <span className="text-[10px] font-medium text-slate-400">
                                    ({plan.suggestions.length} hari alternatif)
                                  </span>
                                </span>
                                <span className="text-[10px] text-slate-400 hidden sm:inline">
                                  Klik mana-mana cadangan untuk guna terus
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {plan.suggestions.map((sug) => {
                                  const isSelected = plan.targetDay === sug.day && plan.targetPeriod === sug.period;
                                  return (
                                    <button
                                      key={`${sug.day}-${sug.period}`}
                                      type="button"
                                      onClick={() => applySuggestionToSlot(key, sug)}
                                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border cursor-pointer flex items-center gap-1.5 ${
                                        isSelected
                                          ? 'bg-slate-900 text-white border-slate-900 shadow-xs scale-[1.01]'
                                          : 'bg-white hover:bg-sky-50/60 text-slate-800 border-slate-200/80 hover:border-[#3f8ceb]'
                                      }`}
                                    >
                                      <span>{DAY_LABELS[sug.day] || sug.day}, {formatTime(sug.timeStart)}</span>
                                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-bold ${
                                        isSelected ? 'bg-slate-800 text-sky-300' : 'bg-slate-100 text-slate-600'
                                      }`}>
                                        {sug.roomName}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Card Inputs: Target Day, Period/Time, Duration, and Room */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
                            {/* 1. Target Day */}
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-700">Hari Ganti Baharu</label>
                              <select
                                value={plan.targetDay}
                                onChange={e => updateMultiPlanField(key, 'targetDay', e.target.value)}
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                              >
                                {DAYS.map(d => (
                                  <option key={d} value={d}>
                                    {DAY_LABELS[d]}
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* 2. Target Period / Start Time */}
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-700">Waktu Mula Ganti</label>
                              <select
                                value={plan.targetPeriod}
                                onChange={e => updateMultiPlanField(key, 'targetPeriod', Number(e.target.value))}
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                              >
                                {PERIODS.map(p => (
                                  <option key={p.period} value={p.period}>
                                    Waktu {p.period} ({p.start.slice(0, 2)}:00)
                                  </option>
                                ))}
                              </select>
                            </div>

                            {/* 3. Duration */}
                            <div className="space-y-1">
                              <label className="text-[11px] font-semibold text-slate-700">Tempoh Sesi</label>
                              <select
                                value={plan.durationHours}
                                onChange={e => updateMultiPlanField(key, 'durationHours', Number(e.target.value))}
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                              >
                                {[1, 2, 3].map(dur => {
                                  const clampedPeriod = Math.min(plan.targetPeriod, 11 - dur);
                                  const startHour = clampedPeriod + 7;
                                  const endHour = startHour + dur;
                                  const startStr = `${String(startHour).padStart(2, '0')}:00`;
                                  const endStr = `${String(endHour).padStart(2, '0')}:00`;
                                  return (
                                    <option key={dur} value={dur}>
                                      {dur} Jam ({formatTime(startStr)} - {formatTime(endStr)})
                                    </option>
                                  );
                                })}
                              </select>
                            </div>

                            {/* 4. Target Room */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between">
                                <label className="text-[11px] font-semibold text-slate-700">
                                  {isLab ? 'Makmal Komputer' : 'Bilik Ganti'}
                                </label>
                                <button
                                  type="button"
                                  onClick={() => fetchRoomsForMultiItem(key)}
                                  className="text-[10px] font-bold text-[#3f8ceb] hover:underline cursor-pointer"
                                >
                                  {plan.loadingRooms ? 'Menyemak...' : 'Semak Bilik'}
                                </button>
                              </div>
                              <select
                                value={plan.targetRoom}
                                onChange={e => updateMultiPlanField(key, 'targetRoom', e.target.value)}
                                className="w-full h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:border-slate-400 cursor-pointer"
                              >
                                {plan.availableRooms && plan.availableRooms.length > 0 ? (
                                  plan.availableRooms.map(r => (
                                    <option key={r.name} value={r.name}>
                                      ✓ {r.name} {r.category === 'lab' ? '(Makmal Kosong)' : r.category === 'lecture' ? '(Bilik Kosong)' : ''}
                                    </option>
                                  ))
                                ) : isLab ? (
                                  <>
                                    <option value={slot.classroom || 'MAKMAL KOMPUTER 1-01'}>
                                      {slot.classroom || 'MAKMAL KOMPUTER 1-01'}
                                    </option>
                                    {KPTM_MAKMAL_KOMPUTER.map(mk => (
                                      <option key={mk} value={mk}>
                                        {mk}
                                      </option>
                                    ))}
                                  </>
                                ) : (
                                  <>
                                    <option value={slot.classroom || 'BILIK KULIAH 1-01'}>
                                      {slot.classroom || 'BILIK KULIAH 1-01'}
                                    </option>
                                    {KPTM_BILIK_KULIAH.map(bk => (
                                      <option key={bk} value={bk}>
                                        {bk}
                                      </option>
                                    ))}
                                  </>
                                )}
                              </select>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Step 4: Unified Visual Matrix Timetable for Multi-Class Plan */}
          {selectedMultiKeys.length > 0 && (
            <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <h2 className="text-base font-bold text-slate-950">
                    Langkah 4: Pratonton Visual Matriks Jadual Ganti
                  </h2>
                  <p className="text-xs text-slate-500">
                    {showOriginalSchedule
                      ? 'Paparan gabungan jadual asal pensyarah dan semua kelas ganti yang dirancang pada grid mingguan.'
                      : 'Paparan fokus kelas ganti yang dirancang sahaja (jadual asal disembunyikan buat sementara).'}
                  </p>
                </div>

                {/* Compact Legend */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setShowOriginalSchedule(prev => !prev)}
                    aria-pressed={showOriginalSchedule}
                    aria-label={
                      showOriginalSchedule
                        ? 'Sembunyikan jadual asal pada matriks'
                        : 'Paparkan semula jadual asal pada matriks'
                    }
                    title={
                      showOriginalSchedule
                        ? 'Klik untuk sembunyikan jadual asal'
                        : 'Klik untuk paparkan semula jadual asal'
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border transition-colors cursor-pointer select-none ${
                      showOriginalSchedule
                        ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700 border-slate-200/80'
                        : 'bg-white hover:bg-slate-50 text-slate-400 border-dashed border-slate-300'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                        showOriginalSchedule ? 'bg-slate-400' : 'bg-slate-300'
                      }`}
                    />
                    <span className={showOriginalSchedule ? '' : 'line-through decoration-slate-300'}>
                      Jadual Asal
                    </span>
                    {showOriginalSchedule ? (
                      <svg
                        className="w-3.5 h-3.5 text-slate-500 shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                        />
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                        />
                      </svg>
                    ) : (
                      <svg
                        className="w-3.5 h-3.5 text-slate-400 shrink-0"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                        />
                      </svg>
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200/80">
                    <span className="w-2 h-2 rounded-full bg-[#3f8ceb]" />
                    <span>Kelas Ganti Baharu</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/80">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <span>Solat Jumaat</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200/80">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>Konflik</span>
                  </span>
                </div>
              </div>

              {/* Multi Matrix Timetable */}
              <div className="p-1 overflow-x-auto lg:overflow-x-visible timetable-scroll-container">
                <table className="w-full min-w-[760px] lg:min-w-0 table-fixed text-left border-separate border-spacing-1 sm:border-spacing-1.5 text-xs">
                  <thead>
                    <tr>
                      <th className="w-[54px] sm:w-[76px] p-1 sm:p-2 font-bold text-center text-[10px] sm:text-[11px] uppercase tracking-wider text-slate-600 bg-slate-100/80 rounded-xl">
                        Hari
                      </th>
                      {PERIODS.map(p => (
                        <th
                          key={p.period}
                          className="p-1 sm:p-2 bg-slate-50 rounded-xl font-medium text-center border border-slate-100/80"
                        >
                          <div className="font-extrabold text-slate-900 text-[10px] sm:text-[11px]">
                            <span className="sm:hidden">W{p.period}</span>
                            <span className="hidden sm:inline">Waktu {p.period}</span>
                          </div>
                          <div className="text-[9px] text-slate-400 font-medium whitespace-nowrap mt-0.5">
                            {p.start.slice(0, 2)}–{p.end.slice(0, 2)}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {DAYS.map(day => {
                      const plannedOnDay = selectedMultiKeys
                        .map((k, i) => ({ item: multiPlans[k], idx: i + 1 }))
                        .filter((entry): entry is { item: MultiPlannedSlotItem; idx: number } =>
                          Boolean(entry.item && entry.item.targetDay === day)
                        )
                        .map(entry => {
                          const startP = Math.max(1, Math.min(10, entry.item.targetPeriod));
                          const dur = Math.max(1, Math.min(11 - startP, entry.item.durationHours || 1));
                          return {
                            ...entry,
                            startP,
                            endP: startP + dur - 1,
                          };
                        });

                      const existingOnDay = showOriginalSchedule
                        ? (teacher?.slots || [])
                            .filter(s => s.day.toLowerCase() === day.toLowerCase())
                            .map(slot => {
                              const sMin = timeToMinutes(slot.time);
                              const eMin = timeToMinutes(slot.timeEnd || slot.time);
                              const startP = Math.max(1, Math.min(10, Math.floor(sMin / 60) - 7));
                              const dur = Math.max(
                                1,
                                Math.min(11 - startP, Math.round((eMin - sMin) / 60) || 1)
                              );
                              return {
                                slot,
                                startP,
                                endP: startP + dur - 1,
                              };
                            })
                        : [];

                      const getAtPeriod = (periodNum: number) => ({
                        planned: plannedOnDay.filter(x => x.startP <= periodNum && periodNum <= x.endP),
                        existing: existingOnDay.filter(x => x.startP <= periodNum && periodNum <= x.endP),
                        isPrayer: day === 'Friday' && periodNum >= 5 && periodNum <= 6,
                      });

                      let nextAvailableP = 1;

                      return (
                        <tr key={day}>
                          <td className="p-1 sm:p-2 bg-slate-50/90 rounded-xl align-middle text-center border border-slate-100">
                            <div className="font-black text-slate-900 text-[11px] sm:text-xs">
                              {DAY_CODES[day] || day.slice(0, 3).toUpperCase()}
                            </div>
                            <div className="text-[9px] text-slate-400 font-medium hidden sm:block mt-0.5">
                              {DAY_LABELS[day] || day}
                            </div>
                          </td>

                          {PERIODS.map(p => {
                            if (p.period < nextAvailableP) {
                              return null;
                            }

                            const atP = getAtPeriod(p.period);
                            const isEmpty =
                              atP.planned.length === 0 && atP.existing.length === 0 && !atP.isPrayer;

                            if (isEmpty) {
                              nextAvailableP = p.period + 1;
                              return (
                                <td key={p.period} className="p-0 align-top">
                                  <div className="min-h-[86px] sm:min-h-[92px] rounded-xl bg-slate-50/50 border border-dashed border-slate-200/40 hover:bg-slate-50 transition-colors flex items-center justify-center">
                                    <span className="text-[10px] text-slate-300 font-mono">—</span>
                                  </div>
                                </td>
                              );
                            }

                            // Case A: Single clean replacement slot starting at p with zero overlap across its full span
                            if (
                              atP.planned.length === 1 &&
                              atP.existing.length === 0 &&
                              !atP.isPrayer &&
                              atP.planned[0].startP === p.period
                            ) {
                              const singlePlan = atP.planned[0];
                              let canSpan = true;
                              for (let q = singlePlan.startP; q <= singlePlan.endP; q += 1) {
                                const atQ = getAtPeriod(q);
                                if (atQ.planned.length !== 1 || atQ.existing.length > 0 || atQ.isPrayer) {
                                  canSpan = false;
                                  break;
                                }
                              }
                              if (canSpan) {
                                const span = singlePlan.endP - singlePlan.startP + 1;
                                nextAvailableP = p.period + span;
                                const hasConflict =
                                  (multiPlanCollisions[singlePlan.item.key] || []).length > 0;
                                const roomBadge = parseRoomBadge(singlePlan.item.targetRoom);

                                return (
                                  <td key={p.period} colSpan={span} className="p-0 align-top">
                                    <div
                                      className={`rounded-xl p-2 sm:p-2.5 min-h-[86px] sm:min-h-[92px] h-full shadow-2xs border flex flex-col justify-between transition-all ${
                                        hasConflict
                                          ? 'bg-rose-50 border-rose-300 text-rose-950'
                                          : 'bg-sky-50/70 border-sky-200/80 text-slate-900 hover:shadow-md'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[9.5px] font-extrabold bg-[#3f8ceb] text-white px-1.5 py-0.5 rounded leading-none">
                                          #{singlePlan.idx}
                                        </span>
                                        <span
                                          className="text-[9.5px] font-bold text-slate-700 truncate"
                                          title={singlePlan.item.sourceSlot.class}
                                        >
                                          {singlePlan.item.sourceSlot.class}
                                        </span>
                                        {span > 1 && (
                                          <span className="text-[8.5px] font-extrabold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200/60 leading-none">
                                            {span}J
                                          </span>
                                        )}
                                      </div>

                                      <div
                                        className="font-bold text-[10px] sm:text-[11px] leading-snug line-clamp-2 break-words my-0.5"
                                        title={singlePlan.item.sourceSlot.subject}
                                      >
                                        {singlePlan.item.sourceSlot.subject}
                                      </div>

                                      <div className="flex items-center justify-between gap-1">
                                        <span
                                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[9px] sm:text-[9.5px] font-bold shadow-2xs ${roomBadge.bgClass} ${roomBadge.textClass} max-w-full leading-tight`}
                                        >
                                          <img
                                            src={roomBadge.iconUrl}
                                            alt=""
                                            className="w-3 h-3 object-contain shrink-0 inline-block"
                                          />
                                          <span className="truncate">{roomBadge.code}</span>
                                        </span>

                                        {hasConflict && (
                                          <span className="text-[8.5px] font-bold text-rose-700 bg-rose-100 shadow-2xs px-1.5 py-0.5 rounded shrink-0">
                                            ⚠️ Konflik
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  </td>
                                );
                              }
                            }

                            // Case B: Single clean existing teacher slot starting at p with zero overlap
                            if (
                              atP.planned.length === 0 &&
                              atP.existing.length === 1 &&
                              !atP.isPrayer &&
                              atP.existing[0].startP === p.period
                            ) {
                              const singleExisting = atP.existing[0];
                              let canSpan = true;
                              for (let q = singleExisting.startP; q <= singleExisting.endP; q += 1) {
                                const atQ = getAtPeriod(q);
                                if (atQ.planned.length > 0 || atQ.existing.length !== 1 || atQ.isPrayer) {
                                  canSpan = false;
                                  break;
                                }
                              }
                              if (canSpan) {
                                const span = singleExisting.endP - singleExisting.startP + 1;
                                nextAvailableP = p.period + span;
                                const roomBadge = parseRoomBadge(singleExisting.slot.classroom);

                                return (
                                  <td key={p.period} colSpan={span} className="p-0 align-top">
                                    <div className="rounded-xl p-2 sm:p-2.5 min-h-[86px] sm:min-h-[92px] h-full bg-slate-100/80 border border-slate-200/80 text-slate-600 flex flex-col justify-between">
                                      <div className="flex items-center justify-between gap-1">
                                        <span className="text-[8.5px] font-bold uppercase tracking-wide bg-slate-200/80 text-slate-600 px-1.5 py-0.5 rounded leading-none">
                                          Asal
                                        </span>
                                        {singleExisting.slot.class && (
                                          <span
                                            className="text-[9px] font-semibold text-slate-500 truncate"
                                            title={singleExisting.slot.class}
                                          >
                                            {singleExisting.slot.class}
                                          </span>
                                        )}
                                      </div>
                                      <div
                                        className="font-semibold text-[10px] text-slate-700 leading-snug line-clamp-2 break-words my-0.5"
                                        title={singleExisting.slot.subject}
                                      >
                                        {singleExisting.slot.subject}
                                      </div>
                                      <div>
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/80 text-slate-500 text-[9px] font-semibold max-w-full truncate">
                                          {roomBadge.code}
                                        </span>
                                      </div>
                                    </div>
                                  </td>
                                );
                              }
                            }

                            // Case C: Clean Friday Solat Jumaat break (W5-6)
                            if (day === 'Friday' && p.period === 5) {
                              let cleanPrayer = true;
                              for (let q = 5; q <= 6; q += 1) {
                                const atQ = getAtPeriod(q);
                                if (atQ.planned.length > 0 || atQ.existing.length > 0) {
                                  cleanPrayer = false;
                                  break;
                                }
                              }
                              if (cleanPrayer) {
                                nextAvailableP = 7;
                                return (
                                  <td key={p.period} colSpan={2} className="p-0 align-top">
                                    <div className="rounded-xl p-2 sm:p-2.5 min-h-[86px] sm:min-h-[92px] h-full bg-amber-50/70 border border-amber-200/80 text-amber-800 flex flex-col items-center justify-center text-center">
                                      <span className="text-[11px] font-bold">Solat Jumaat</span>
                                      <span className="text-[9.5px] text-amber-700 mt-0.5">
                                        12:00 PM – 2:00 PM (Waktu Rehat)
                                      </span>
                                    </div>
                                  </td>
                                );
                              }
                            }

                            // Case D: Overlap / Collision / Partial cell (render 1 column showing all items)
                            nextAvailableP = p.period + 1;
                            const cellHasCollision =
                              atP.planned.length > 1 ||
                              (atP.planned.length > 0 && (atP.existing.length > 0 || atP.isPrayer)) ||
                              atP.planned.some(pl => (multiPlanCollisions[pl.item.key] || []).length > 0);

                            return (
                              <td key={p.period} className="p-0 align-top">
                                <div
                                  className={`rounded-xl p-1.5 min-h-[86px] sm:min-h-[92px] h-full border flex flex-col gap-1 justify-center ${
                                    cellHasCollision
                                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                                      : atP.isPrayer
                                      ? 'bg-amber-50/70 border-amber-200/80 text-amber-800'
                                      : 'bg-slate-100/80 border-slate-200/80 text-slate-700'
                                  }`}
                                >
                                  {atP.planned.map(pl => (
                                    <div
                                      key={pl.item.key}
                                      className="px-1.5 py-0.5 rounded bg-sky-100/90 text-sky-950 text-[9px] font-bold truncate"
                                      title={`#${pl.idx} ${pl.item.sourceSlot.class} — ${pl.item.sourceSlot.subject}`}
                                    >
                                      #{pl.idx} {pl.item.sourceSlot.class}
                                    </div>
                                  ))}
                                  {atP.existing.map((ex, eIdx) => (
                                    <div
                                      key={eIdx}
                                      className="px-1.5 py-0.5 rounded bg-slate-200/90 text-slate-700 text-[9px] font-semibold truncate"
                                      title={`Asal: ${ex.slot.subject} (${ex.slot.class || 'Tiada kelas'})`}
                                    >
                                      Asal: {ex.slot.class || ex.slot.subject}
                                    </div>
                                  ))}
                                  {atP.isPrayer && (
                                    <div className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold text-center">
                                      Solat Jumaat
                                    </div>
                                  )}
                                  {cellHasCollision && (
                                    <div className="text-[8.5px] font-extrabold text-rose-700 text-center">
                                      ⚠️ Konflik
                                    </div>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Step 5: Summary Table & Download Actions */}
          {selectedMultiKeys.length > 0 && (
            <section className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_4px_24px_-4px_rgba(0,0,0,0.04)] space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
                <div className="space-y-0.5">
                  <h2 className="text-base font-bold text-slate-950">
                    Langkah 5: Ringkasan & Muat Turun Jadual Ganti
                  </h2>
                  <p className="text-xs text-slate-500">
                    Semak senarai penuh kelas ganti dan eksport ke pelbagai format dokumen rasmi atau salin memo.
                  </p>
                </div>

                {/* Export / Download Buttons Bar */}
                <div className="flex flex-wrap items-center gap-2">
                  {isOwnerAuthorized && (
                    <button
                      type="button"
                      onClick={() => setIsKptmModalOpen(true)}
                      className="h-10 px-4 bg-[#3f8ceb] hover:bg-[#3280e2] text-white rounded-xl text-xs font-bold shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                    >
                      <img
                        src="/icons/kptm_logo.png"
                        alt="KPTM"
                        className="w-4 h-4 object-contain shrink-0 bg-white rounded-full p-0.5"
                      />
                      <span>Borang Rasmi KPTM</span>
                    </button>
                  )}

                  <button
                    onClick={handlePrintSchedule}
                    className="h-10 px-4 bg-slate-900 hover:bg-black text-white rounded-xl text-xs font-semibold shadow-sm hover:scale-[1.02] transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                    </svg>
                    <span>Cetak / Simpan PDF</span>
                  </button>

                  <button
                    onClick={handleDownloadCSV}
                    className="h-10 px-4 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold hover:scale-[1.02] transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    <span>Muat Turun CSV</span>
                  </button>
                </div>
              </div>

              {/* Memo Copy Controls Bar (WhatsApp & Telegram + Include Slot Asal Toggle) */}
              <div className="bg-slate-50/80 border border-slate-200/70 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeOriginalSlotInMemo}
                    onChange={e => setIncludeOriginalSlotInMemo(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-slate-900 focus:ring-0 cursor-pointer"
                  />
                  <span>Sertakan Slot Asal dalam memo</span>
                  <span className="text-[11px] font-normal text-slate-400 hidden md:inline">
                    ({includeOriginalSlotInMemo ? 'Dipaparkan' : 'Disembunyikan'})
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyMultiMemo('whatsapp')}
                    className="h-9 px-4 bg-[#29a71a] hover:bg-[#239217] text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <img
                      src="/icons/whatsapp.png"
                      alt="WhatsApp"
                      className="w-4 h-4 object-contain shrink-0"
                    />
                    <span>{copiedPlatform === 'whatsapp' ? '✓ WhatsApp Disalin!' : 'Salin Memo WhatsApp'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyMultiMemo('telegram')}
                    className="h-9 px-4 bg-[#229ED9] hover:bg-[#1c8cc2] text-white rounded-xl text-xs font-bold shadow-xs hover:shadow-sm hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
                    </svg>
                    <span>{copiedPlatform === 'telegram' ? '✓ Telegram Disalin!' : 'Salin Memo Telegram'}</span>
                  </button>
                </div>
              </div>

              {/* Summary Table */}
              <div className="overflow-x-auto lg:overflow-x-visible rounded-2xl border border-slate-200/80">
                <table className="w-full table-fixed text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200/80">
                      <th className="p-3 w-10 text-center">No</th>
                      <th className="p-3 w-32 sm:w-40">Kumpulan Kelas</th>
                      <th className="p-3 w-36 sm:w-44">Subjek</th>
                      <th className="p-3 w-44 sm:w-52">Sesi Asal</th>
                      <th className="p-3 w-48 sm:w-56">Sesi Ganti Baharu</th>
                      <th className="p-3 w-36 sm:w-44">Bilik Ganti</th>
                      <th className="p-3 w-24 sm:w-28 text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 bg-white">
                    {selectedMultiKeys.map((key, idx) => {
                      const plan = multiPlans[key];
                      if (!plan) return null;
                      const slot = plan.sourceSlot;
                      const hasConflict = (multiPlanCollisions[key] || []).length > 0;
                      const roomBadge = parseRoomBadge(plan.targetRoom);

                      return (
                        <tr key={key} className="hover:bg-slate-50/50 transition-colors">
                          <td className="p-3 font-bold text-center text-slate-900">{idx + 1}</td>
                          <td className="p-3 font-extrabold text-slate-900 truncate">{slot.class}</td>
                          <td className="p-3 text-slate-700 font-medium truncate" title={slot.subject}>
                            {slot.subject}
                          </td>
                          <td className="p-3 text-slate-500 truncate">
                            {DAY_LABELS[slot.day] || slot.day}, {formatTime(slot.time)} – {formatTime(slot.timeEnd)}
                          </td>
                          <td className="p-3 font-semibold text-slate-900 truncate">
                            {DAY_LABELS[plan.targetDay] || plan.targetDay}, {formatTime(plan.targetTimeStart)} – {formatTime(plan.targetTimeEnd)} (W{plan.targetPeriod})
                          </td>
                          <td className="p-3">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-bold shadow-2xs ${roomBadge.bgClass} ${roomBadge.textClass} truncate`}
                            >
                              <img src={roomBadge.iconUrl} alt="" className="w-3.5 h-3.5 object-contain shrink-0 inline-block" />
                              <span className="truncate">{roomBadge.code}</span>
                            </span>
                          </td>
                          <td className="p-3 text-center">
                            {hasConflict ? (
                              <span className="text-[10px] font-bold text-rose-700 bg-rose-50 shadow-2xs px-2.5 py-1 rounded-full whitespace-nowrap">
                                ⚠️ Konflik
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 shadow-2xs px-2.5 py-1 rounded-full whitespace-nowrap">
                                ✓ Sah
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* ============ PRINT-ONLY DOCUMENT VIEW (OFFICIAL OR GENERIC A4) ========== */}
      {/* ========================================================================= */}
      {isOwnerAuthorized && isKptmModalOpen ? (
        <div className="hidden print:block m-0 p-0">
          <KptmReplacementDocument data={kptmDocumentData} />
        </div>
      ) : (
        <div className="hidden print:block font-sans text-black p-8 max-w-4xl mx-auto space-y-6">
          {/* Official Letterhead */}
          <div className="border-b-2 border-slate-900 pb-4 flex items-center justify-between">
            <div className="space-y-1">
              <h1 className="text-xl font-extrabold uppercase tracking-wide">KOLEJ POLY-TECH MARA IPOH</h1>
              <h2 className="text-sm font-bold text-slate-800 uppercase">BORANG PENJADUALAN KELAS GANTI PENSYARAH</h2>
              <p className="text-xs text-slate-600">Sistem Pintar Cari Kelas & Penjadualan Akademik KPTM</p>
            </div>
            <div className="text-right text-xs space-y-0.5">
              <div><strong>Tarikh Dicetak:</strong> {printedDate || '-'}</div>
              <div><strong>Jumlah Sesi Ganti:</strong> {selectedMultiKeys.length > 0 ? selectedMultiKeys.length : (selectedSourceSlot ? 1 : 0)} Kelas</div>
            </div>
          </div>

          {/* Lecturer Details */}
          <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg text-xs grid grid-cols-2 gap-3">
            <div><strong>Nama Pensyarah:</strong> {teacher?.name || '-'}</div>
            <div><strong>Kampus / Kolej:</strong> KPTM Ipoh</div>
            <div><strong>Tarikh Sesi Ganti:</strong> Sepanjang Minggu / Sesi Semasa</div>
            <div><strong>Status Pengesahan:</strong> Dijana Secara Digital</div>
          </div>

          {/* Table of Classes */}
          <table className="w-full text-xs border-collapse border border-slate-400">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold">
                <th className="border border-slate-400 p-2 text-center w-8">No</th>
                <th className="border border-slate-400 p-2 text-left">Kumpulan Kelas</th>
                <th className="border border-slate-400 p-2 text-left">Subjek</th>
                <th className="border border-slate-400 p-2 text-left">Waktu & Bilik Asal</th>
                <th className="border border-slate-400 p-2 text-left">Waktu Ganti Baharu</th>
                <th className="border border-slate-400 p-2 text-left">Bilik Ganti</th>
              </tr>
            </thead>
            <tbody>
              {selectedMultiKeys.length > 0 ? (
                selectedMultiKeys.map((key, idx) => {
                  const plan = multiPlans[key];
                  if (!plan) return null;
                  const slot = plan.sourceSlot;
                  return (
                    <tr key={key}>
                      <td className="border border-slate-400 p-2 text-center font-bold">{idx + 1}</td>
                      <td className="border border-slate-400 p-2 font-bold">{slot.class}</td>
                      <td className="border border-slate-400 p-2">{slot.subject}</td>
                      <td className="border border-slate-400 p-2">{DAY_LABELS[slot.day] || slot.day}, {formatTime(slot.time)} - {formatTime(slot.timeEnd)} ({slot.classroom || '-'})</td>
                      <td className="border border-slate-400 p-2 font-semibold">{DAY_LABELS[plan.targetDay] || plan.targetDay}, {formatTime(plan.targetTimeStart)} - {formatTime(plan.targetTimeEnd)}</td>
                      <td className="border border-slate-400 p-2 font-bold">{plan.targetRoom}</td>
                    </tr>
                  );
                })
              ) : selectedSourceSlot && activeSlotOption ? (
                <tr>
                  <td className="border border-slate-400 p-2 text-center font-bold">1</td>
                  <td className="border border-slate-400 p-2 font-bold">{className}</td>
                  <td className="border border-slate-400 p-2">{selectedSourceSlot.subject}</td>
                  <td className="border border-slate-400 p-2">{formatSlot(selectedSourceSlot)} ({selectedSourceSlot.classroom || '-'})</td>
                  <td className="border border-slate-400 p-2 font-semibold">{DAY_LABELS[activeSlotOption.day] || activeSlotOption.day}, {formatTime(activeSlotOption.time)} - {formatTime(activeSlotOption.timeEnd)}</td>
                  <td className="border border-slate-400 p-2 font-bold">{selectedRoomName || 'Bilik Kosong'}</td>
                </tr>
              ) : (
                <tr>
                  <td colSpan={6} className="border border-slate-400 p-4 text-center text-slate-500">
                    Tiada kelas ganti dipilih.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Verification & Signatures */}
          <div className="pt-12 grid grid-cols-2 gap-12 text-xs">
            <div className="space-y-12">
              <div>Disediakan oleh:</div>
              <div className="border-t border-slate-400 pt-1">
                <div><strong>{teacher?.name || 'Nama Pensyarah'}</strong></div>
                <div className="text-slate-500">Pensyarah Kursus</div>
                <div className="text-slate-500">Tarikh: _________________</div>
              </div>
            </div>
            <div className="space-y-12">
              <div>Disahkan oleh:</div>
              <div className="border-t border-slate-400 pt-1">
                <div><strong>Ketua Program / HEP</strong></div>
                <div className="text-slate-500">Kolej Poly-Tech MARA Ipoh</div>
                <div className="text-slate-500">Tarikh: _________________</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ============ INTERACTIVE KPTM OFFICIAL FORM PREVIEW & EDIT MODAL ======== */}
      {/* ========================================================================= */}
      {isOwnerAuthorized && isKptmModalOpen && (
        <KptmReplacementModal
          isOpen={isKptmModalOpen}
          onClose={() => setIsKptmModalOpen(false)}
          data={kptmDocumentData}
          onChangeData={handleKptmDataChange}
        />
      )}

      {/* ========================================================================= */}
      {/* ============ OWNER UNLOCK / LOCK MODAL (DISCREET ACCESS) ================ */}
      {/* ========================================================================= */}
      {isOwnerModalOpen && (
        <OwnerUnlockModal
          isOpen={isOwnerModalOpen}
          onClose={() => setIsOwnerModalOpen(false)}
          isAuthorized={isOwnerAuthorized}
          onAuthChanged={authorized => {
            setIsOwnerAuthorized(authorized);
            if (!authorized) {
              setIsKptmModalOpen(false);
            }
          }}
        />
      )}
    </div>
  );
}
