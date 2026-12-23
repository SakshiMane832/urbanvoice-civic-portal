// Seed UrbanVoice sample announcements + issues
// Run: `bun run scripts/seed-urban-voice.ts`

import { db } from '../src/lib/db'
import { SAMPLE_ANNOUNCEMENTS, SAMPLE_ISSUES, SAMPLE_COMMENTS, SAMPLE_UPVOTES } from '../src/lib/urban-voice-seed'

async function main() {
  console.log('Seeding UrbanVoice sample data...')

  // Clear existing UV data first (keeps InsureRight data intact)
  console.log('  Clearing existing UV data...')
  await db.issueComment.deleteMany({})
  await db.cityIssue.deleteMany({})
  await db.announcement.deleteMany({})
  console.log('  Cleared.')

  // Insert announcements
  console.log(`  Inserting ${SAMPLE_ANNOUNCEMENTS.length} announcements...`)
  for (const ann of SAMPLE_ANNOUNCEMENTS) {
    await db.announcement.create({ data: ann })
  }

  // Insert issues (with relative dates)
  console.log(`  Inserting ${SAMPLE_ISSUES.length} issues...`)
  const createdIssues = []
  for (let i = 0; i < SAMPLE_ISSUES.length; i++) {
    const issue = SAMPLE_ISSUES[i]
    const createdAt = new Date(Date.now() - issue.daysAgo * 24 * 60 * 60 * 1000)
    const resolvedAt = issue.resolvedDaysAgo != null
      ? new Date(Date.now() - issue.resolvedDaysAgo * 24 * 60 * 60 * 1000)
      : null

    const ticketSeq = String(i + 1).padStart(5, '0')
    const ticketId = `URV-${new Date().getFullYear()}-${ticketSeq}`

    const created = await db.cityIssue.create({
      data: {
        ticketId,
        title: issue.title,
        description: issue.description,
        category: issue.category,
        ward: issue.ward,
        locationText: issue.locationText,
        lat: (issue as any).lat ?? null,
        lng: (issue as any).lng ?? null,
        reporterName: issue.reporterName || null,
        reporterPhone: issue.reporterPhone || null,
        reporterEmail: issue.reporterEmail || null,
        isAnonymous: Boolean(issue.isAnonymous),
        status: issue.status,
        priority: issue.priority,
        assignedTo: issue.assignedTo || null,
        upvotes: SAMPLE_UPVOTES.find(u => u.issueIdx === i)?.upvotes ?? 0,
        createdAt,
        updatedAt: resolvedAt || createdAt,
        resolvedAt,
      },
    })
    createdIssues.push(created)

    // Initial system comment for each issue
    await db.issueComment.create({
      data: {
        issueId: created.id,
        authorName: 'UrbanVoice System',
        authorRole: 'admin',
        content: `Issue ticket ${ticketId} created and submitted for municipal review.`,
        newStatus: 'submitted',
        createdAt,
      },
    })
  }

  // Insert sample admin comments
  console.log(`  Inserting ${SAMPLE_COMMENTS.length} admin comments...`)
  for (const c of SAMPLE_COMMENTS) {
    const issue = createdIssues[c.issueIdx]
    if (!issue) continue
    // Time-shift the comment to be between issue creation and now
    const issueCreated = new Date(issue.createdAt).getTime()
    const now = Date.now()
    const commentTime = new Date(issueCreated + (now - issueCreated) * 0.5)

    await db.issueComment.create({
      data: {
        issueId: issue.id,
        authorName: c.authorName,
        authorRole: c.authorRole,
        content: c.content,
        newStatus: c.newStatus || null,
        createdAt: commentTime,
      },
    })

    // If this comment set a new status, update the issue's status too
    if (c.newStatus) {
      await db.cityIssue.update({
        where: { id: issue.id },
        data: {
          status: c.newStatus,
          updatedAt: commentTime,
          resolvedAt: c.newStatus === 'resolved' ? commentTime : (issue.resolvedAt ? new Date(issue.resolvedAt) : null),
        },
      })
    }
  }

  // Summary
  const finalCounts = await Promise.all([
    db.announcement.count(),
    db.cityIssue.count(),
    db.issueComment.count(),
  ])
  console.log(`\n✓ Seeding complete:`)
  console.log(`  Announcements: ${finalCounts[0]}`)
  console.log(`  Issues: ${finalCounts[1]}`)
  console.log(`  Comments: ${finalCounts[2]}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await db.$disconnect()
  })
