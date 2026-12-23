import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { sortAnnouncements, decodeSession, ADMIN_SESSION_COOKIE, createNotification } from '@/lib/urban-voice'

// GET /api/uv/announcements — list (citizen view: filter out expired)
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const ward = url.searchParams.get('ward')
    const includeExpired = url.searchParams.get('includeExpired') === '1'

    const now = new Date()
    const where: any = {}
    if (ward) where.ward = ward
    if (!includeExpired) {
      where.OR = [
        { expiresAt: null },
        { expiresAt: { gt: now } },
      ]
    }

    const items = await db.announcement.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ announcements: sortAnnouncements(items) })
  } catch (err: any) {
    console.error('[api/uv/announcements GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/uv/announcements — admin creates a new announcement
export async function POST(req: NextRequest) {
  try {
    // Auth check
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    if (!session) {
      return NextResponse.json({ error: 'Admin authentication required' }, { status: 401 })
    }

    const body = await req.json()
    const { title, content, category, priority, ward, pinned, expiresAt } = body

    if (!title || !content) {
      return NextResponse.json({ error: 'Title and content are required' }, { status: 400 })
    }

    const ann = await db.announcement.create({
      data: {
        title,
        content,
        category: category || 'general',
        priority: priority || 'normal',
        ward: ward || null,
        pinned: Boolean(pinned),
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        authorName: session.displayName,
      },
    })

    // Notify admins of the new broadcast (ward-scoped if applicable)
    await createNotification({
      type: 'broadcast',
      title: `New ${priority || 'normal'} announcement: ${title.slice(0, 60)}${title.length > 60 ? '…' : ''}`,
      message: `${session.displayName} broadcasted a ${category || 'general'} announcement${ward ? ` for ${ward}` : ' city-wide'}.`,
      targetRole: 'admin',
      targetWard: ward || null,
    })

    return NextResponse.json({ success: true, announcement: ann })
  } catch (err: any) {
    console.error('[api/uv/announcements POST]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
