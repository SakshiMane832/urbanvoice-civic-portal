import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { CITY_WARDS } from '@/lib/urban-voice'

// GET /api/uv/wards — list all wards with issue counts
export async function GET() {
  try {
    const issues = await db.cityIssue.findMany({ select: { ward: true } })

    // Start with the registry wards, then add any ad-hoc wards from existing issues
    const wardCounts: Record<string, number> = {}
    CITY_WARDS.forEach(w => { wardCounts[w] = 0 })
    issues.forEach(i => {
      if (i.ward) wardCounts[i.ward] = (wardCounts[i.ward] || 0) + 1
    })

    const wards = Object.entries(wardCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))

    return NextResponse.json({
      wards,
      totalIssues: issues.length,
    })
  } catch (err: any) {
    console.error('[api/uv/wards GET]', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
