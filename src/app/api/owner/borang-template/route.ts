import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { isOwnerAuthorized } from '@/lib/ownerAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  if (!isOwnerAuthorized(request)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  const templatePath = path.join(
    process.cwd(),
    'src',
    'assets',
    'private',
    'kptm_borang_ganti.jpg'
  );

  try {
    const fileBuffer = fs.readFileSync(templatePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/jpeg',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return new NextResponse('Template not found', { status: 404 });
  }
}
