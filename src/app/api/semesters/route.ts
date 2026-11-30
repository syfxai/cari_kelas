import { NextRequest, NextResponse } from 'next/server';
import { getSemesterMetadata } from '@/lib/timetableService';
import { getCloudSemestersConfig } from '@/lib/cloudStore';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

export async function GET(request: NextRequest) {
  try {
    const config = await getCloudSemestersConfig();
    const cookieSemester = request.cookies.get('kptm_semester')?.value;
    const requestedSemester = request.nextUrl.searchParams.get('semester');

    const activeSemester = requestedSemester || cookieSemester || config.activeSemester || 'current';
    const currentMeta = getSemesterMetadata(activeSemester) || config.semesters[0];

    return NextResponse.json(
      {
        success: true,
        activeSemester,
        currentSemesterMeta: currentMeta,
        semesters: config.semesters,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        message: error instanceof Error ? error.message : 'Ralat mengambil senarai semester.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
