import { NextRequest, NextResponse } from 'next/server';
import { ensureCloudDbLoaded, getClassByName, getClassesList } from '@/lib/timetableService';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const PYTHON_API = process.env.PYTHON_API_URL;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const name = searchParams.get('name');
  const semester = searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';

  // 1. If explicit external Python API is configured, try proxying first
  if (PYTHON_API) {
    try {
      if (name) {
        const res = await fetch(`${PYTHON_API}/api/classes/${encodeURIComponent(name)}`);
        const data = await res.json();
        return NextResponse.json(data);
      }
      const res = await fetch(`${PYTHON_API}/api/classes`);
      const data = await res.json();
      if (data.success) {
        return NextResponse.json({
          success: true,
          data: data.data.map((c: { name: string }) => ({ id: c.name, name: c.name })),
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
    if (name) {
      const cls = getClassByName(name, semester);
      if (cls) {
        return NextResponse.json({ success: true, data: cls, semester }, { headers: NO_STORE_HEADERS });
      }
      return NextResponse.json(
        { success: false, message: `Kelas '${name}' tidak dijumpai.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const classes = getClassesList(semester);
    return NextResponse.json({ success: true, data: classes, semester }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Ralat memproses data kelas.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
