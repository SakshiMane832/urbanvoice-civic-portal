import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { decodeSession, ADMIN_SESSION_COOKIE } from '@/lib/urban-voice'

// DELETE /api/uv/announcements/[id] — admin only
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
    await db.announcement.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (err: any) {
    console.error('[api/uv/announcements DELETE]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// PUT /api/uv/announcements/[id] — update (e.g., toggle pinned, edit content)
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
    const updated = await db.announcement.update({
      where: { id },
      data: {
        title: body.title ?? undefined,
        content: body.content ?? undefined,
        category: body.category ?? undefined,
        priority: body.priority ?? undefined,
        ward: body.ward ?? undefined,
        pinned: body.pinned ?? undefined,
        expiresAt: body.expiresAt ? new Date(body.expiresAt) : undefined,
      },
    })
    return NextResponse.json({ success: true, announcement: updated })
  } catch (err: any) {
    console.error('[api/uv/announcements PUT]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
