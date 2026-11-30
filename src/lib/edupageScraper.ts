import fs from 'fs';
import path from 'path';
import type {
  ClassData,
  TimetableSlot,
} from './types';
import type {
  RawTimetableDatabase,
} from './timetableService';

interface EdupageRawTable {
  id: string;
  data_rows?: EdupageRawRow[];
}

type EdupageRawRow = Record<string, unknown>;

interface EdupageTimetableEntry {
  tt_num?: string;
  year?: number;
  text?: string;
  datefrom?: string;
  hidden?: boolean;
}

interface EdupageApiResponse {
  r?: {
    regular?: {
      default_num?: string;
      timetables?: EdupageTimetableEntry[];
    };
    dbiAccessorRes?: {
      tables?: EdupageRawTable[];
    };
  };
}

interface ActiveTimetableMeta {
  ttNum?: string;
  ttText?: string;
}

const EDUPAGE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=UTF-8',
  Accept: 'application/json, text/javascript, */*; q=0.01',
  'Accept-Language': 'en-US,en;q=0.9',
  Origin: 'https://kptmipoh.edupage.org',
  Referer: 'https://kptmipoh.edupage.org/timetable/',
  'X-Requested-With': 'XMLHttpRequest',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
};

const DAY_ORDER: Record<string, number> = {
  Monday: 0,
  Tuesday: 1,
  Wednesday: 2,
  Thursday: 3,
  Friday: 4,
  Saturday: 5,
  Sunday: 6,
};

