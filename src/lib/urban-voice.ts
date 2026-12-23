// UrbanVoice — domain logic for civic issue management

import { db } from '@/lib/db'

// ===== Ticket ID generation =====
// Format: URV-YYYY-NNNNN  (e.g., URV-2026-00042)
export async function generateTicketId(): Promise<string> {
  const year = new Date().getFullYear()
  // Count existing issues this year to determine sequence
  const yearPrefix = `URV-${year}-`
  const existing = await db.cityIssue.findMany({
    where: { ticketId: { startsWith: yearPrefix } },
    select: { ticketId: true },
  })
  const maxSeq = existing.reduce((max, i) => {
    const seq = parseInt(i.ticketId.slice(yearPrefix.length), 10)
    return Number.isFinite(seq) && seq > max ? seq : max
  }, 0)
  const next = maxSeq + 1
  return `${yearPrefix}${String(next).padStart(5, '0')}`
}

// ===== Status flow =====
export type IssueStatus = 'submitted' | 'under-review' | 'in-progress' | 'resolved' | 'rejected'
export type IssuePriority = 'low' | 'normal' | 'high' | 'urgent'
export type IssueCategory =
  | 'pothole' | 'streetlight' | 'garbage' | 'water' | 'sewage'
  | 'road' | 'park' | 'noise' | 'tree' | 'street-sign' | 'other'

export const STATUS_ORDER: IssueStatus[] = [
  'submitted', 'under-review', 'in-progress', 'resolved',
]

export const STATUS_META: Record<IssueStatus, { label: string; color: string; bg: string; border: string; icon: string }> = {
  'submitted':     { label: 'Submitted',     color: 'text-slate-700',   bg: 'bg-slate-100',   border: 'border-slate-300',   icon: 'Inbox' },
  'under-review':  { label: 'Under Review',  color: 'text-amber-700',   bg: 'bg-amber-100',   border: 'border-amber-300',   icon: 'Eye' },
  'in-progress':   { label: 'In Progress',   color: 'text-blue-700',    bg: 'bg-blue-100',    border: 'border-blue-300',    icon: 'Loader' },
  'resolved':      { label: 'Resolved',      color: 'text-emerald-700', bg: 'bg-emerald-100', border: 'border-emerald-300', icon: 'CheckCircle' },
  'rejected':      { label: 'Rejected',      color: 'text-red-700',     bg: 'bg-red-100',     border: 'border-red-300',     icon: 'XCircle' },
}

export const PRIORITY_META: Record<IssuePriority, { label: string; color: string; bg: string }> = {
  'low':    { label: 'Low',    color: 'text-slate-600',    bg: 'bg-slate-100' },
  'normal': { label: 'Normal', color: 'text-emerald-700',  bg: 'bg-emerald-100' },
  'high':   { label: 'High',   color: 'text-orange-700',   bg: 'bg-orange-100' },
  'urgent': { label: 'Urgent', color: 'text-red-700',      bg: 'bg-red-100' },
}

export const CATEGORY_META: Record<IssueCategory, { label: string; icon: string }> = {
  'pothole':      { label: 'Pothole',            icon: 'CircleDot' },
  'streetlight':  { label: 'Street Light',       icon: 'Lightbulb' },
  'garbage':      { label: 'Garbage / Waste',    icon: 'Trash2' },
  'water':        { label: 'Water Supply',       icon: 'Droplets' },
  'sewage':       { label: 'Sewage / Drainage',  icon: 'Waves' },
  'road':         { label: 'Road / Footpath',    icon: 'Road' },
  'park':         { label: 'Park / Garden',      icon: 'TreePine' },
  'noise':        { label: 'Noise Pollution',    icon: 'Volume2' },
  'tree':         { label: 'Tree / Branch',      icon: 'TreeDeciduous' },
  'street-sign':  { label: 'Street Sign',        icon: 'Signpost' },
  'other':        { label: 'Other',              icon: 'Flag' },
}

