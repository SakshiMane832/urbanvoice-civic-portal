import { NextRequest, NextResponse } from 'next/server'
import { decodeSession, ADMIN_SESSION_COOKIE, getNotificationsForSession, getUnreadNotificationCount } from '@/lib/urban-voice'

// GET /api/uv/notifications — list notifications for the current admin session
export async function GET(req: NextRequest) {
  try {
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    if (!session) {
      return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
    }
    const url = new URL(req.url)
    const unreadOnly = url.searchParams.get('unreadOnly') === '1'

    let notifications = await getNotificationsForSession(session, 30)
    if (unreadOnly) {
      notifications = notifications.filter(n => !n.read)
    }

    const unreadCount = await getUnreadNotificationCount(session)
    return NextResponse.json({ notifications, unreadCount, sessionRole: session.role, sessionWard: session.assignedWard || null })
  } catch (err: any) {
    console.error('[api/uv/notifications GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
