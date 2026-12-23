import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { decodeSession, ADMIN_SESSION_COOKIE, getWardScope, computeUrbanVoiceStats, CITY_WARDS } from '@/lib/urban-voice'

// GET /api/uv/stats — dashboard summary stats
// Ward officers get scoped stats for their assigned ward
export async function GET(req: NextRequest) {
  try {
    const cookie = req.cookies.get(ADMIN_SESSION_COOKIE)?.value
    const session = decodeSession(cookie)
    const wardScope = getWardScope(session)

    if (wardScope) {
      // Ward-scoped stats
      const issues = await db.cityIssue.findMany({
        where: { ward: wardScope },
        select: { status: true, priority: true, category: true, ward: true, createdAt: true, resolvedAt: true, lat: true, lng: true },
      })
      const announcements = await db.announcement.findMany({
        where: { OR: [{ ward: null }, { ward: wardScope }] },
        select: { priority: true, pinned: true, category: true, createdAt: true, expiresAt: true },
      })

      const statusCounts: Record<string, number> = {}
      issues.forEach(i => { statusCounts[i.status] = (statusCounts[i.status] || 0) + 1 })
      const categoryCounts: Record<string, number> = {}
      issues.forEach(i => { categoryCounts[i.category] = (categoryCounts[i.category] || 0) + 1 })

      const resolved = issues.filter(i => i.resolvedAt && i.status === 'resolved')
      const avgResolutionHours = resolved.length > 0
        ? resolved.reduce((sum, i) => sum + (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60), 0) / resolved.length
        : 0

      return NextResponse.json({
        scoped: true,
        ward: wardScope,
        totals: {
          issues: issues.length,
          announcements: announcements.length,
          activeAnnouncements: announcements.filter(a => !a.expiresAt || new Date(a.expiresAt) > new Date()).length,
          pendingReview: issues.filter(i => i.status === 'submitted').length,
          inProgress: issues.filter(i => i.status === 'in-progress').length,
          resolved: issues.filter(i => i.status === 'resolved').length,
        },
        statusCounts,
        categoryCounts,
        wardCounts: { [wardScope]: issues.length },
        wardDensity: [{
          ward: wardScope,
          total: issues.length,
          submitted: issues.filter(i => i.status === 'submitted').length,
          underReview: issues.filter(i => i.status === 'under-review').length,
          inProgress: issues.filter(i => i.status === 'in-progress').length,
          resolved: issues.filter(i => i.status === 'resolved').length,
          rejected: issues.filter(i => i.status === 'rejected').length,
          urgent: issues.filter(i => i.priority === 'urgent').length,
        }],
        geoIssues: issues.filter(i => i.lat != null && i.lng != null).map(i => ({
          lat: i.lat!, lng: i.lng!, ward: i.ward, status: i.status, priority: i.priority, category: i.category,
        })),
        avgResolutionHours: Math.round(avgResolutionHours * 10) / 10,
      })
    }

    // Full city-wide stats for super-admin / unauthenticated
    const stats = await computeUrbanVoiceStats()
    return NextResponse.json({ scoped: false, ...stats })
  } catch (err: any) {
    console.error('[api/uv/stats GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
