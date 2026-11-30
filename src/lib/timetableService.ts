import rawTimetableData from '@/data/timetable.json';
import rawPreviousTimetableData from '@/data/timetable_previous.json';
import semestersConfigData from '@/data/semesters.json';
import { getCloudTimetable } from './cloudStore';
import type {
  ClassData,
  MultiPlannedSlotItem,
  ReplacementOption,
  ReplacementReason,
  ReplacementResult,
  RoomAvailabilityResponse,
  RoomOption,
  RoomStatusItem,
  SemesterInfo,
  SemestersConfig,
  SmartSuggestionOption,
  TeacherData,
  TimetableSlot,
} from './types';

export interface RawTimetableDatabase {
  teachers: TeacherData[];
  classes: ClassData[];
  rooms: {
    id: string;
    name: string;
    slots: TimetableSlot[];
  }[];
  totalSlots: number;
  scrapedAt: string;
  ttNum?: string;
  ttText?: string;
}

const DAY_ORDER: Record<string, number> = {
  Monday: 0,
  Tuesday: 1,
  Wednesday: 2,
  Thursday: 3,
  Friday: 4,
  Saturday: 5,
  Sunday: 6,
};

const DAY_BASE_SLOTS: Record<string, [string, string][]> = {
  Monday: [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
    ['17:00', '18:00'],
  ],
  Tuesday: [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
    ['17:00', '18:00'],
  ],
  Wednesday: [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
    ['17:00', '18:00'],
  ],
  Thursday: [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
    ['17:00', '18:00'],
  ],
  Friday: [
    ['08:00', '09:00'],
    ['09:00', '10:00'],
    ['10:00', '11:00'],
    ['11:00', '12:00'],
    ['12:00', '13:00'],
    ['13:00', '14:00'],
    ['14:00', '15:00'],
    ['15:00', '16:00'],
    ['16:00', '17:00'],
    ['17:00', '18:00'],
  ],
};

