import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { decodeSession, ADMIN_SESSION_COOKIE, getWardScope } from '@/lib/urban-voice'

// POST /api/uv/notifications/mark-all-read — mark all unread notifications as read
export async function POST(req: NextRequest) {
  try {
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    if (!session) {
      return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
    }
    const wardScope = getWardScope(session)
    const where: any = { read: false }
    if (session.role === 'ward-officer' && wardScope) {
      where.OR = [
        { targetWard: null, targetRole: { in: ['admin', 'ward-officer'] } },
        { targetWard: wardScope },
      ]
    }
    const result = await db.notification.updateMany({
      where,
      data: { read: true },
    })
    return NextResponse.json({ success: true, updated: result.count })
  } catch (err: any) {
    console.error('[api/uv/notifications/mark-all-read POST]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
