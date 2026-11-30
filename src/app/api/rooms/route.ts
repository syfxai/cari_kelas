import { NextRequest, NextResponse } from 'next/server';
import { ensureCloudDbLoaded, getAvailableRooms, getRoomsList } from '@/lib/timetableService';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const PYTHON_API = process.env.PYTHON_API_URL;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const day = searchParams.get('day');
  const time = searchParams.get('time');
  const timeEnd = searchParams.get('time_end') || searchParams.get('timeEnd') || '';
  const semester = searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';

  // 1. If explicit external Python API is configured, try proxying first
  if (PYTHON_API) {
    try {
      if (day && time) {
        const url = new URL(`${PYTHON_API}/api/rooms/available`);
        url.searchParams.set('day', day);
        url.searchParams.set('time', time);
        if (timeEnd) {
          url.searchParams.set('time_end', timeEnd);
        }
        const res = await fetch(url.toString());
        const data = await res.json();
        return NextResponse.json(data);
      }

      const res = await fetch(`${PYTHON_API}/api/rooms`);
      const data = await res.json();
      if (data.success) {
        return NextResponse.json({
          success: true,
          data: data.data.map((r: { name: string }) => ({ id: r.name, name: r.name })),
        });
      }
      return NextResponse.json(data);
    } catch {
      // Fallback to native TypeScript execution below
    }
  }

  // 2. Native TypeScript execution (Works 100% on Netlify, Vercel & Node.js)
  try {
    await ensureCloudDbLoaded(semester);
    if (day && time) {
      const data = getAvailableRooms(day, time, timeEnd, semester);
      return NextResponse.json(
        {
          success: true,
          data,
          semester,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const rooms = getRoomsList(semester);
    return NextResponse.json({ success: true, data: rooms, semester }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Ralat memproses ketersediaan bilik.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
