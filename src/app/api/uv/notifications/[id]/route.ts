import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { decodeSession, ADMIN_SESSION_COOKIE } from '@/lib/urban-voice'

// PUT /api/uv/notifications/[id] — mark as read (or unread)
export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    if (!session) {
      return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
    }
    const { id } = await params
    const body = await req.json()
    const read = body.read === false ? false : true
    await db.notification.update({
      where: { id },
      data: { read },
    })
    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[api/uv/notifications PUT]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/uv/notifications/[id]?action=mark-all-read — handled differently
// DELETE — delete a notification
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    if (!session) {
      return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
    }
    const { id } = await params
    await db.notification.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[api/uv/notifications DELETE]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