export const ANNOUNCEMENT_CATEGORY_META: Record<string, { label: string; icon: string }> = {
  'event':       { label: 'Event',        icon: 'Calendar' },
  'alert':       { label: 'Alert',        icon: 'Siren' },
  'maintenance': { label: 'Maintenance',  icon: 'Wrench' },
  'safety':      { label: 'Safety',       icon: 'ShieldAlert' },
  'general':     { label: 'General',      icon: 'Info' },
}

// ===== Validation =====
export function isValidStatusTransition(from: IssueStatus, to: IssueStatus): boolean {
  if (from === to) return true
  // Allow transition to rejected from any state
  if (to === 'rejected') return from !== 'rejected' && from !== 'resolved'
  // Allow reopening from rejected
  if (from === 'rejected' && (to === 'submitted' || to === 'under-review')) return true
  // Resolved is terminal unless reopened
  if (from === 'resolved') return to === 'submitted' || to === 'under-review'
  // Forward transitions along the order
  const fromIdx = STATUS_ORDER.indexOf(from)
  const toIdx = STATUS_ORDER.indexOf(to)
  return toIdx > fromIdx
}

// ===== Announcement sorting =====
// Sort: pinned first, then by priority (urgent > high > normal > low), then by createdAt desc
export function sortAnnouncements(items: any[]): any[] {
  const priorityRank: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 }
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    const pa = priorityRank[a.priority] ?? 2
    const pb = priorityRank[b.priority] ?? 2
    if (pa !== pb) return pa - pb
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })
}

