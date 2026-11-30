import { NextRequest, NextResponse } from 'next/server';
import { ensureCloudDbLoaded, getTeachersList, getTimetableDb, setTimetableDb } from '@/lib/timetableService';
import { fetchLiveEdupageTimetable } from '@/lib/edupageScraper';
import { saveLiveEdupageToCloud } from '@/lib/cloudStore';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

export async function GET(request: NextRequest) {
  try {
    const semester = request.nextUrl.searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';
    const db = await ensureCloudDbLoaded(semester);
    const teachers = getTeachersList(semester);
    return NextResponse.json(
      {
        success: true,
        data: teachers,
        scrapedAt: db.scrapedAt,
        semester,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Ralat pangkalan data pensyarah.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST() {
  try {
    const knownTtNum = getTimetableDb('current').ttNum;
    const freshDb = await fetchLiveEdupageTimetable(knownTtNum);
    setTimetableDb(freshDb, 'current');
    const cloudResult = await saveLiveEdupageToCloud(freshDb);
    const teachers = getTeachersList('current');

    return NextResponse.json(
      {
        success: true,
        message: `${teachers.length} pensyarah berjaya dikemas kini dari EduPage.`,
        data: teachers,
        scrapedAt: freshDb.scrapedAt,
        persistedToCloud: cloudResult.persisted,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    console.error('Ralat kemas kini pensyarah:', error);
    const teachers = getTeachersList('current');
    const db = getTimetableDb('current');

    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error
          ? `Gagal berhubung ke EduPage: ${error.message}`
          : 'Gagal mengemas kini dari EduPage. Menggunakan data sedia ada.',
        data: teachers,
        scrapedAt: db.scrapedAt,
      },
      { headers: NO_STORE_HEADERS }
    );
  }
}
