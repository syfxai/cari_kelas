import { NextRequest, NextResponse } from 'next/server';
import {
  OWNER_COOKIE_NAME,
  OWNER_SESSION_MAX_AGE_SEC,
  createOwnerSessionToken,
  isOwnerAuthorized,
  isPublicKptmFormEnabled,
  verifyOwnerPassphrase,
} from '@/lib/ownerAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  return NextResponse.json({
    success: true,
    authorized: isOwnerAuthorized(request),
    isPublic: isPublicKptmFormEnabled(),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { passphrase?: string };
    const passphrase = String(body?.passphrase || '');

    if (!verifyOwnerPassphrase(passphrase)) {
      await new Promise(resolve => setTimeout(resolve, 300));
      return NextResponse.json(
        {
          success: false,
          message: 'Kod akses tidak sah atau belum dikonfigurasi di pelayan.',
        },
        { status: 401 }
      );
    }

    const token = createOwnerSessionToken();
    if (!token) {
      return NextResponse.json(
        {
          success: false,
          message: 'Kod akses belum dikonfigurasi di pelayan.',
        },
        { status: 500 }
      );
    }

    const response = NextResponse.json({
      success: true,
      authorized: true,
    });

    response.cookies.set(OWNER_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: OWNER_SESSION_MAX_AGE_SEC,
    });

    return response;
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: 'Permintaan tidak sah.',
      },
      { status: 400 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({
    success: true,
    authorized: false,
  });

  response.cookies.set(OWNER_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

  return response;
}