export function normalizeTimeStr(value?: string): string {
  if (!value) return '';
  const [hStr, mStr] = value.split(':');
  let hour = parseInt(hStr, 10);
  const minute = parseInt(mStr || '0', 10);
  if (hour >= 1 && hour <= 7) {
    hour += 12;
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function timeToMinutes(value: string): number {
  if (!value) return 0;
  const [hStr, mStr] = value.split(':');
  let hour = parseInt(hStr, 10);
  const minute = parseInt(mStr || '0', 10);
  if (hour >= 1 && hour <= 7) {
    hour += 12;
  }
  return hour * 60 + minute;
}

export function slotsOverlap(
  first: { time: string; timeEnd?: string },
  second: { time: string; timeEnd?: string }
): boolean {
  const fStart = timeToMinutes(first.time);
  const fEnd = timeToMinutes(first.timeEnd || first.time);
  const sStart = timeToMinutes(second.time);
  const sEnd = timeToMinutes(second.timeEnd || second.time);
  return fStart < sEnd && sStart < fEnd;
}

export function matchingSlots(
  slots: TimetableSlot[],
  day: string,
  candidate: { time: string; timeEnd?: string }
): TimetableSlot[] {
  return (slots || []).filter(
    slot => slot.day.toLowerCase() === day.toLowerCase() && slotsOverlap(slot, candidate)
  );
}

export function roomCategory(name: string): string {
  const norm = name.toUpperCase();
  if (norm.includes('ONLINE')) return 'online';
  if (norm.includes('MAKMAL') || norm.includes('LAB')) return 'lab';
  if (norm.includes('BILIK KULIAH') || norm.startsWith('BK')) return 'lecture';
  return 'other';
}

export function isFridayPrayerOverlap(day: string, timeStart: string, timeEnd?: string): boolean {
  if (day.toLowerCase() !== 'friday') return false;
  const startMin = timeToMinutes(timeStart);
  const endMin = timeToMinutes(timeEnd || timeStart);
  // Friday Solat Jumaat break: 12:00 PM (720) – 2:00 PM (840)
  return startMin < 840 && endMin > 720;
}

// Cached normalized database in memory for each semester
const cachedDbs: Record<string, RawTimetableDatabase> = {};
const cachedDbLoadedAt: Record<string, number> = {};
const CLOUD_CACHE_TTL_MS = 30 * 1000;

export function getSemestersConfig(): SemestersConfig {
  return semestersConfigData as SemestersConfig;
}

export function getSemesterMetadata(semesterId: string = 'current'): SemesterInfo | undefined {
  const config = getSemestersConfig();
  return config.semesters.find(s => s.id === semesterId);
}

export function getTimetableDb(semesterId: string = 'current'): RawTimetableDatabase {
  const semKey = semesterId === 'previous' ? 'previous' : 'current';
  if (cachedDbs[semKey]) return cachedDbs[semKey];

  const raw = (semKey === 'previous' ? rawPreviousTimetableData : rawTimetableData) as unknown as RawTimetableDatabase;

  const normalizeSlots = (slots: TimetableSlot[]) =>
    (slots || []).map(slot => ({
      ...slot,
      time: normalizeTimeStr(slot.time),
      timeEnd: normalizeTimeStr(slot.timeEnd || slot.time),
    }));

  const teachers = (raw.teachers || []).map(t => ({
    ...t,
    slots: normalizeSlots(t.slots),
  }));

  const classes = (raw.classes || []).map(c => ({
    ...c,
    slots: normalizeSlots(c.slots),
  }));

  const rooms = (raw.rooms || []).map(r => ({
    ...r,
    slots: normalizeSlots(r.slots),
  }));

  cachedDbs[semKey] = {
    ...raw,
    teachers,
    classes,
    rooms,
  };

  return cachedDbs[semKey];
}

export function setTimetableDb(
  data: RawTimetableDatabase,
  semesterId: string = 'current'
): RawTimetableDatabase {
  const semKey = semesterId === 'previous' ? 'previous' : 'current';
  const normalizeSlots = (slots: TimetableSlot[]) =>
    (slots || []).map(slot => ({
      ...slot,
      time: normalizeTimeStr(slot.time),
      timeEnd: normalizeTimeStr(slot.timeEnd || slot.time),
    }));

  const teachers = (data.teachers || []).map(t => ({
    ...t,
    slots: normalizeSlots(t.slots),
  }));

  const classes = (data.classes || []).map(c => ({
    ...c,
    slots: normalizeSlots(c.slots),
  }));

  const rooms = (data.rooms || []).map(r => ({
    ...r,
    slots: normalizeSlots(r.slots),
  }));

  cachedDbs[semKey] = {
    ...data,
    teachers,
    classes,
    rooms,
  };
  cachedDbLoadedAt[semKey] = Date.now();

  return cachedDbs[semKey];
}

export async function ensureCloudDbLoaded(
  semesterId: string = 'current',
  forceRefresh: boolean = false
): Promise<RawTimetableDatabase> {
  const semKey = semesterId === 'previous' ? 'previous' : 'current';
  const lastLoadedAt = cachedDbLoadedAt[semKey] || 0;
  const isFresh = Boolean(cachedDbs[semKey]) && Date.now() - lastLoadedAt < CLOUD_CACHE_TTL_MS;

  if (!forceRefresh && isFresh) {
    return cachedDbs[semKey];
  }

  try {
    const cloudData = await getCloudTimetable(semKey);
    return setTimetableDb(cloudData, semKey);
  } catch {
    return getTimetableDb(semKey);
  }
}

// 1. Get Teacher List & Single Teacher
export function getTeachersList(semesterId: string = 'current'): string[] {
  const db = getTimetableDb(semesterId);
  return db.teachers.map(t => t.name).sort();
}

export function getTeacherByName(name: string, semesterId: string = 'current'): TeacherData | null {
  const db = getTimetableDb(semesterId);
  const lower = name.toLowerCase().trim();
  const exact = db.teachers.find(t => t.name.toLowerCase() === lower);
  if (exact) return exact;
  return db.teachers.find(t => t.name.toLowerCase().includes(lower)) || null;
}

// 2. Get Class List & Single Class
export function getClassesList(semesterId: string = 'current'): { id: string; name: string }[] {
  const db = getTimetableDb(semesterId);
  return db.classes.map(c => ({ id: c.name, name: c.name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function getClassByName(name: string, semesterId: string = 'current'): ClassData | null {
  const db = getTimetableDb(semesterId);
  const lower = name.toLowerCase().trim();
  const exact = db.classes.find(c => c.name.trim().toLowerCase() === lower);
  if (exact) return exact;
  return db.classes.find(c => c.name.toLowerCase().includes(lower)) || null;
}

// 3. Get Room List & Available Rooms for Time Slot
export function getRoomsList(semesterId: string = 'current'): { id: string; name: string }[] {
  const db = getTimetableDb(semesterId);
  return db.rooms.map(r => ({ id: r.name, name: r.name })).sort((a, b) => a.name.localeCompare(b.name));
}

export function getAvailableRooms(
  day: string,
  time: string,
  timeEnd?: string,
  semesterId: string = 'current'
): RoomAvailabilityResponse {
  const db = getTimetableDb(semesterId);

  const normTime = normalizeTimeStr(time);
  let normTimeEnd = normalizeTimeStr(timeEnd || '');

  if (!normTimeEnd || timeToMinutes(normTimeEnd) <= timeToMinutes(normTime)) {
    const startMin = timeToMinutes(normTime);
    const endMin = startMin + 60;
    normTimeEnd = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
  }

  const candidate = {
    time: normTime,
    timeEnd: normTimeEnd,
  };

  const startMin = timeToMinutes(normTime);
  const endMin = timeToMinutes(normTimeEnd);
  const durationHours = Math.max(1, Math.round((endMin - startMin) / 60));

  const available: RoomStatusItem[] = [];
  const occupied: RoomStatusItem[] = [];

  for (const r of db.rooms) {
    const conflicts = matchingSlots(r.slots, day, candidate);
    const cat = roomCategory(r.name);
    const isOnline = cat === 'online';

    const roomInfo: RoomStatusItem = {
      id: r.id,
      name: r.name,
      category: cat,
      isOnline,
      totalSlots: r.slots.length,
    };

    if (conflicts.length === 0) {
      available.push(roomInfo);
    } else {
      occupied.push({
        ...roomInfo,
        slot: conflicts[0],
        conflictSlots: conflicts,
      });
    }
  }

  const catOrder: Record<string, number> = { lab: 0, lecture: 1, other: 2, online: 3 };
  available.sort((a, b) => (catOrder[a.category || 'other'] ?? 99) - (catOrder[b.category || 'other'] ?? 99) || a.name.localeCompare(b.name));
  occupied.sort((a, b) => (catOrder[a.category || 'other'] ?? 99) - (catOrder[b.category || 'other'] ?? 99) || a.name.localeCompare(b.name));

  return {
    day,
    time: normTime,
    timeEnd: normTimeEnd,
    durationHours,
    totalRooms: db.rooms.length,
    availableCount: available.length,
    occupiedCount: occupied.length,
    available,
    occupied,
  };
}

// 4. Calculate Replacement Options
export interface ReplacementQueryRequest {
  teacher: string;
  class_name: string;
  source_day: string;
  source_time: string;
  source_time_end: string;
  classroom?: string;
}

export function calculateReplacementOptions(
  req: ReplacementQueryRequest,
  semesterId: string = 'current'
): ReplacementResult {
  const db = getTimetableDb(semesterId);

  const teacher = db.teachers.find(t => t.name.trim().toLowerCase() === req.teacher.trim().toLowerCase());
  const selectedClass = db.classes.find(c => c.name.trim().toLowerCase() === req.class_name.trim().toLowerCase());

  if (!teacher) {
    throw new Error(`Pensyarah '${req.teacher}' tidak dijumpai.`);
  }
  if (!selectedClass) {
    throw new Error(`Kelas '${req.class_name}' tidak dijumpai.`);
  }

  const normSourceStart = normalizeTimeStr(req.source_time);
  const normSourceEnd = normalizeTimeStr(req.source_time_end);

  let sourceSlot = selectedClass.slots.find(
    slot =>
      slot.day.toLowerCase() === req.source_day.toLowerCase() &&
      (slot.time === normSourceStart || slot.time === req.source_time)
  );

  if (!sourceSlot) {
    sourceSlot = selectedClass.slots.find(
      slot =>
        slot.day.toLowerCase() === req.source_day.toLowerCase() &&
        slotsOverlap(slot, { time: normSourceStart, timeEnd: normSourceEnd })
    );
  }

  if (!sourceSlot) {
    throw new Error('Slot asal tidak dijumpai untuk kelas ini.');
  }

  const sourceDurationHours = Math.max(
    1,
    Math.round((timeToMinutes(normSourceEnd) - timeToMinutes(normSourceStart)) / 60)
  );

  const source = {
    day: req.source_day,
    time: normSourceStart,
    timeEnd: normSourceEnd,
    durationHours: sourceDurationHours,
    subject: sourceSlot.subject,
    classroom: sourceSlot.classroom || req.classroom || '',
  };

  // Generate candidate period windows for durations 1, 2, and 3 hours
  const candidates: {
    day: string;
    time: string;
    timeEnd: string;
    periodStart: number;
    periodEnd: number;
    durationHours: number;
    periodLabel: string;
  }[] = [];

  const daysToCheck = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  for (const day of daysToCheck) {
    const slotsList = DAY_BASE_SLOTS[day] || [];
    const durations = Array.from(new Set([1, 2, 3, sourceDurationHours])).sort((a, b) => a - b);

    for (const numHours of durations) {
      if (numHours > slotsList.length) continue;
      for (let i = 0; i <= slotsList.length - numHours; i++) {
        const start = slotsList[i][0];
        const end = slotsList[i + numHours - 1][1];
        const pStart = i + 1;
        const pEnd = i + numHours;
        const pLabel = pStart === pEnd ? `Waktu ${pStart}` : `Waktu ${pStart}–${pEnd}`;

        candidates.push({
          day,
          time: start,
          timeEnd: end,
          periodStart: pStart,
          periodEnd: pEnd,
          durationHours: numHours,
          periodLabel: pLabel,
        });
      }
    }
  }

  candidates.sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.day] ?? 99) - (DAY_ORDER[b.day] ?? 99);
    if (dayDiff !== 0) return dayDiff;
    const timeDiff = timeToMinutes(a.time) - timeToMinutes(b.time);
    if (timeDiff !== 0) return timeDiff;
    return a.durationHours - b.durationHours;
  });

  const roomName = req.classroom || sourceSlot.classroom || '';
  const category = roomName ? roomCategory(roomName) : 'other';
  const allRooms = db.rooms;

  const available: ReplacementOption[] = [];
  const conflicts: (ReplacementOption & { reasons: ReplacementReason[] })[] = [];

  for (const cand of candidates) {
    const day = cand.day;
    const classConflicts = matchingSlots(selectedClass.slots, day, cand);
    const teacherConflicts = matchingSlots(teacher.slots, day, cand);

    const reasons: ReplacementReason[] = [];
    if (isFridayPrayerOverlap(day, cand.time, cand.timeEnd)) {
      reasons.push({
        type: 'break',
        message: 'Waktu Rehat / Solat Jumaat (12:00 PM – 2:00 PM).',
        slot: {
          day,
          time: '12:00',
          timeEnd: '14:00',
          subject: 'Solat Jumaat',
          teacher: '',
          classroom: '',
          class: '',
        },
      });
    }
    if (classConflicts.length > 0) {
      reasons.push({
        type: 'class',
        message: `${selectedClass.name} sudah mempunyai kelas pada waktu ini.`,
        slot: classConflicts[0],
      });
    }
    if (teacherConflicts.length > 0) {
      const conflict = teacherConflicts[0];
      reasons.push({
        type: 'teacher',
        message: `${teacher.name} sedang mengajar ${conflict.class || 'kelas lain'}.`,
        slot: conflict,
      });
    }

    // Calculate free rooms
    const availableRooms: RoomOption[] = [];
    for (const room of allRooms) {
      const rConflicts = matchingSlots(room.slots, day, cand);
      if (rConflicts.length === 0) {
        const rCat = roomCategory(room.name);
        const isOnline = room.name.toUpperCase().includes('ONLINE');
        availableRooms.push({
          id: room.id,
          name: room.name,
          category: rCat,
          isOnline,
        });
      }
    }

    availableRooms.sort((a, b) => {
      const aOnline = a.isOnline ? 1 : 0;
      const bOnline = b.isOnline ? 1 : 0;
      if (aOnline !== bOnline) return aOnline - bOnline;
      return a.name.localeCompare(b.name);
    });

    const resultItem: ReplacementOption = {
      ...cand,
      roomCategory: category,
      rooms: availableRooms,
    };

    if (reasons.length > 0) {
      conflicts.push({
        ...resultItem,
        reasons,
      });
    } else {
      available.push(resultItem);
    }
  }

  return {
    source,
    available,
    conflicts,
  };
}

export function getClassSchedulesForSlots(
  selectedSlots: TimetableSlot[],
  semesterId: string = 'current'
): Record<string, TimetableSlot[]> {
  const db = getTimetableDb(semesterId);
  const result: Record<string, TimetableSlot[]> = {};

  for (const slot of selectedSlots) {
    const classNames = (slot.class || '')
      .split(',')
      .map(c => c.trim())
      .filter(Boolean);

    for (const cn of classNames) {
      const normKey = cn.toLowerCase();
      if (result[normKey]) continue;
      const found = db.classes.find(c => c.name.trim().toLowerCase() === normKey);
      if (found) {
        result[normKey] = found.slots;
      }
    }
  }

  return result;
}

export interface SmartMultiDistributionResult {
  plans: Record<string, MultiPlannedSlotItem>;
  variantIndex: number;
  totalVariants: number;
}

// 5. Calculate Smart Multi-Class Replacement Distribution (with multi-variant cycling)
export function calculateSmartMultiDistributionWithMeta(
  teacherName: string,
  selectedSlots: TimetableSlot[],
  semesterId: string = 'current',
  variant: number = 0
): SmartMultiDistributionResult {
  const db = getTimetableDb(semesterId);
  const teacher = db.teachers.find(t => t.name.trim().toLowerCase() === teacherName.toLowerCase().trim());
  if (!teacher || selectedSlots.length === 0) {
    return { plans: {}, variantIndex: 0, totalVariants: 1 };
  }

  const daysToCheck = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

  interface SlotCandidatePool {
    key: string;
    sourceSlot: TimetableSlot;
    origCat: 'lab' | 'lecture' | 'online' | 'other';
    durationHours: number;
    candidates: SmartSuggestionOption[];
  }

  interface AssignedEntry {
    key: string;
    day: string;
    timeStart: string;
    timeEnd: string;
    roomName: string;
    candidate: SmartSuggestionOption;
  }

  const slotUsageCounts = new Map<string, number>();

  const scoreCandidate = (
    cand: SmartSuggestionOption,
    sourceSlot: TimetableSlot,
    used: AssignedEntry[],
    slotKey?: string,
    applyDiversityPenalty: boolean = false
  ): number => {
    let score = 0;
    const dayCount = used.filter(u => u.day === cand.day).length;
    score += dayCount * 100; // Spread across different days
    if (cand.day === sourceSlot.day) score += 25; // Prefer another day
    if (cand.day === 'Friday' && timeToMinutes(cand.timeStart) >= 840) score += 35; // Slight deprioritization for Friday afternoon
    if (cand.period >= 9) score += 40; // Deprioritize late 4-6 PM
    score += Math.abs(cand.period - 3) * 5;
    const origRoomNorm = (sourceSlot.classroom || '').trim().toLowerCase();
    if (origRoomNorm && (cand.availableRooms || []).some(r => r.name.trim().toLowerCase() === origRoomNorm)) {
      score -= 8;
    }
    score -= Math.min(cand.availableMatchingRoomsCount, 10);

    if (applyDiversityPenalty && slotKey) {
      const slotDayTimeKey = `${slotKey}|${cand.day}|${cand.timeStart}`;
      const slotDayKey = `${slotKey}|${cand.day}`;
      score += (slotUsageCounts.get(slotDayTimeKey) || 0) * 180;
      score += (slotUsageCounts.get(slotDayKey) || 0) * 45;
    }

    return score;
  };

  const poolList: SlotCandidatePool[] = [];

  selectedSlots.forEach(s => {
    const key = `${s.day}-${s.time}-${s.timeEnd}-${s.subject}-${s.class}`;
    let origCat = roomCategory(s.classroom || '');
    if (
      origCat === 'other' &&
      (s.subject.toUpperCase().includes('LAB') ||
        s.subject.toUpperCase().includes('KOMPUTER') ||
        s.subject.toUpperCase().includes('MG') ||
        s.subject.toUpperCase().includes('SB'))
    ) {
      origCat = 'lab';
    }
    const diff = (timeToMinutes(s.timeEnd || s.time) - timeToMinutes(s.time)) / 60;
    const duration = Math.max(1, Math.round(diff));

    const classNames = (s.class || '').split(',').map(c => c.trim()).filter(Boolean);
    const classObjs = classNames
      .map(cn => db.classes.find(c => c.name.trim().toLowerCase() === cn.toLowerCase()))
      .filter(Boolean) as ClassData[];
    const isNoRoomSlot = !(s.classroom || '').trim() && classNames.length === 0;
    const sourceClassroomNorm = (s.classroom || '').trim().toLowerCase();

    const candidates: SmartSuggestionOption[] = [];

    daysToCheck.forEach(d => {
      const daySlots = DAY_BASE_SLOTS[d] || DAY_BASE_SLOTS.Monday;

      for (let i = 0; i <= daySlots.length - duration; i++) {
        const start = daySlots[i][0];
        const end = daySlots[i + duration - 1][1];
        const cand = { time: start, timeEnd: end };

        // Exclude Friday Solat Jumaat break (12:00 - 14:00)
        if (isFridayPrayerOverlap(d, start, end)) {
          continue;
        }

        // 1. Check ALL teacher slots (replacement runs on top of existing weekly timetable)
        if (matchingSlots(teacher.slots, d, cand).length > 0) {
          continue;
        }

        // 2. Check ALL student class slots
        const hasClassClash = classObjs.some(co => matchingSlots(co.slots, d, cand).length > 0);
        if (hasClassClash) {
          continue;
        }

        const pStart = i + 1;
        const pEnd = i + duration;
        const pLabel = pStart === pEnd ? `Waktu ${pStart}` : `Waktu ${pStart}–${pEnd}`;

        if (isNoRoomSlot) {
          candidates.push({
            day: d,
            period: pStart,
            timeStart: start,
            timeEnd: end,
            durationHours: duration,
            periodLabel: pLabel,
            roomName: 'Tiada Bilik',
            roomCategory: origCat,
            availableMatchingRoomsCount: 1,
            availableRooms: [],
          });
          continue;
        }

        // 3. Find matching free rooms of the same category
        const freeMatchingRooms = db.rooms
          .filter(r => {
            const cat = roomCategory(r.name);
            const match = origCat === 'online' ? cat === 'online' : cat === origCat;
            if (!match) return false;
            return matchingSlots(r.slots, d, cand).length === 0;
          })
          .sort((a, b) => {
            const aIsOrig = sourceClassroomNorm && a.name.trim().toLowerCase() === sourceClassroomNorm ? 0 : 1;
            const bIsOrig = sourceClassroomNorm && b.name.trim().toLowerCase() === sourceClassroomNorm ? 0 : 1;
            if (aIsOrig !== bIsOrig) return aIsOrig - bIsOrig;
            return a.name.localeCompare(b.name);
          });

        if (freeMatchingRooms.length > 0) {
          candidates.push({
            day: d,
            period: pStart,
            timeStart: start,
            timeEnd: end,
            durationHours: duration,
            periodLabel: pLabel,
            roomName: freeMatchingRooms[0].name,
            roomCategory: origCat,
            availableMatchingRoomsCount: freeMatchingRooms.length,
            availableRooms: freeMatchingRooms.map(r => ({
              id: r.id || r.name,
              name: r.name,
              category: origCat,
              isOnline: r.name.toUpperCase().includes('ONLINE'),
            })),
          });
        }
      }
    });

    poolList.push({
      key,
      sourceSlot: s,
      origCat: origCat as 'lab' | 'lecture' | 'online' | 'other',
      durationHours: duration,
      candidates,
    });
  });

  // Iterative diversity-penalized MRV + bounded backtracking solver (up to MAX_VARIANTS distinct solutions)
  const orderedPools = [...poolList].sort((a, b) => a.candidates.length - b.candidates.length);
  const solvablePools = orderedPools.filter(p => p.candidates.length > 0);

  const MAX_VARIANTS = 6;
  const MAX_STEPS = 3000;
  const solutions: Map<string, AssignedEntry>[] = [];
  const seenSignatures = new Set<string>();
  let bestPartialMap = new Map<string, AssignedEntry>();

  for (let v = 0; v < MAX_VARIANTS; v += 1) {
    let steps = 0;
    const currentUsed: AssignedEntry[] = [];
    const applyDiversity = v > 0;

    const backtrack = (pos: number): boolean => {
      if (v === 0 && currentUsed.length > bestPartialMap.size) {
        bestPartialMap = new Map(currentUsed.map(entry => [entry.key, entry]));
      }
      if (pos === solvablePools.length) {
        const signature = poolList
          .map(p => {
            const match = currentUsed.find(entry => entry.key === p.key);
            return match ? `${p.key}:${match.day}@${match.timeStart}` : `${p.key}:NONE`;
          })
          .join(';');
        if (seenSignatures.has(signature)) {
          return false;
        }
        seenSignatures.add(signature);
        solutions.push(new Map(currentUsed.map(entry => [entry.key, entry])));
        return true;
      }
      if (steps >= MAX_STEPS) {
        return false;
      }

      const pool = solvablePools[pos];
      const sortedCands = [...pool.candidates].sort(
        (a, b) =>
          scoreCandidate(a, pool.sourceSlot, currentUsed, pool.key, applyDiversity) -
          scoreCandidate(b, pool.sourceSlot, currentUsed, pool.key, applyDiversity)
      );

      for (const cand of sortedCands) {
        steps += 1;
        if (steps > MAX_STEPS) break;

        const timeClash = currentUsed.some(
          ua =>
            ua.day === cand.day &&
            slotsOverlap(
              { time: ua.timeStart, timeEnd: ua.timeEnd },
              { time: cand.timeStart, timeEnd: cand.timeEnd }
            )
        );
        if (timeClash) continue;

        let chosenRoom = cand.roomName;
        if (cand.availableRooms && cand.availableRooms.length > 0) {
          const freeRoom = cand.availableRooms.find(
            r =>
              !currentUsed.some(
                ua =>
                  ua.day === cand.day &&
                  ua.roomName === r.name &&
                  slotsOverlap(
                    { time: ua.timeStart, timeEnd: ua.timeEnd },
                    { time: cand.timeStart, timeEnd: cand.timeEnd }
                  )
              )
          );
          if (!freeRoom) continue;
          chosenRoom = freeRoom.name;
        }

        const assignedCandidate: SmartSuggestionOption = {
          ...cand,
          roomName: chosenRoom,
        };
        const entry: AssignedEntry = {
          key: pool.key,
          day: cand.day,
          timeStart: cand.timeStart,
          timeEnd: cand.timeEnd,
          roomName: chosenRoom,
          candidate: assignedCandidate,
        };

        currentUsed.push(entry);
        if (backtrack(pos + 1)) {
          return true;
        }
        currentUsed.pop();
      }

      return false;
    };

    const found = solvablePools.length > 0 && backtrack(0);
    if (!found) break;

    const latestSolution = solutions[solutions.length - 1];
    latestSolution.forEach((entry, key) => {
      const slotDayTimeKey = `${key}|${entry.day}|${entry.timeStart}`;
      const slotDayKey = `${key}|${entry.day}`;
      slotUsageCounts.set(slotDayTimeKey, (slotUsageCounts.get(slotDayTimeKey) || 0) + 1);
      slotUsageCounts.set(slotDayKey, (slotUsageCounts.get(slotDayKey) || 0) + 1);
    });
  }

  const totalVariants = solutions.length > 0 ? solutions.length : 1;
  const activeVariant =
    solutions.length > 0 ? ((Math.floor(variant) % totalVariants) + totalVariants) % totalVariants : 0;
  const bestAssignmentMap = solutions.length > 0 ? solutions[activeVariant] : bestPartialMap;

  const finalChosenMap = new Map<string, { candidate: SmartSuggestionOption; noFreeSlot: boolean }>();
  const finalUsedEntries: AssignedEntry[] = Array.from(bestAssignmentMap.values());

  poolList.forEach(pool => {
    const solved = bestAssignmentMap.get(pool.key);
    if (solved) {
      finalChosenMap.set(pool.key, { candidate: solved.candidate, noFreeSlot: false });
      return;
    }

    if (pool.candidates.length > 0) {
      const sorted = [...pool.candidates].sort(
        (a, b) =>
          scoreCandidate(a, pool.sourceSlot, finalUsedEntries) -
          scoreCandidate(b, pool.sourceSlot, finalUsedEntries)
      );
      const fallbackCand = { ...sorted[0] };
      finalChosenMap.set(pool.key, { candidate: fallbackCand, noFreeSlot: false });
      finalUsedEntries.push({
        key: pool.key,
        day: fallbackCand.day,
        timeStart: fallbackCand.timeStart,
        timeEnd: fallbackCand.timeEnd,
        roomName: fallbackCand.roomName,
        candidate: fallbackCand,
      });
      return;
    }

    const sourceStartMin = timeToMinutes(pool.sourceSlot.time);
    const sourceStartPeriod = Math.max(1, Math.min(10, Math.floor(sourceStartMin / 60) - 7));
    const sourceEndPeriod = Math.min(10, sourceStartPeriod + pool.durationHours - 1);
    const sourceLabel =
      sourceStartPeriod === sourceEndPeriod
        ? `Waktu ${sourceStartPeriod}`
        : `Waktu ${sourceStartPeriod}–${sourceEndPeriod}`;

    finalChosenMap.set(pool.key, {
      candidate: {
        day: pool.sourceSlot.day,
        period: sourceStartPeriod,
        timeStart: normalizeTimeStr(pool.sourceSlot.time),
        timeEnd: normalizeTimeStr(pool.sourceSlot.timeEnd || pool.sourceSlot.time),
        durationHours: pool.durationHours,
        periodLabel: sourceLabel,
        roomName: pool.sourceSlot.classroom || 'Tiada Bilik',
        roomCategory: pool.origCat,
        availableMatchingRoomsCount: 0,
        availableRooms: [],
      },
      noFreeSlot: true,
    });
  });

  const resultMap: Record<string, MultiPlannedSlotItem> = {};

  poolList.forEach(pool => {
    const picked = finalChosenMap.get(pool.key)!;
    const chosen = picked.candidate;
    const otherUsed = finalUsedEntries.filter(u => u.key !== pool.key);

    // Up to 1 suggestion per available day (Mon-Fri), always keeping chosen on its day when valid
    const suggestions: SmartSuggestionOption[] = [];
    for (const day of daysToCheck) {
      if (!picked.noFreeSlot && chosen.day === day) {
        suggestions.push(chosen);
        continue;
      }

      const dayCands = pool.candidates.filter(c => c.day === day);
      if (dayCands.length === 0) continue;

      const nonOverlapping = dayCands.filter(
        c =>
          !otherUsed.some(
            u =>
              u.day === c.day &&
              slotsOverlap({ time: u.timeStart, timeEnd: u.timeEnd }, { time: c.timeStart, timeEnd: c.timeEnd })
          )
      );
      const poolForDay = nonOverlapping.length > 0 ? nonOverlapping : dayCands;
      const bestForDay = [...poolForDay].sort(
        (a, b) => scoreCandidate(a, pool.sourceSlot, otherUsed) - scoreCandidate(b, pool.sourceSlot, otherUsed)
      )[0];
      if (bestForDay) {
        suggestions.push(bestForDay);
      }
    }

    resultMap[pool.key] = {
      key: pool.key,
      sourceSlot: pool.sourceSlot,
      originalCategory: pool.origCat,
      targetDay: chosen.day,
      targetPeriod: chosen.period,
      durationHours: chosen.durationHours,
      targetTimeStart: chosen.timeStart,
      targetTimeEnd: chosen.timeEnd,
      targetRoom: chosen.roomName,
      suggestions,
      availableRooms: chosen.availableRooms,
      loadingRooms: false,
      noFreeSlot: picked.noFreeSlot,
    };
  });

  return {
    plans: resultMap,
    variantIndex: activeVariant,
    totalVariants,
  };
}

export function calculateSmartMultiDistribution(
  teacherName: string,
  selectedSlots: TimetableSlot[],
  semesterId: string = 'current',
  variant: number = 0
): Record<string, MultiPlannedSlotItem> {
  return calculateSmartMultiDistributionWithMeta(teacherName, selectedSlots, semesterId, variant).plans;
}
