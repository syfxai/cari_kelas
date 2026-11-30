import { NextRequest, NextResponse } from 'next/server';
import { ensureCloudDbLoaded, getTimetableDb, setTimetableDb } from '@/lib/timetableService';
import { fetchLiveEdupageTimetable } from '@/lib/edupageScraper';
import { saveLiveEdupageToCloud } from '@/lib/cloudStore';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

export async function POST() {
  try {
    const knownTtNum = getTimetableDb('current').ttNum;
    // 1. Ambil data jadual langsung dari EduPage (secara selari ~3 saat)
    const freshDb = await fetchLiveEdupageTimetable(knownTtNum);
    setTimetableDb(freshDb, 'current');

    // 2. Simpan secara automatik ke Netlify Blobs (dengan perlindungan arkib)
    const cloudResult = await saveLiveEdupageToCloud(freshDb);

    return NextResponse.json(
      {
        success: true,
        message: `Jadual EduPage berjaya dikemas kini! ${freshDb.totalSlots} slot dijumpai.`,
        data: {
          teachers: freshDb.teachers.length,
          classes: freshDb.classes.length,
          rooms: freshDb.rooms.length,
          totalSlots: freshDb.totalSlots,
          scrapedAt: freshDb.scrapedAt,
          ttNum: freshDb.ttNum || '',
          ttText: freshDb.ttText || '',
          persistedToCloud: cloudResult.persisted,
          rolledArchive: cloudResult.rolledArchive,
          semester: 'current',
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('Ralat semasa kemas kini live EduPage:', error);

    // Fallback kepada pangkalan data sedia ada jika internet/EduPage terputus
    const currentDb = getTimetableDb('current');
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error
          ? `Gagal berhubung ke EduPage: ${error.message}`
          : 'Gagal mengemas kini dari EduPage. Menggunakan data sedia ada.',
        data: {
          teachers: currentDb.teachers.length,
          classes: currentDb.classes.length,
          rooms: currentDb.rooms.length,
          totalSlots: currentDb.totalSlots,
          scrapedAt: currentDb.scrapedAt,
          ttNum: currentDb.ttNum || '',
          ttText: currentDb.ttText || '',
          semester: 'current',
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const semester = request.nextUrl.searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';
    const db = await ensureCloudDbLoaded(semester);
    return NextResponse.json(
      {
        success: true,
        data: {
          teachers: db.teachers.length,
          classes: db.classes.length,
          rooms: db.rooms.length,
          totalSlots: db.totalSlots,
          scrapedAt: db.scrapedAt,
          ttNum: db.ttNum || '',
          ttText: db.ttText || '',
          semester,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Ralat pangkalan data.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
