import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  generateTicketId, CATEGORY_META, geocodeLocation,
  findDuplicateIssues, createNotification,
  decodeSession, ADMIN_SESSION_COOKIE, getWardScope,
  type IssueCategory, type IssuePriority,
} from '@/lib/urban-voice'

// GET /api/uv/issues — list with optional filters (status, category, ward, priority, limit, recent, sort)
// If the requester is an authenticated ward-officer, results are scoped to their assigned ward
// unless they explicitly request a different ward (which would be denied in production).
export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const status = url.searchParams.get('status')
    const category = url.searchParams.get('category')
    const ward = url.searchParams.get('ward')
    const priority = url.searchParams.get('priority')
    const limit = parseInt(url.searchParams.get('limit') || '0', 10) || 0
    const recent = url.searchParams.get('recent') === '1'
    const sort = url.searchParams.get('sort') || 'recent' // 'recent' | 'trending'

    // Check for admin session — ward officers get scoped to their assigned ward
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    const sessionWardScope = getWardScope(session)

    const where: any = {}
    if (status) where.status = status
    if (category) where.category = category
    if (priority) where.priority = priority
    // Ward filtering: ward officer session overrides any ward param to their assigned ward
    if (sessionWardScope) {
      where.ward = sessionWardScope
    } else if (ward) {
      where.ward = ward
    }

    const orderBy: any = sort === 'trending'
      ? [{ upvotes: 'desc' as const }, { createdAt: 'desc' as const }]
      : { createdAt: 'desc' as const }

    let issues = await db.cityIssue.findMany({
      where,
      orderBy,
      take: limit > 0 ? limit : undefined,
      include: { comments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    })

    // For recent view, only show non-resolved
    if (recent) {
      issues = issues.filter(i => i.status !== 'resolved' && i.status !== 'rejected')
    }

    // Strip reporter contact info if anonymous
    const sanitized = issues.map(i => ({
      id: i.id,
      ticketId: i.ticketId,
      title: i.title,
      description: i.description,
      category: i.category,
      ward: i.ward,
      locationText: i.locationText,
      lat: i.lat,
      lng: i.lng,
      isAnonymous: i.isAnonymous,
      reporterName: i.isAnonymous ? null : i.reporterName,
      hasImage: Boolean(i.imageUrl),
      imageUrl: i.imageUrl,
      status: i.status,
      priority: i.priority,
      assignedTo: i.assignedTo,
      upvotes: i.upvotes,
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
      resolvedAt: i.resolvedAt,
      lastComment: i.comments[0] || null,
    }))

    return NextResponse.json({ issues: sanitized, count: sanitized.length })
  } catch (err: any) {
    console.error('[api/uv/issues GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// POST /api/uv/issues — citizen reports a new issue
export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const {
      title, description, category, ward, locationText,
      reporterName, reporterPhone, reporterEmail, isAnonymous,
      imageUrl,
    } = body

    if (!title || title.trim().length < 5) {
      return NextResponse.json({ error: 'Title must be at least 5 characters' }, { status: 400 })
    }
    if (!description || description.trim().length < 10) {
      return NextResponse.json({ error: 'Description must be at least 10 characters' }, { status: 400 })
    }
    if (!locationText || locationText.trim().length < 3) {
      return NextResponse.json({ error: 'Location is required' }, { status: 400 })
    }

    const validCategory = (Object.keys(CATEGORY_META) as IssueCategory[]).includes(category)
      ? category
      : 'other'

    const ticketId = await generateTicketId()

    // Auto-geocode the location text (best-effort, non-blocking on failure)
    // Combine ward + locationText for better accuracy
    const geocodeQuery = ward ? `${locationText}, ${ward.split('—')[1]?.trim() || ward}` : locationText
    const coords = await geocodeLocation(geocodeQuery)

    // Duplicate detection — check for nearby issues (same category, within 250m)
    let duplicates: Array<{ ticketId: string; title: string; distance: number; status: string }> = []
    if (coords) {
      duplicates = await findDuplicateIssues(coords.lat, coords.lng, validCategory, 250)
    }

    const issue = await db.cityIssue.create({
      data: {
        ticketId,
        title: title.trim(),
        description: description.trim(),
        category: validCategory,
        ward: ward || null,
        locationText: locationText.trim(),
        lat: coords?.lat ?? null,
        lng: coords?.lng ?? null,
        reporterName: isAnonymous ? null : (reporterName || null),
        reporterPhone: isAnonymous ? null : (reporterPhone || null),
        reporterEmail: isAnonymous ? null : (reporterEmail || null),
        isAnonymous: Boolean(isAnonymous),
        imageUrl: imageUrl || null,
        status: 'submitted',
        priority: 'normal', // default; admin may escalate later
      },
    })

    // Auto-add a system comment marking the issue as submitted
    await db.issueComment.create({
      data: {
        issueId: issue.id,
        authorName: 'UrbanVoice System',
        authorRole: 'admin',
        content: `Issue ticket ${ticketId} created and submitted for municipal review. You will receive updates here as the status changes.`,
        newStatus: 'submitted',
      },
    })

    // Notify admins + ward officer for the issue's ward
    await createNotification({
      type: 'new-issue',
      title: `New issue reported: ${ticketId}`,
      message: `${title.trim().slice(0, 80)}${title.length > 80 ? '…' : ''} — ${validCategory} in ${ward || 'unspecified ward'}.`,
      targetRole: 'admin',
      targetWard: ward || null,
      relatedIssueId: issue.id,
    })
    // If duplicates were found, also flag them
    if (duplicates.length > 0) {
      await createNotification({
        type: 'duplicate-flag',
        title: `Possible duplicate: ${ticketId}`,
        message: `New issue may duplicate ${duplicates.length} existing report(s): ${duplicates.map(d => d.ticketId).join(', ')}. Closest is ${Math.round(duplicates[0].distance)}m away.`,
        targetRole: 'admin',
        targetWard: ward || null,
        relatedIssueId: issue.id,
      })
    }

    return NextResponse.json({
      success: true,
      ticketId,
      issueId: issue.id,
      duplicates: duplicates.map(d => ({ ticketId: d.ticketId, title: d.title, distance: Math.round(d.distance), status: d.status })),
      message: 'Issue submitted successfully. Save your ticket ID to track progress.',
    })
  } catch (err: any) {
    console.error('[api/uv/issues POST]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// PUT /api/uv/issues — bulk upvote (no auth needed; one per browser session ideally)
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json()
    const { issueId, action } = body
    if (!issueId || action !== 'upvote') {
      return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }
    const updated = await db.cityIssue.update({
      where: { id: issueId },
      data: { upvotes: { increment: 1 } },
    })
    return NextResponse.json({ success: true, upvotes: updated.upvotes })
  } catch (err: any) {
    console.error('[api/uv/issues PUT]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
