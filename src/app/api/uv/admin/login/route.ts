import { NextRequest, NextResponse } from 'next/server'
import { verifyAdmin, encodeSession, ADMIN_SESSION_COOKIE } from '@/lib/urban-voice'

// POST /api/uv/admin/login — body: { username, password }
// Sets an HTTP-only cookie with the encoded session on success
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { username, password } = body
    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required' }, { status: 400 })
    }
    const session = verifyAdmin(String(username), String(password))
    if (!session) {
      return NextResponse.json({ error: 'Invalid username or password' }, { status: 401 })
    }
    const token = encodeSession(session)
    const res = NextResponse.json({ success: true, session })
    res.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60, // 8 hours
    })
    return res
  } catch (err: any) {
    console.error('[api/uv/admin/login POST]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/uv/admin/login?logout=1 — logout
export async function DELETE() {
  const res = NextResponse.json({ success: true })
  res.cookies.set(ADMIN_SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 })
  return res
}
