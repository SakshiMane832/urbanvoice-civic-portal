import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import {
  decodeSession, ADMIN_SESSION_COOKIE, isValidStatusTransition, createNotification,
  type IssueStatus,
} from '@/lib/urban-voice'

// GET /api/uv/issues/[id] — full detail with comments
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const issue = await db.cityIssue.findUnique({
      where: { id },
      include: { comments: { orderBy: { createdAt: 'asc' } } },
    })
    if (!issue) return NextResponse.json({ error: 'Issue not found' }, { status: 404 })

    // Strip contact info if anonymous (unless admin session)
    const cookie = _req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const isAdmin = Boolean(decodeSession(cookie))

    const sanitized = {
      ...issue,
      reporterName: issue.isAnonymous && !isAdmin ? null : issue.reporterName,
      reporterPhone: issue.isAnonymous && !isAdmin ? null : issue.reporterPhone,
      reporterEmail: issue.isAnonymous && !isAdmin ? null : issue.reporterEmail,
      hasImage: Boolean(issue.imageUrl),
      // Remap `comments` (DB relation name) → `timeline` (UI field name)
      timeline: (issue.comments || []).map(c => ({
        id: c.id,
        authorName: c.authorName,
        authorRole: c.authorRole,
        content: c.content,
        newStatus: c.newStatus,
        createdAt: c.createdAt,
      })),
    }
    // Remove the raw comments array so the response only exposes `timeline`
    delete (sanitized as any).comments

    return NextResponse.json({ issue: sanitized })
  } catch (err: any) {
    console.error('[api/uv/issues/[id] GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

// PUT /api/uv/issues/[id] — admin updates status / priority / assignment
// Body: { action: 'update-status' | 'update-priority' | 'assign' | 'comment', ... }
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

    const issue = await db.cityIssue.findUnique({ where: { id } })
    if (!issue) return NextResponse.json({ error: 'Issue not found' }, { status: 404 })

    if (body.action === 'update-status') {
      const newStatus = body.status as IssueStatus
      const current = issue.status as IssueStatus
      if (!isValidStatusTransition(current, newStatus)) {
        return NextResponse.json({
          error: `Invalid status transition: ${current} → ${newStatus}`,
        }, { status: 400 })
      }
      const updateData: any = {
        status: newStatus,
        updatedAt: new Date(),
      }
      if (newStatus === 'resolved' && !issue.resolvedAt) {
        updateData.resolvedAt = new Date()
      }
      if (newStatus !== 'resolved' && newStatus !== 'rejected') {
        updateData.resolvedAt = null
      }

      const updated = await db.cityIssue.update({ where: { id }, data: updateData })

      // Add comment recording the status change
      if (body.comment && String(body.comment).trim().length > 0) {
        await db.issueComment.create({
          data: {
            issueId: id,
            authorName: session.displayName,
            authorRole: 'admin',
            content: String(body.comment).trim(),
            newStatus,
          },
        })
      } else {
        // System auto-comment if admin provided none
        await db.issueComment.create({
          data: {
            issueId: id,
            authorName: session.displayName,
            authorRole: 'admin',
            content: `Status updated from "${current}" to "${newStatus}".`,
            newStatus,
          },
        })
      }

      // Notify admins of the status change (targeted to issue's ward if applicable)
      await createNotification({
        type: 'status-change',
        title: `${issue.ticketId}: status → ${newStatus}`,
        message: `${session.displayName} updated ${issue.ticketId} from "${current}" to "${newStatus}".${issue.ward ? ` Ward: ${issue.ward}.` : ''}`,
        targetRole: 'admin',
        targetWard: issue.ward || null,
        relatedIssueId: id,
      })

      return NextResponse.json({ success: true, issue: updated })
    }

    if (body.action === 'update-priority') {
      const updated = await db.cityIssue.update({
        where: { id },
        data: { priority: body.priority },
      })
      await db.issueComment.create({
        data: {
          issueId: id,
          authorName: session.displayName,
          authorRole: 'admin',
          content: `Priority changed to "${body.priority}".`,
        },
      })
      return NextResponse.json({ success: true, issue: updated })
    }

    if (body.action === 'assign') {
      const updated = await db.cityIssue.update({
        where: { id },
        data: { assignedTo: body.assignedTo || null, status: issue.status === 'submitted' ? 'under-review' : issue.status },
      })
      await db.issueComment.create({
        data: {
          issueId: id,
          authorName: session.displayName,
          authorRole: 'admin',
          content: body.assignedTo
            ? `Assigned to ${body.assignedTo}.`
            : 'Assignment cleared.',
        },
      })
      return NextResponse.json({ success: true, issue: updated })
    }

    if (body.action === 'comment') {
      if (!body.content || String(body.content).trim().length === 0) {
        return NextResponse.json({ error: 'Comment content is required' }, { status: 400 })
      }
      await db.issueComment.create({
        data: {
          issueId: id,
          authorName: session.displayName,
          authorRole: 'admin',
          content: String(body.content).trim(),
        },
      })
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
  } catch (err: any) {
    console.error('[api/uv/issues/[id] PUT]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
