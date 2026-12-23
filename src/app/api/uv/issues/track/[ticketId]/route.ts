import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

// GET /api/uv/issues/track/[ticketId] — citizen tracks issue by ticket ID
// Returns the issue with its full comment timeline
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  try {
    const { ticketId } = await params
    const decoded = decodeURIComponent(ticketId).trim().toUpperCase()

    const issue = await db.cityIssue.findUnique({
      where: { ticketId: decoded },
      include: { comments: { orderBy: { createdAt: 'asc' } } },
    })
    if (!issue) {
      return NextResponse.json({
        error: `No issue found with ticket ID "${decoded}". Please check and try again.`,
      }, { status: 404 })
    }

    // Strip PII (citizen tracking should not see admin's private notes containing phone numbers etc.,
    // but comments are public-facing updates)
    const sanitized = {
      id: issue.id,
      ticketId: issue.ticketId,
      title: issue.title,
      description: issue.description,
      category: issue.category,
      ward: issue.ward,
      locationText: issue.locationText,
      isAnonymous: issue.isAnonymous,
      reporterName: issue.isAnonymous ? null : issue.reporterName,
      hasImage: Boolean(issue.imageUrl),
      imageUrl: issue.imageUrl,
      status: issue.status,
      priority: issue.priority,
      assignedTo: issue.assignedTo,
      upvotes: issue.upvotes,
      createdAt: issue.createdAt,
      updatedAt: issue.updatedAt,
      resolvedAt: issue.resolvedAt,
      timeline: issue.comments.map(c => ({
        id: c.id,
        authorName: c.authorName,
        authorRole: c.authorRole,
        content: c.content,
        newStatus: c.newStatus,
        createdAt: c.createdAt,
      })),
    }

    return NextResponse.json({ issue: sanitized })
  } catch (err: any) {
    console.error('[api/uv/issues/track GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