function normalizeTime(value?: unknown): string {
  if (!value || typeof value !== 'string') return '';
  const [hStr, mStr] = value.split(':');
  let hour = parseInt(hStr, 10);
  const minute = parseInt(mStr || '0', 10);

  if (hour >= 1 && hour <= 7) {
    hour += 12;
  }
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function sortSlotList(slots: TimetableSlot[]): TimetableSlot[] {
  return [...slots].sort((a, b) => {
    const dDiff = (DAY_ORDER[a.day] ?? 99) - (DAY_ORDER[b.day] ?? 99);
    if (dDiff !== 0) return dDiff;
    return a.time.localeCompare(b.time);
  });
}

export function parseEdupageData(
  raw: EdupageApiResponse,
  meta: ActiveTimetableMeta = {}
): RawTimetableDatabase {
  const tableList = raw.r?.dbiAccessorRes?.tables || [];
  const tables: Record<string, EdupageRawRow[]> = {};
  for (const t of tableList) {
    tables[t.id] = t.data_rows || [];
  }

  const mapById = (arr?: EdupageRawRow[]): Record<string, EdupageRawRow> => {
    const map: Record<string, EdupageRawRow> = {};
    for (const item of arr || []) {
      if (item && item.id !== undefined) {
        map[String(item.id)] = item;
      }
    }
    return map;
  };

  const periods = mapById(tables.periods);
  const periodsByNum: Record<string, EdupageRawRow> = {};
  for (const p of tables.periods || []) {
    if (p && p.period !== undefined) {
      periodsByNum[String(p.period)] = p;
    }
  }

  const days = mapById(tables.days);
  const classes = mapById(tables.classes);
  const teachers = mapById(tables.teachers);
  const subjects = mapById(tables.subjects);
  const classrooms = mapById(tables.classrooms);
  const lessons = mapById(tables.lessons);
  const cards = tables.cards || [];

  const teacherSlots: Record<string, TimetableSlot[]> = {};
  const classSlots: Record<string, TimetableSlot[]> = {};
  const roomSlots: Record<string, TimetableSlot[]> = {};

  for (const card of cards) {
    const lessonId = String(card.lessonid || '');
    const lesson = lessons[lessonId];
    if (!lesson) continue;

    const subjectId = String(lesson.subjectid || '');
    const subject = subjects[subjectId];
    const subjectName = subject
      ? String(subject.name || subject.short || 'Unknown').trim()
      : 'Unknown';

    const teacherIds = (lesson.teacherids || []) as (string | number)[];
    const teacherNames: string[] = [];
    for (const tid of teacherIds) {
      const t = teachers[String(tid)];
      if (t && t.short) {
        const cleanTeacher = String(t.short).trim();
        if (cleanTeacher) teacherNames.push(cleanTeacher);
      }
    }

    const classIds = (lesson.classids || []) as (string | number)[];
    const classNames: string[] = [];
    for (const cid of classIds) {
      const c = classes[String(cid)];
      if (c && c.name) {
        const cleanClass = String(c.name).trim();
        if (cleanClass) classNames.push(cleanClass);
      }
    }

    if (!card.period || String(card.period).trim() === '') {
      continue;
    }

    const startPeriodNum = parseInt(String(card.period || '1'), 10);
    const duration = parseInt(String(lesson.durationperiods || 1), 10);
    const endPeriodNum = startPeriodNum + duration - 1;

    const startPeriod = periodsByNum[String(startPeriodNum)] || periods[String(card.period || '')] || {};
    const endPeriod = periodsByNum[String(endPeriodNum)] || startPeriod;

    const timeStart = normalizeTime(startPeriod.starttime);
    const timeEnd = normalizeTime(endPeriod.endtime);
    const periodLabel = duration === 1
      ? String(startPeriodNum)
      : `${startPeriodNum}-${endPeriodNum}`;

    const daysMask = String(card.days || '00000');
    for (let dayIdx = 0; dayIdx < daysMask.length; dayIdx += 1) {
      if (daysMask[dayIdx] === '1' && days[String(dayIdx)]) {
        const dayItem = days[String(dayIdx)];
        const dayName = String(dayItem.name || '').trim();

        const roomIds = (card.classroomids || []) as (string | number)[];
        const roomNames: string[] = [];
        for (const rid of roomIds) {
          const r = classrooms[String(rid)];
          if (r && r.name) {
            const cleanRoom = String(r.name).trim();
            if (cleanRoom) roomNames.push(cleanRoom);
          }
        }

        const slot: TimetableSlot = {
          day: dayName,
          period: periodLabel,
          time: timeStart,
          timeEnd: timeEnd,
          subject: subjectName,
          teacher: teacherNames.join(', '),
          class: classNames.join(', '),
          classroom: roomNames.join(', '),
        };

        for (const tname of teacherNames) {
          if (!teacherSlots[tname]) teacherSlots[tname] = [];
          teacherSlots[tname].push(slot);
        }
        for (const cname of classNames) {
          if (!classSlots[cname]) classSlots[cname] = [];
          classSlots[cname].push(slot);
        }
        for (const rname of roomNames) {
          if (!roomSlots[rname]) roomSlots[rname] = [];
          roomSlots[rname].push(slot);
        }
      }
    }
  }

  const teacherList = Object.values(teachers)
    .filter(t => !t.cb_hidden && typeof t.short === 'string' && teacherSlots[t.short.trim()])
    .map(t => {
      const tName = String(t.short).trim();
      return {
        id: String(t.id),
        name: tName,
        slots: sortSlotList(teacherSlots[tName] || []),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const classList: ClassData[] = Object.values(classes)
    .filter(c => typeof c.name === 'string' && classSlots[c.name.trim()])
    .map(c => {
      const cName = String(c.name).trim();
      return {
        id: String(c.id),
        name: cName,
        short: String(c.short || cName).trim(),
        slots: sortSlotList(classSlots[cName] || []),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const roomList = Object.values(classrooms)
    .filter(r => typeof r.name === 'string' && r.name.trim().length > 0)
    .map(r => {
      const rName = String(r.name).trim();
      return {
        id: String(r.id),
        name: rName,
        slots: sortSlotList(roomSlots[rName] || []),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const totalSlots = Object.values(classSlots).reduce(
    (sum, list) => sum + list.length,
    0
  );

  return {
    teachers: teacherList,
    classes: classList,
    rooms: roomList,
    totalSlots,
    scrapedAt: new Date().toISOString(),
    ...(meta.ttNum ? { ttNum: meta.ttNum } : {}),
    ...(meta.ttText ? { ttText: meta.ttText } : {}),
  };
}

async function fetchEdupageJson<T>(
  url: string,
  body: Record<string, unknown>,
  deadlineMs: number = Date.now() + 22000,
  retries: number = 1,
  timeoutMs: number = 15000
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 1000) {
      break;
    }

    const attemptTimeoutMs = Math.min(timeoutMs, remainingMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), attemptTimeoutMs);

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: EDUPAGE_HEADERS,
        body: JSON.stringify(body),
        cache: 'no-store',
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = new Error(`EduPage HTTP ${res.status}`);
        if (res.status >= 500 && attempt < retries && deadlineMs - Date.now() >= 3500) {
          lastError = err;
          await new Promise(resolve => setTimeout(resolve, 350));
          continue;
        }
        throw err;
      }

      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries && deadlineMs - Date.now() >= 3500) {
        await new Promise(resolve => setTimeout(resolve, 350));
      } else {
        break;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('Gagal menghubungi pelayan EduPage.');
}

function resolveActiveTimetable(
  ttViewerData: EdupageApiResponse,
  fallbackNum: string
): { ttNum: string; ttText: string } {
  const regular = ttViewerData.r?.regular;
  const timetables = regular?.timetables || [];
  const defaultNum = String(regular?.default_num || '').trim();

  if (defaultNum) {
    const matched = timetables.find(t => String(t.tt_num || '').trim() === defaultNum);
    return {
      ttNum: defaultNum,
      ttText: String(matched?.text || '').trim(),
    };
  }

  const visible = timetables.filter(t => !t.hidden && Boolean(t.tt_num));
  const pool = visible.length > 0 ? visible : timetables.filter(t => Boolean(t.tt_num));

  const sorted = [...pool].sort((a, b) => {
    const dateCompare = String(b.datefrom || '').localeCompare(String(a.datefrom || ''));
    if (dateCompare !== 0) return dateCompare;
    const numA = parseInt(String(a.tt_num || '0'), 10) || 0;
    const numB = parseInt(String(b.tt_num || '0'), 10) || 0;
    return numB - numA;
  });

  if (sorted.length > 0 && sorted[0].tt_num) {
    return {
      ttNum: String(sorted[0].tt_num).trim(),
      ttText: String(sorted[0].text || '').trim(),
    };
  }

  return {
    ttNum: fallbackNum,
    ttText: '',
  };
}

export async function fetchLiveEdupageTimetable(
  knownTtNum?: string
): Promise<RawTimetableDatabase> {
  const currentYear = new Date().getFullYear();
  const speculativeNum = (knownTtNum || '36').trim() || '36';
  const deadlineMs = Date.now() + 22000;

  const ttViewerUrl = 'https://kptmipoh.edupage.org/timetable/server/ttviewer.js?__func=getTTViewerData';
  const regularttUrl = 'https://kptmipoh.edupage.org/timetable/server/regulartt.js?__func=regularttGetData';

  // 1. Jalankan TTViewer + muat turun spekulatif secara selari dengan bajet masa 22s
  const [viewerSettled, speculativeSettled] = await Promise.allSettled([
    fetchEdupageJson<EdupageApiResponse>(
      ttViewerUrl,
      { __args: [null, currentYear], __gsh: '00000000' },
      deadlineMs
    ),
    fetchEdupageJson<EdupageApiResponse>(
      regularttUrl,
      { __args: [null, speculativeNum], __gsh: '00000000' },
      deadlineMs
    ),
  ]);

  let resolved: { ttNum: string; ttText: string };
  let rawData: EdupageApiResponse;

  if (viewerSettled.status === 'rejected') {
    // Jika TTViewer gagal/timeout tetapi regulartt spekulatif berjaya, teruskan dengan data spekulatif
    if (speculativeSettled.status === 'fulfilled') {
      resolved = { ttNum: speculativeNum, ttText: '' };
      rawData = speculativeSettled.value;
    } else {
      const viewerErr =
        viewerSettled.reason instanceof Error ? viewerSettled.reason.message : String(viewerSettled.reason);
      const regErr =
        speculativeSettled.reason instanceof Error ? speculativeSettled.reason.message : String(speculativeSettled.reason);
      throw new Error(
        `Gagal menghubungi EduPage (TTViewer: ${viewerErr}; Regulartt: ${regErr})`
      );
    }
  } else {
    resolved = resolveActiveTimetable(viewerSettled.value, speculativeNum);
    if (resolved.ttNum === speculativeNum && speculativeSettled.status === 'fulfilled') {
      rawData = speculativeSettled.value;
    } else {
      try {
        rawData = await fetchEdupageJson<EdupageApiResponse>(
          regularttUrl,
          { __args: [null, resolved.ttNum], __gsh: '00000000' },
          deadlineMs
        );
      } catch (err) {
        throw new Error(
          `Gagal memuat turun data regulartt EduPage (#${resolved.ttNum}): ${
            err instanceof Error ? err.message : 'Ralat rangkaian'
          }`
        );
      }
    }
  }

  // 2. Huraikan (parse) ke format standard sistem Cari Kelas
  const parsed = parseEdupageData(rawData, resolved);

  if (parsed.totalSlots <= 0 || parsed.teachers.length === 0) {
    throw new Error(
      `Data EduPage (#${resolved.ttNum}) kosong atau gagal dihuraikan (${parsed.totalSlots} slot).`
    );
  }

  // 3. Jika persekitaran membenarkan (Node.js file system), simpan ke fail JSON tempatan
  try {
    const dataFilePath = path.join(process.cwd(), 'src', 'data', 'timetable.json');
    if (fs.existsSync(path.dirname(dataFilePath))) {
      await fs.promises.writeFile(
        dataFilePath,
        JSON.stringify(parsed, null, 2),
        'utf-8'
      );
    }
    const backendDataPath = path.join(process.cwd(), 'backend', 'data', 'timetable.json');
    if (fs.existsSync(path.dirname(backendDataPath))) {
      await fs.promises.writeFile(
        backendDataPath,
        JSON.stringify(parsed, null, 2),
        'utf-8'
      );
    }
  } catch (fsError) {
    // Pada persekitaran serverless read-only, ralat tulis fail diabaikan secara selamat
    console.warn('Nota: Gagal menulis fail JSON ke disk (mungkin read-only serverless):', fsError);
  }

  return parsed;
}
