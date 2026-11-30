import { NextRequest, NextResponse } from 'next/server';
import {
  calculateSmartMultiDistributionWithMeta,
  ensureCloudDbLoaded,
  getClassSchedulesForSlots,
} from '@/lib/timetableService';
import type { TimetableSlot } from '@/lib/types';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, max-age=0',
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { teacher, slots, variant } = body as {
      teacher: string;
      slots: TimetableSlot[];
      variant?: number;
    };

    if (!teacher || !slots || !Array.isArray(slots)) {
      return NextResponse.json(
        { success: false, message: 'Parameter teacher dan slots diperlukan.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const semester = request.nextUrl.searchParams.get('semester') || request.cookies.get('kptm_semester')?.value || 'current';
    await ensureCloudDbLoaded(semester);
    const variantNum = typeof variant === 'number' && Number.isFinite(variant) ? variant : 0;
    const distributionResult = calculateSmartMultiDistributionWithMeta(teacher, slots, semester, variantNum);
    const classSchedules = getClassSchedulesForSlots(slots, semester);

    return NextResponse.json(
      {
        success: true,
        data: distributionResult.plans,
        classSchedules,
        variantIndex: distributionResult.variantIndex,
        totalVariants: distributionResult.totalVariants,
        semester,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return NextResponse.json(
      { success: false, message: error instanceof Error ? error.message : 'Gagal memproses perancangan jadual ganti.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
