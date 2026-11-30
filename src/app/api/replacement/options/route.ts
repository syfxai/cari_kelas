import { NextRequest, NextResponse } from 'next/server';
import { calculateReplacementOptions, ensureCloudDbLoaded, type ReplacementQueryRequest } from '@/lib/timetableService';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

const PYTHON_API = process.env.PYTHON_API_URL;

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as ReplacementQueryRequest;

    // 1. If explicit external Python API is configured, try proxying first
    if (PYTHON_API) {
      try {
        const response = await fetch(`${PYTHON_API}/api/replacement/options`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await response.json();
        return NextResponse.json(data, { status: response.status, headers: NO_STORE_HEADERS });
      } catch {
        // Fallback to native TypeScript execution below
      }
    }

    // 2. Native TypeScript execution (Works 100% on Netlify, Vercel & Node.js)
    const semester = request.nextUrl.searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';
    await ensureCloudDbLoaded(semester);
    const result = calculateReplacementOptions(body, semester);
    return NextResponse.json(
      {
        success: true,
        data: result,
        semester,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Gagal menyemak slot ganti.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
}
