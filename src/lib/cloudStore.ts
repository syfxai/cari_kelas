import { getStore } from '@netlify/blobs';
import rawTimetableData from '@/data/timetable.json';
import rawPreviousTimetableData from '@/data/timetable_previous.json';
import semestersConfigData from '@/data/semesters.json';
import type { RawTimetableDatabase } from './timetableService';
import type { SemestersConfig } from './types';

const STORE_NAME = 'kptm_timetable';

/**
 * Mendapatkan store Netlify Blobs dengan selamat (fallback jika persekitaran local tanpa Netlify CLI).
 */
function getSafeBlobStore() {
  try {
    return getStore(STORE_NAME);
  } catch {
    return null;
  }
}

export interface CloudSaveResult {
  persisted: boolean;
  storage: 'netlify-blobs' | 'unavailable';
  rolledArchive: boolean;
}

function parseScrapedTimestamp(iso?: string): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Mengambil data jadual daripada Netlify Blobs (dengan fallback kepada fail JSON tempatan).
 * Jika deploy baharu membawa JSON tempatan yang lebih terkini berbanding blob lama, JSON tempatan diutamakan.
 */
export async function getCloudTimetable(
  semesterId: string = 'current'
): Promise<RawTimetableDatabase> {
  const semKey = semesterId === 'previous' ? 'previous' : 'current';
  const localFallback = (semKey === 'previous'
    ? rawPreviousTimetableData
    : rawTimetableData) as unknown as RawTimetableDatabase;
  const store = getSafeBlobStore();

  if (store) {
    try {
      const blobData = await store.get(semKey, { type: 'json' });
      if (blobData && typeof blobData === 'object' && 'classes' in blobData) {
        const parsedBlob = blobData as RawTimetableDatabase;
        if (semKey === 'previous') {
          return parsedBlob;
        }
        const blobTs = parseScrapedTimestamp(parsedBlob.scrapedAt);
        const localTs = parseScrapedTimestamp(localFallback.scrapedAt);
        if (blobTs >= localTs) {
          return parsedBlob;
        }
      }
    } catch (err) {
      console.warn(`[Netlify Blobs] Gagal membaca blob '${semKey}':`, err);
    }
  }

  return localFallback;
}

/**
 * Menyimpan jadual terkini ke Netlify Blobs dengan perlindungan arkib:
 * - Hanya menggilis 'current' -> 'previous' apabila ttNum berubah (semester baharu di EduPage).
 * - Kemas kini dalam semester yang sama tidak memadamkan arkib Semester Lepas.
 */
export async function saveLiveEdupageToCloud(
  freshDb: RawTimetableDatabase
): Promise<CloudSaveResult> {
  const store = getSafeBlobStore();
  if (!store) {
    console.warn('[Netlify Blobs] Store tidak tersedia, data disimpan dalam cache sementara.');
    return { persisted: false, storage: 'unavailable', rolledArchive: false };
  }

  try {
    const [existingCurrent, currentConfig] = await Promise.all([
      getCloudTimetable('current'),
      getCloudSemestersConfig(),
    ]);

    const shouldRollArchive = Boolean(
      existingCurrent.ttNum &&
      freshDb.ttNum &&
      existingCurrent.ttNum !== freshDb.ttNum
    );

    const updatedConfig: SemestersConfig = {
      ...currentConfig,
      activeSemester: 'current',
      semesters: (currentConfig.semesters || []).map(s => {
        if (s.id === 'current') {
          return {
            ...s,
            updatedAt: freshDb.scrapedAt || new Date().toISOString(),
          };
        }
        if (shouldRollArchive && s.id === 'previous' && existingCurrent.scrapedAt) {
          return {
            ...s,
            updatedAt: existingCurrent.scrapedAt,
          };
        }
        return s;
      }),
    };

    const writeOps: Promise<unknown>[] = [
      store.setJSON('current', freshDb),
      store.setJSON('config', updatedConfig),
    ];

    if (shouldRollArchive) {
      writeOps.push(store.setJSON('previous', existingCurrent));
    }

    await Promise.all(writeOps);

    console.log(
      `[Netlify Blobs] Berjaya menyimpan jadual baharu${shouldRollArchive ? ' & gilis semester lepas' : ''}!`
    );
    return {
      persisted: true,
      storage: 'netlify-blobs',
      rolledArchive: shouldRollArchive,
    };
  } catch (err) {
    console.error('[Netlify Blobs] Ralat semasa menyimpan ke Cloud Blobs:', err);
    return { persisted: false, storage: 'unavailable', rolledArchive: false };
  }
}

/**
 * Mengambil konfigurasi semester dari Netlify Blobs (dengan fallback tempatan).
 */
export async function getCloudSemestersConfig(): Promise<SemestersConfig> {
  const localConfig = semestersConfigData as SemestersConfig;
  const store = getSafeBlobStore();
  if (store) {
    try {
      const cfg = await store.get('config', { type: 'json' });
      if (cfg && typeof cfg === 'object' && 'semesters' in cfg) {
        const blobConfig = cfg as SemestersConfig;
        const blobCurrentTs = parseScrapedTimestamp(
          blobConfig.semesters?.find(s => s.id === 'current')?.updatedAt
        );
        const localCurrentTs = parseScrapedTimestamp(
          localConfig.semesters?.find(s => s.id === 'current')?.updatedAt
        );
        if (blobCurrentTs >= localCurrentTs) {
          return blobConfig;
        }
      }
    } catch {
      // Fallback
    }
  }

  return localConfig;
}
