import { NextRequest, NextResponse } from 'next/server';
import { ensureCloudDbLoaded, getTeacherByName, getTeachersList } from '@/lib/timetableService';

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
        const res = await fetch(`${PYTHON_API}/api/teachers/${encodeURIComponent(name)}`);
        const data = await res.json();
        return NextResponse.json(data);
      }
      const res = await fetch(`${PYTHON_API}/api/teachers`);
      const data = await res.json();
      if (data.success) {
        return NextResponse.json({
          success: true,
          data: data.data.map((t: { name: string }) => t.name),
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
      const teacher = getTeacherByName(name, semester);
      if (teacher) {
        return NextResponse.json({ success: true, data: teacher, semester }, { headers: NO_STORE_HEADERS });
      }
      return NextResponse.json(
        { success: false, message: `Pensyarah '${name}' tidak dijumpai.` },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const teachers = getTeachersList(semester);
    return NextResponse.json({ success: true, data: teachers, semester }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Ralat memproses data pensyarah.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