// ===== Stats =====
export async function computeUrbanVoiceStats() {
  const [issues, announcements] = await Promise.all([
    db.cityIssue.findMany({ select: { status: true, priority: true, category: true, ward: true, createdAt: true, resolvedAt: true, lat: true, lng: true } }),
    db.announcement.findMany({ select: { priority: true, pinned: true, category: true, createdAt: true } }),
  ])

  const statusCounts: Record<string, number> = {}
  issues.forEach(i => { statusCounts[i.status] = (statusCounts[i.status] || 0) + 1 })

  const categoryCounts: Record<string, number> = {}
  issues.forEach(i => { categoryCounts[i.category] = (categoryCounts[i.category] || 0) + 1 })

  const wardCounts: Record<string, number> = {}
  issues.forEach(i => {
    if (i.ward) wardCounts[i.ward] = (wardCounts[i.ward] || 0) + 1
  })

  // Avg resolution time
  const resolved = issues.filter(i => i.resolvedAt && i.status === 'resolved')
  const avgResolutionHours = resolved.length > 0
    ? resolved.reduce((sum, i) => {
        const diff = (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / (1000 * 60 * 60)
        return sum + diff
      }, 0) / resolved.length
    : 0

  // Ward density (for heatmap): for each ward, count issues + break down by status
  const wardDensity: Array<{
    ward: string
    total: number
    submitted: number
    underReview: number
    inProgress: number
    resolved: number
    rejected: number
    urgent: number
  }> = []

  // Include all registry wards even if they have 0 issues
  const allWards = new Set<string>([...CITY_WARDS, ...Object.keys(wardCounts)])
  allWards.forEach(ward => {
    const wardIssues = issues.filter(i => i.ward === ward)
    wardDensity.push({
      ward,
      total: wardIssues.length,
      submitted: wardIssues.filter(i => i.status === 'submitted').length,
      underReview: wardIssues.filter(i => i.status === 'under-review').length,
      inProgress: wardIssues.filter(i => i.status === 'in-progress').length,
      resolved: wardIssues.filter(i => i.status === 'resolved').length,
      rejected: wardIssues.filter(i => i.status === 'rejected').length,
      urgent: wardIssues.filter(i => i.priority === 'urgent').length,
    })
  })
  // Sort by total desc
  wardDensity.sort((a, b) => b.total - a.total)

  // Geo clusters: list of issues with lat/lng for heatmap pin rendering
  const geoIssues = issues
    .filter(i => i.lat != null && i.lng != null)
    .map(i => ({
      lat: i.lat!,
      lng: i.lng!,
      ward: i.ward,
      status: i.status,
      priority: i.priority,
      category: i.category,
    }))

  return {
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
    wardCounts,
    wardDensity,
    geoIssues,
    avgResolutionHours: Math.round(avgResolutionHours * 10) / 10,
  }
}

// ===== Ward registry =====
// In production this would come from a Ward table; hardcoded for demo.
export const CITY_WARDS: string[] = [
  'Ward 3 — Andheri East',
  'Ward 4 — Powai',
  'Ward 5 — Juhu',
  'Ward 7 — Bandra West',
  'Ward 9 — Dadar',
  'Ward 12 — Colaba',
]

// City bounding box (Mumbai) for the map view default
export const CITY_BBOX = {
  minLat: 18.89,
  minLng: 72.76,
  maxLat: 19.27,
  maxLng: 72.97,
}

// ===== Geocoding via OpenStreetMap Nominatim =====
// Free public API; rate-limited to 1 req/sec. We call it server-side
// with a proper User-Agent so the request is not blocked.
export async function geocodeLocation(query: string): Promise<{ lat: number; lng: number } | null> {
  if (!query || query.trim().length < 5) return null
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1&countrycodes=in`
  console.log('[geocodeLocation] querying:', url)
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'UrbanVoice-Civic-Portal/1.0 (admin@urbanvoice.city)',
        'Accept-Language': 'en',
      },
      // Next.js fetch wrapper requires `next: { revalidate: 0 }` to bypass
      // the default cache; `cache: 'no-store'` alone may not work.
      next: { revalidate: 0 },
      signal: AbortSignal.timeout(8000),
    })
    console.log('[geocodeLocation] response status:', res.status)
    if (!res.ok) return null
    const data = await res.json()
    if (Array.isArray(data) && data.length > 0 && data[0].lat && data[0].lon) {
      const result = {
        lat: parseFloat(data[0].lat),
        lng: parseFloat(data[0].lon),
      }
      console.log('[geocodeLocation] success:', result)
      return result
    }
    console.log('[geocodeLocation] no results for query:', query)
    return null
  } catch (err) {
    console.error('[geocodeLocation] failed for', query, err)
    return null
  }
}

// ===== Simple admin auth (multi-account, demo) =====
// In production, replace with NextAuth + bcrypt. For demo we ship 3 accounts:
//   - super-admin: full city-wide access
//   - ward-officer-bandra: scoped to Ward 7
//   - ward-officer-andheri: scoped to Ward 3
interface DemoAdminAccount {
  username: string
  password: string
  displayName: string
  role: 'super-admin' | 'ward-officer'
  assignedWard?: string
}

const DEMO_ADMINS: DemoAdminAccount[] = [
  {
    username: 'admin',
    password: 'city2026',
    displayName: 'City Administrator',
    role: 'super-admin',
  },
  {
    username: 'bandra',
    password: 'ward2026',
    displayName: 'Bandra West Officer',
    role: 'ward-officer',
    assignedWard: 'Ward 7 — Bandra West',
  },
  {
    username: 'andheri',
    password: 'ward2026',
    displayName: 'Andheri East Officer',
    role: 'ward-officer',
    assignedWard: 'Ward 3 — Andheri East',
  },
]

export interface AdminSession {
  username: string
  displayName: string
  role: 'super-admin' | 'ward-officer'
  assignedWard?: string
  loginAt: number
}

export function verifyAdmin(username: string, password: string): AdminSession | null {
  const account = DEMO_ADMINS.find(a => a.username === username && a.password === password)
  if (!account) return null
  return {
    username: account.username,
    displayName: account.displayName,
    role: account.role,
    assignedWard: account.assignedWard,
    loginAt: Date.now(),
  }
}

export const DEMO_ADMIN_ACCOUNTS = DEMO_ADMINS.map(a => ({
  username: a.username,
  displayName: a.displayName,
  role: a.role,
  assignedWard: a.assignedWard || null,
}))

// Returns the ward filter a session should see.
// super-admin: null (all wards)
// ward-officer: their assigned ward
export function getWardScope(session: AdminSession | null): string | null {
  if (!session) return null
  if (session.role === 'ward-officer') return session.assignedWard || null
  return null
}

// ===== Haversine distance (km) =====
export function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number
): number {
  const R = 6371 // Earth radius in km
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// ===== Duplicate detection =====
// Find existing issues within `radiusMeters` of the new issue's coordinates
// AND with the same category (or a similar title).
export async function findDuplicateIssues(
  lat: number,
  lng: number,
  category: string,
  radiusMeters = 250
): Promise<Array<{ id: string; ticketId: string; title: string; distance: number; status: string; createdAt: string }>> {
  // Fetch issues with coordinates in the same category (broaden to a few categories)
  // We fetch a coarse bounding box first to limit the DB load, then filter by Haversine.
  const latPad = radiusMeters / 111000 // approx meters per degree
  const lngPad = radiusMeters / (111000 * Math.cos((lat * Math.PI) / 180))

  const candidates = await db.cityIssue.findMany({
    where: {
      category,
      lat: { gte: lat - latPad, lte: lat + latPad },
      lng: { gte: lng - lngPad, lte: lng + lngPad },
    },
    select: { id: true, ticketId: true, title: true, lat: true, lng: true, status: true, createdAt: true },
  })

  const withDistance = candidates.map(c => ({
    id: c.id,
    ticketId: c.ticketId,
    title: c.title,
    distance: haversineKm(lat, lng, c.lat!, c.lng!) * 1000, // to meters
    status: c.status,
    createdAt: c.createdAt.toISOString(),
  }))

  return withDistance
    .filter(d => d.distance <= radiusMeters)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 5)
}

// ===== Notification helpers =====
export async function createNotification(params: {
  type: 'new-issue' | 'status-change' | 'broadcast' | 'duplicate-flag'
  title: string
  message: string
  targetRole?: 'admin' | 'super-admin' | 'ward-officer'
  targetWard?: string | null
  relatedIssueId?: string | null
}): Promise<void> {
  await db.notification.create({
    data: {
      type: params.type,
      title: params.title,
      message: params.message,
      targetRole: params.targetRole || 'admin',
      targetWard: params.targetWard ?? null,
      relatedIssueId: params.relatedIssueId ?? null,
    },
  })
}

// Fetch notifications visible to a given session.
// super-admin sees all; ward-officer sees notifications for their ward + role-targeted ones.
export async function getNotificationsForSession(session: AdminSession, limit = 20): Promise<Array<{
  id: string
  type: string
  title: string
  message: string
  targetRole: string
  targetWard: string | null
  relatedIssueId: string | null
  read: boolean
  createdAt: string
}>> {
  const wardScope = getWardScope(session)
  const where: any = {}
  if (session.role === 'ward-officer' && wardScope) {
    where.OR = [
      { targetWard: null, targetRole: { in: ['admin', 'ward-officer'] } },
      { targetWard: wardScope },
    ]
  }
  // super-admin sees everything
  const items = await db.notification.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return items.map(n => ({
    ...n,
    createdAt: n.createdAt.toISOString(),
  }))
}

export async function getUnreadNotificationCount(session: AdminSession): Promise<number> {
  const wardScope = getWardScope(session)
  const where: any = { read: false }
  if (session.role === 'ward-officer' && wardScope) {
    where.OR = [
      { targetWard: null, targetRole: { in: ['admin', 'ward-officer'] } },
      { targetWard: wardScope },
    ]
  }
  return db.notification.count({ where })
}

// Session expiry: 8 hours
const SESSION_TTL_MS = 8 * 60 * 60 * 1000
const SESSION_KEY = 'uv_admin_session'

export function encodeSession(session: AdminSession): string {
  return Buffer.from(JSON.stringify(session)).toString('base64')
}

export function decodeSession(token: string | null | undefined): AdminSession | null {
  if (!token) return null
  try {
    const json = Buffer.from(token, 'base64').toString('utf-8')
    const session = JSON.parse(json) as AdminSession
    if (Date.now() - session.loginAt > SESSION_TTL_MS) return null
    return session
  } catch {
    return null
  }
}

export const ADMIN_SESSION_COOKIE = SESSION_KEY
