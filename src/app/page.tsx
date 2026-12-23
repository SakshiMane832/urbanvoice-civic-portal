'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Megaphone, AlertTriangle, Wrench, Calendar, Info, ShieldAlert, Siren,
  Inbox, Eye, Loader, CheckCircle, XCircle, CircleDot, Lightbulb, Trash2,
  Waves, Droplets, Construction, TreePine, Volume2, TreeDeciduous, Signpost, Flag,
  MapPin, Clock, ArrowRight, Search, Plus, ThumbsUp, Send, LogOut, LogIn,
  Settings, Bell, Users, Activity, MessageSquare, Pin, Trash, Filter,
  ChevronRight, ChevronLeft, Menu, X, Eye as EyeIcon, Loader2, TrendingUp,
  Ticket, BadgeCheck, UserCog, Volume2 as VolumeIcon, Building2, ListChecks,
  Map as MapIcon, Flame, Navigation, Grid3x3, BellRing, Copy, AlertCircle,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

// ===== Types =====
type IssueStatus = 'submitted' | 'under-review' | 'in-progress' | 'resolved' | 'rejected'
type IssuePriority = 'low' | 'normal' | 'high' | 'urgent'
type IssueCategory =
  | 'pothole' | 'streetlight' | 'garbage' | 'water' | 'sewage'
  | 'road' | 'park' | 'noise' | 'tree' | 'street-sign' | 'other'

interface Announcement {
  id: string
  title: string
  content: string
  category: string
  priority: string
  ward: string | null
  pinned: boolean
  expiresAt: string | null
  authorName: string
  createdAt: string
}

interface IssueListItem {
  id: string
  ticketId: string
  title: string
  description: string
  category: IssueCategory
  ward: string | null
  locationText: string
  lat: number | null
  lng: number | null
  isAnonymous: boolean
  reporterName: string | null
  hasImage: boolean
  imageUrl: string | null
  status: IssueStatus
  priority: IssuePriority
  assignedTo: string | null
  upvotes: number
  createdAt: string
  updatedAt: string
  resolvedAt: string | null
  lastComment: { content: string; authorName: string; createdAt: string } | null
}

interface IssueDetail extends IssueListItem {
  description: string
  timeline: Array<{
    id: string
    authorName: string
    authorRole: string
    content: string
    newStatus: string | null
    createdAt: string
  }>
}

interface StatsResponse {
  scoped?: boolean
  ward?: string
  totals: {
    issues: number
    announcements: number
    activeAnnouncements: number
    pendingReview: number
    inProgress: number
    resolved: number
  }
  statusCounts: Record<string, number>
  categoryCounts: Record<string, number>
  wardCounts: Record<string, number>
  wardDensity?: Array<{
    ward: string
    total: number
    submitted: number
    underReview: number
    inProgress: number
    resolved: number
    rejected: number
    urgent: number
  }>
  geoIssues?: Array<{ lat: number; lng: number; ward: string | null; status: string; priority: string; category: string }>
  avgResolutionHours: number
}

interface AdminSession {
  username: string
  displayName: string
  role: 'super-admin' | 'ward-officer'
  assignedWard?: string
  loginAt: number
}

interface NotificationItem {
  id: string
  type: 'new-issue' | 'status-change' | 'broadcast' | 'duplicate-flag' | string
  title: string
  message: string
  targetRole: string
  targetWard: string | null
  relatedIssueId: string | null
  read: boolean
  createdAt: string
}

// ===== Helpers =====
const STATUS_META: Record<IssueStatus, { label: string; color: string; bg: string; border: string }> = {
  'submitted':     { label: 'Submitted',     color: 'text-slate-700',   bg: 'bg-slate-100',   border: 'border-slate-300' },
  'under-review':  { label: 'Under Review',  color: 'text-amber-700',   bg: 'bg-amber-100',   border: 'border-amber-300' },
  'in-progress':   { label: 'In Progress',   color: 'text-blue-700',    bg: 'bg-blue-100',    border: 'border-blue-300' },
  'resolved':      { label: 'Resolved',      color: 'text-emerald-700', bg: 'bg-emerald-100', border: 'border-emerald-300' },
  'rejected':      { label: 'Rejected',      color: 'text-red-700',     bg: 'bg-red-100',     border: 'border-red-300' },
}

const PRIORITY_META: Record<IssuePriority, { label: string; color: string; bg: string }> = {
  'low':    { label: 'Low',    color: 'text-slate-600',   bg: 'bg-slate-100' },
  'normal': { label: 'Normal', color: 'text-emerald-700', bg: 'bg-emerald-100' },
  'high':   { label: 'High',   color: 'text-orange-700',  bg: 'bg-orange-100' },
  'urgent': { label: 'Urgent', color: 'text-red-700',     bg: 'bg-red-100' },
}

const CATEGORY_META: Record<IssueCategory, { label: string; icon: string }> = {
  'pothole':      { label: 'Pothole',            icon: 'CircleDot' },
  'streetlight':  { label: 'Street Light',       icon: 'Lightbulb' },
  'garbage':      { label: 'Garbage',            icon: 'Trash2' },
  'water':        { label: 'Water Supply',       icon: 'Droplets' },
  'sewage':       { label: 'Sewage',             icon: 'Waves' },
  'road':         { label: 'Road / Footpath',    icon: 'Construction' },
  'park':         { label: 'Park',               icon: 'TreePine' },
  'noise':        { label: 'Noise',              icon: 'Volume2' },
  'tree':         { label: 'Tree',               icon: 'TreeDeciduous' },
  'street-sign':  { label: 'Street Sign',        icon: 'Signpost' },
  'other':        { label: 'Other',              icon: 'Flag' },
}

const ANNOUNCEMENT_META: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  'event':       { label: 'Event',        color: 'text-purple-700', bg: 'bg-purple-100', icon: 'Calendar' },
  'alert':       { label: 'Alert',        color: 'text-red-700',    bg: 'bg-red-100',    icon: 'Siren' },
  'maintenance': { label: 'Maintenance',  color: 'text-blue-700',   bg: 'bg-blue-100',   icon: 'Wrench' },
  'safety':      { label: 'Safety',       color: 'text-orange-700', bg: 'bg-orange-100', icon: 'ShieldAlert' },
  'general':     { label: 'General',      color: 'text-slate-700',  bg: 'bg-slate-100',  icon: 'Info' },
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 }

// Map string icon name to actual component
const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  CircleDot, Lightbulb, Trash2, Droplets, Waves, Construction, TreePine, Volume2,
  TreeDeciduous, Signpost, Flag, Calendar, Siren, Wrench, ShieldAlert, Info,
  Inbox, Eye, Loader, CheckCircle, XCircle,
}

// Stable wrapper component that renders an icon by name.
// Declared at module scope so React treats it as a static component.
function IconByName({ name, className }: { name: string; className?: string }) {
  const Cmp = ICONS[name] || Info
  return <Cmp className={className} />
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const day = Math.floor(hr / 24)
  if (day < 7) return `${day}d ago`
  const wk = Math.floor(day / 7)
  if (wk < 4) return `${wk}w ago`
  return new Date(iso).toLocaleDateString()
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

// ===== Main Page =====
export default function UrbanVoiceHome() {
  const [portal, setPortal] = useState<'citizen' | 'admin'>('citizen')
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [stats, setStats] = useState<StatsResponse | null>(null)
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [issues, setIssues] = useState<IssueListItem[]>([])
  const [trendingIssues, setTrendingIssues] = useState<IssueListItem[]>([])
  const [wards, setWards] = useState<Array<{ name: string; count: number }>>([])
  const [selectedWard, setSelectedWard] = useState<string>('all')
  const [citizenView, setCitizenView] = useState<'feed' | 'trending' | 'map' | 'heatmap'>('feed')
  const [loadingInitial, setLoadingInitial] = useState(true)
  const [showReport, setShowReport] = useState(false)
  const [showTrack, setShowTrack] = useState(false)
  const [showBroadcast, setShowBroadcast] = useState(false)
  const { toast } = useToast()

  // Initial data load + session check
  useEffect(() => {
    const init = async () => {
      try {
        const [statsRes, annRes, issRes, trendingRes, wardsRes] = await Promise.all([
          fetch('/api/uv/stats'),
          fetch('/api/uv/announcements'),
          fetch('/api/uv/issues?limit=8'),
          fetch('/api/uv/issues?sort=trending&limit=5'),
          fetch('/api/uv/wards'),
        ])
        const [statsData, annData, issData, trendingData, wardsData] = await Promise.all([
          statsRes.json(), annRes.json(), issRes.json(), trendingRes.json(), wardsRes.json(),
        ])
        if (statsData) setStats(statsData)
        if (annData.announcements) setAnnouncements(annData.announcements)
        if (issData.issues) setIssues(issData.issues)
        if (trendingData.issues) setTrendingIssues(trendingData.issues)
        if (wardsData.wards) setWards(wardsData.wards)
      } catch (e) {
        console.error('Initial load failed', e)
      } finally {
        setLoadingInitial(false)
      }
    }
    init()
  }, [])

  // Check admin session
  useEffect(() => {
    const check = async () => {
      try {
        const res = await fetch('/api/uv/announcements')
        // Use a separate health check by attempting an admin-only op
        const loginRes = await fetch('/api/uv/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ check: true }) })
        if (loginRes.status === 401) {
          setAdminSession(null)
        }
      } catch {
        // ignore
      } finally {
        setCheckingSession(false)
      }
    }
    check()
  }, [])

  const refresh = useCallback(async () => {
    try {
      const wardParam = selectedWard !== 'all' ? `&ward=${encodeURIComponent(selectedWard)}` : ''
      const annWardParam = selectedWard !== 'all' ? `?ward=${encodeURIComponent(selectedWard)}` : ''
      const annIncExpired = adminSession ? (selectedWard !== 'all' ? '&' : '?') + 'includeExpired=1' : ''
      const [statsRes, annRes, issRes, trendingRes, wardsRes] = await Promise.all([
        fetch('/api/uv/stats'),
        fetch(`/api/uv/announcements${annWardParam}${annIncExpired}`),
        fetch(`/api/uv/issues?limit=8${wardParam}`),
        fetch(`/api/uv/issues?sort=trending&limit=5${wardParam}`),
        fetch('/api/uv/wards'),
      ])
      const [statsData, annData, issData, trendingData, wardsData] = await Promise.all([
        statsRes.json(), annRes.json(), issRes.json(), trendingRes.json(), wardsRes.json(),
      ])
      setStats(statsData)
      setAnnouncements(annData.announcements || [])
      setIssues(issData.issues || [])
      setTrendingIssues(trendingData.issues || [])
      setWards(wardsData.wards || [])
    } catch (e) {
      console.error(e)
    }
  }, [adminSession, selectedWard])

  // Re-fetch when selectedWard changes
  useEffect(() => {
    if (loadingInitial) return
    refresh()
  }, [selectedWard, refresh, loadingInitial])

  const handleAdminLogin = (session: AdminSession) => {
    setAdminSession(session)
    setPortal('admin')
    toast({
      title: 'Admin logged in',
      description: `Welcome, ${session.displayName}`,
    })
    refresh()
  }

  const handleAdminLogout = async () => {
    try {
      await fetch('/api/uv/admin/login', { method: 'DELETE' })
    } catch {}
    setAdminSession(null)
    setPortal('citizen')
    toast({ title: 'Logged out', description: 'Admin session ended' })
    refresh()
  }

  const handleReportSubmitted = async () => {
    setShowReport(false)
    await refresh()
  }

  const handleBroadcastCreated = async () => {
    setShowBroadcast(false)
    await refresh()
  }

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-orange-50/40 via-white to-blue-50/30">
      <Header
        portal={portal}
        setPortal={setPortal}
        adminSession={adminSession}
        onLogout={handleAdminLogout}
        onReportClick={() => setShowReport(true)}
        onBroadcastClick={() => setShowBroadcast(true)}
        stats={stats}
        wards={wards}
        selectedWard={selectedWard}
        setSelectedWard={setSelectedWard}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <AnimatePresence mode="wait">
          {portal === 'citizen' && (
            <motion.div
              key="citizen"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <CitizenPortal
                stats={stats}
                announcements={announcements}
                issues={issues}
                trendingIssues={trendingIssues}
                loading={loadingInitial}
                citizenView={citizenView}
                setCitizenView={setCitizenView}
                selectedWard={selectedWard}
                wards={wards}
                onReportClick={() => setShowReport(true)}
                onTrackClick={() => setShowTrack(true)}
                onUpvote={async (issueId) => {
                  try {
                    await fetch('/api/uv/issues', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ issueId, action: 'upvote' }),
                    })
                    refresh()
                  } catch {}
                }}
              />
            </motion.div>
          )}
          {portal === 'admin' && (
            <motion.div
              key="admin"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {checkingSession ? (
                <div className="py-20 text-center">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-orange-600" />
                </div>
              ) : !adminSession ? (
                <AdminLogin onLogin={handleAdminLogin} />
              ) : (
                <AdminPortal
                  session={adminSession}
                  stats={stats}
                  announcements={announcements}
                  onBroadcastClick={() => setShowBroadcast(true)}
                  onRefresh={refresh}
                  onLogout={handleAdminLogout}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer />

      {/* Dialogs */}
      <ReportIssueDialog open={showReport} onOpenChange={setShowReport} onSubmitted={handleReportSubmitted} />
      <TrackIssueDialog open={showTrack} onOpenChange={setShowTrack} />
      <BroadcastDialog open={showBroadcast} onOpenChange={setShowBroadcast} onCreated={handleBroadcastCreated} adminName={adminSession?.displayName} />
    </div>
  )
}

// ===== Header =====
function Header({
  portal, setPortal, adminSession, onLogout, onReportClick, onBroadcastClick, stats,
  wards, selectedWard, setSelectedWard,
}: {
  portal: 'citizen' | 'admin'
  setPortal: (p: 'citizen' | 'admin') => void
  adminSession: AdminSession | null
  onLogout: () => void
  onReportClick: () => void
  onBroadcastClick: () => void
  stats: StatsResponse | null
  wards: Array<{ name: string; count: number }>
  selectedWard: string
  setSelectedWard: (w: string) => void
}) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-orange-200/60 bg-white/85 backdrop-blur-md shadow-sm">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-3 shrink-0">
            <div className="relative h-10 w-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-md">
              <Megaphone className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-orange-900">UrbanVoice</h1>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground -mt-0.5">Speak Up &amp; Stay Informed</p>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-orange-50/80 border border-orange-200 shrink-0">
            <button
              onClick={() => setPortal('citizen')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                portal === 'citizen' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
              )}
            >
              <Users className="h-4 w-4" />
              Citizen Portal
            </button>
            <button
              onClick={() => setPortal('admin')}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                portal === 'admin' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
              )}
            >
              <UserCog className="h-4 w-4" />
              Admin Portal
              {adminSession && (
                <span className="ml-1 inline-flex items-center justify-center h-1.5 w-1.5 rounded-full bg-emerald-500" />
              )}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            {/* Ward selector — only on citizen portal */}
            {portal === 'citizen' && (
              <Select value={selectedWard} onValueChange={setSelectedWard}>
                <SelectTrigger className="w-[180px] h-9 bg-orange-50/30 border-orange-200 text-sm hidden sm:flex">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-orange-600" />
                    <SelectValue />
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Wards (City-wide)</SelectItem>
                  {wards.map(w => (
                    <SelectItem key={w.name} value={w.name}>
                      {w.name} ({w.count})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {portal === 'citizen' ? (
              <Button onClick={onReportClick} size="sm" className="bg-orange-600 hover:bg-orange-700 shadow-sm shrink-0">
                <Plus className="h-4 w-4 mr-1.5" />
                <span className="hidden sm:inline">Report Issue</span>
                <span className="sm:hidden">Report</span>
              </Button>
            ) : adminSession ? (
              <>
                <Button onClick={onBroadcastClick} size="sm" variant="outline" className="border-orange-300 text-orange-700 shrink-0">
                  <Megaphone className="h-4 w-4 mr-1.5" />
                  <span className="hidden sm:inline">Broadcast</span>
                </Button>
                <Button onClick={onLogout} size="sm" variant="ghost" className="text-muted-foreground hover:text-red-600 shrink-0">
                  <LogOut className="h-4 w-4 mr-1.5" />
                  <span className="hidden sm:inline">Logout</span>
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  return (
    <footer className="mt-auto border-t border-orange-200/60 bg-white/85 backdrop-blur-md">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5 text-orange-600" />
            <span>UrbanVoice — Citizen Civic Portal</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Bell className="h-3 w-3" /> Real-time updates
            </span>
            <span className="flex items-center gap-1">
              <Ticket className="h-3 w-3" /> Ticket-based tracking
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}

// ===== Citizen Portal =====
function CitizenPortal({
  stats, announcements, issues, trendingIssues, loading, citizenView, setCitizenView,
  selectedWard, wards, onReportClick, onTrackClick, onUpvote,
}: {
  stats: StatsResponse | null
  announcements: Announcement[]
  issues: IssueListItem[]
  trendingIssues: IssueListItem[]
  loading: boolean
  citizenView: 'feed' | 'trending' | 'map' | 'heatmap'
  setCitizenView: (v: 'feed' | 'trending' | 'map' | 'heatmap') => void
  selectedWard: string
  wards: Array<{ name: string; count: number }>
  onReportClick: () => void
  onTrackClick: () => void
  onUpvote: (id: string) => void
}) {
  const pinned = announcements.filter(a => a.pinned)
  const regular = announcements.filter(a => !a.pinned)

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-orange-200/70 bg-gradient-to-br from-orange-600 via-orange-700 to-amber-800 px-6 py-8 sm:px-10 sm:py-10 shadow-md">
        <div className="absolute inset-0 opacity-10" style={{
          backgroundImage: 'radial-gradient(circle at 20% 20%, white 1px, transparent 1px), radial-gradient(circle at 80% 60%, white 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }} />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <Badge className="bg-amber-400/90 text-amber-900 hover:bg-amber-400 border-0">
              <Sparkles /> Citizen-powered
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-tight">
              Report issues. Track resolutions.<br className="hidden sm:block" /> Stay informed.
            </h2>
            <p className="text-orange-100 text-sm sm:text-base">
              View city-wide announcements, report civic issues (potholes, street lights, garbage, water, more),
              and track real-time resolution status with a unique ticket ID.
            </p>
            {selectedWard !== 'all' && (
              <div className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-full bg-white/15 border border-white/30 text-xs text-white">
                <MapPin className="h-3 w-3" /> Showing: {selectedWard}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 md:items-end">
            <Button onClick={onReportClick} className="bg-white text-orange-800 hover:bg-orange-50 shadow-md" size="lg">
              <Plus className="h-4 w-4 mr-2" /> Report an Issue
            </Button>
            <Button onClick={onTrackClick} variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20" size="lg">
              <Ticket className="h-4 w-4 mr-2" /> Track a Ticket
            </Button>
          </div>
        </div>
      </section>

      {/* Quick stats */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <CitizenStatTile icon={<Megaphone />} label="Active Announcements" value={stats?.totals.activeAnnouncements ?? 0} sub={selectedWard !== 'all' ? `in ${selectedWard.split('—')[1]?.trim() || selectedWard}` : 'city-wide'} />
        <CitizenStatTile icon={<Inbox />} label="Issues Reported" value={stats?.totals.issues ?? 0} sub={`${stats?.totals.pendingReview ?? 0} pending review`} />
        <CitizenStatTile icon={<Loader />} label="In Progress" value={stats?.totals.inProgress ?? 0} sub="being resolved" />
        <CitizenStatTile icon={<CheckCircle />} label="Resolved" value={stats?.totals.resolved ?? 0} sub={`avg ${stats?.avgResolutionHours ?? 0}h resolution`} />
      </section>

      {/* View toggle: Feed / Trending / Map / Heatmap */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-orange-50/80 border border-orange-200 w-fit overflow-x-auto">
        <button
          onClick={() => setCitizenView('feed')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
            citizenView === 'feed' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <Bell className="h-4 w-4" /> Feed
        </button>
        <button
          onClick={() => setCitizenView('trending')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
            citizenView === 'trending' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <Flame className="h-4 w-4" /> Trending
        </button>
        <button
          onClick={() => setCitizenView('map')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
            citizenView === 'map' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <MapIcon className="h-4 w-4" /> Map View
        </button>
        <button
          onClick={() => setCitizenView('heatmap')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap',
            citizenView === 'heatmap' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <Grid3x3 className="h-4 w-4" /> Heatmap
        </button>
      </div>

      {citizenView === 'feed' && (
        <>
          {/* Announcements feed */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-orange-900 flex items-center gap-2">
                  <Bell className="h-5 w-5 text-orange-600" />
                  City Announcements
                </h3>
                <p className="text-sm text-muted-foreground">Latest news, alerts, and events from municipal departments</p>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <Card key={i} className="border-orange-200/40">
                    <CardContent className="p-5 space-y-3">
                      <div className="h-5 w-2/3 bg-orange-100 rounded animate-pulse" />
                      <div className="h-4 w-full bg-muted rounded animate-pulse" />
                      <div className="h-4 w-3/4 bg-muted rounded animate-pulse" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : announcements.length === 0 ? (
              <Card className="border-dashed border-2 border-orange-200">
                <CardContent className="py-10 text-center">
                  <Megaphone className="h-10 w-10 mx-auto text-orange-300 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {selectedWard !== 'all'
                      ? `No announcements for ${selectedWard}. Try switching to "All Wards".`
                      : 'No announcements available right now.'}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <>
                {pinned.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs uppercase tracking-wider font-medium text-orange-700 flex items-center gap-1.5">
                      <Pin className="h-3 w-3" /> Pinned
                    </p>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {pinned.map(a => <AnnouncementCard key={a.id} ann={a} />)}
                    </div>
                  </div>
                )}
                {regular.length > 0 && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {regular.map(a => <AnnouncementCard key={a.id} ann={a} />)}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Recent community issues */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-bold text-orange-900 flex items-center gap-2">
                  <ListChecks className="h-5 w-5 text-orange-600" />
                  Recent Community Issues
                </h3>
                <p className="text-sm text-muted-foreground">Latest issues reported by citizens{selectedWard !== 'all' ? ` in ${selectedWard}` : ''}</p>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map(i => (
                  <Card key={i} className="border-orange-200/40">
                    <CardContent className="p-5 space-y-3">
                      <div className="h-5 w-1/3 bg-orange-100 rounded animate-pulse" />
                      <div className="h-4 w-full bg-muted rounded animate-pulse" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : issues.length === 0 ? (
              <Card className="border-dashed border-2 border-orange-200">
                <CardContent className="py-10 text-center">
                  <Inbox className="h-10 w-10 mx-auto text-orange-300 mb-2" />
                  <p className="text-sm text-muted-foreground">
                    {selectedWard !== 'all'
                      ? `No issues reported in ${selectedWard} yet. Switch to "All Wards" or be the first to report!`
                      : 'No issues reported yet. Be the first!'}
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {issues.map(issue => (
                  <CitizenIssueCard key={issue.id} issue={issue} onUpvote={onUpvote} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {citizenView === 'trending' && (
        <TrendingView issues={trendingIssues} loading={loading} onUpvote={onUpvote} selectedWard={selectedWard} />
      )}

      {citizenView === 'map' && (
        <MapView issues={issues} loading={loading} selectedWard={selectedWard} onUpvote={onUpvote} />
      )}

      {citizenView === 'heatmap' && (
        <HeatmapView stats={stats} selectedWard={selectedWard} />
      )}
    </div>
  )
}

function Sparkles() {
  return <span className="inline-block mr-1">✦</span>
}

// ===== Trending View =====
function TrendingView({
  issues, loading, onUpvote, selectedWard,
}: {
  issues: IssueListItem[]
  loading: boolean
  onUpvote: (id: string) => void
  selectedWard: string
}) {
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-bold text-orange-900 flex items-center gap-2">
          <Flame className="h-5 w-5 text-orange-600" />
          Trending Issues
        </h3>
        <p className="text-sm text-muted-foreground">
          Most upvoted community issues{selectedWard !== 'all' ? ` in ${selectedWard}` : ' across the city'} — help prioritize by upvoting what matters to you.
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => (
            <Card key={i} className="border-orange-200/40">
              <CardContent className="p-4"><div className="h-12 bg-orange-100/60 rounded animate-pulse" /></CardContent>
            </Card>
          ))}
        </div>
      ) : issues.length === 0 ? (
        <Card className="border-dashed border-2 border-orange-200">
          <CardContent className="py-12 text-center">
            <Flame className="h-10 w-10 mx-auto text-orange-300 mb-2" />
            <p className="text-sm text-muted-foreground">
              {selectedWard !== 'all'
                ? `No issues to trend in ${selectedWard}. Switch to "All Wards".`
                : 'No trending issues yet. Upvote issues to help them trend.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {issues.map((issue, idx) => (
            <TrendingIssueRow key={issue.id} issue={issue} rank={idx + 1} onUpvote={onUpvote} />
          ))}
        </div>
      )}
    </section>
  )
}

function TrendingIssueRow({
  issue, rank, onUpvote,
}: {
  issue: IssueListItem
  rank: number
  onUpvote: (id: string) => void
}) {
  const catMeta = CATEGORY_META[issue.category] || CATEGORY_META.other
  const status = STATUS_META[issue.status]
  const medalColor =
    rank === 1 ? 'bg-amber-100 text-amber-700 border-amber-300'
    : rank === 2 ? 'bg-slate-100 text-slate-700 border-slate-300'
    : rank === 3 ? 'bg-orange-100 text-orange-700 border-orange-300'
    : 'bg-muted text-muted-foreground border-border'

  return (
    <Card className="border-orange-200/60 shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className={cn('h-10 w-10 rounded-lg flex items-center justify-center font-bold shrink-0 border', medalColor)}>
            #{rank}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="outline" className={cn('text-[10px] border-0', status.bg, status.color)}>{status.label}</Badge>
              <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                <Ticket className="h-2.5 w-2.5 mr-1" /> {issue.ticketId}
              </Badge>
              <Badge variant="outline" className="text-[10px] bg-orange-50 text-orange-700 border-orange-200">{catMeta.label}</Badge>
              {issue.ward && (
                <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200">
                  <MapPin className="h-2.5 w-2.5 mr-1" /> {issue.ward.split('—')[1]?.trim() || issue.ward}
                </Badge>
              )}
            </div>
            <h4 className="font-semibold text-orange-900 text-sm line-clamp-1">{issue.title}</h4>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{issue.description}</p>
            <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {issue.locationText}</span>
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {timeAgo(issue.createdAt)}</span>
            </div>
          </div>
          <button
            onClick={() => onUpvote(issue.id)}
            className="flex flex-col items-center gap-0.5 px-3 py-2 rounded-md bg-orange-50 hover:bg-orange-100 border border-orange-200 transition-colors shrink-0"
            aria-label="Upvote"
          >
            <ThumbsUp className="h-4 w-4 text-orange-700" />
            <span className="text-sm font-bold text-orange-900">{issue.upvotes}</span>
          </button>
        </div>
      </CardContent>
    </Card>
  )
}

// ===== Map View =====
function MapView({
  issues, loading, selectedWard, onUpvote,
}: {
  issues: IssueListItem[]
  loading: boolean
  selectedWard: string
  onUpvote: (id: string) => void
}) {
  const geoIssues = issues.filter(i => i.lat != null && i.lng != null)
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)

  // Build OSM embed URL
  // If there are geo issues, compute bounding box around them; else use city default
  const bbox = useMemo(() => {
    if (geoIssues.length === 0) {
      return { minLat: 18.89, minLng: 72.76, maxLat: 19.27, maxLng: 72.97 }
    }
    const lats = geoIssues.map(i => i.lat!)
    const lngs = geoIssues.map(i => i.lng!)
    const pad = 0.01
    return {
      minLat: Math.min(...lats) - pad,
      minLng: Math.min(...lngs) - pad,
      maxLat: Math.max(...lats) + pad,
      maxLng: Math.max(...lngs) + pad,
    }
  }, [geoIssues])

  // Selected marker is shown via the OSM embed's `marker` param (single marker).
  // For all issues we show as a clickable list below the iframe.
  const selectedIssue = selectedIssueId ? issues.find(i => i.id === selectedIssueId) : null
  const osmEmbedUrl = selectedIssue && selectedIssue.lat && selectedIssue.lng
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}&layer=mapnik&marker=${selectedIssue.lat},${selectedIssue.lng}`
    : `https://www.openstreetmap.org/export/embed.html?bbox=${bbox.minLng},${bbox.minLat},${bbox.maxLng},${bbox.maxLat}&layer=mapnik`

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="text-xl font-bold text-orange-900 flex items-center gap-2">
            <MapIcon className="h-5 w-5 text-orange-600" />
            Issue Map
          </h3>
          <p className="text-sm text-muted-foreground">
            {geoIssues.length} of {issues.length} issues are geo-located.
            {selectedWard !== 'all' ? ` Filtered to ${selectedWard}.` : ''}
            Click a pin below to focus the map.
          </p>
        </div>
        {selectedIssue && (
          <Button variant="outline" size="sm" onClick={() => setSelectedIssueId(null)} className="border-orange-300 text-orange-700">
            <X className="h-3.5 w-3.5 mr-1" /> Clear selection
          </Button>
        )}
      </div>

      {loading ? (
        <div className="h-[500px] bg-orange-100/40 rounded-xl animate-pulse" />
      ) : geoIssues.length === 0 ? (
        <Card className="border-dashed border-2 border-orange-200">
          <CardContent className="py-12 text-center">
            <MapIcon className="h-10 w-10 mx-auto text-orange-300 mb-2" />
            <p className="text-sm text-muted-foreground">
              {selectedWard !== 'all'
                ? `No geo-located issues in ${selectedWard}. Try "All Wards".`
                : 'No geo-located issues yet. New reports are auto-geocoded from the location you enter.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Map iframe */}
          <Card className="lg:col-span-8 border-orange-200 shadow-sm overflow-hidden">
            <CardContent className="p-0">
              <iframe
                key={osmEmbedUrl}
                src={osmEmbedUrl}
                className="w-full h-[400px] sm:h-[500px] border-0"
                title="OpenStreetMap view of civic issues"
                loading="lazy"
              />
              <div className="px-3 py-2 bg-orange-50 border-t border-orange-200 text-xs text-muted-foreground flex items-center justify-between">
                <span className="flex items-center gap-1">
                  <MapIcon className="h-3 w-3" /> Powered by OpenStreetMap
                </span>
                {selectedIssue && (
                  <span className="text-orange-800 font-medium truncate ml-2">
                    Focused on: {selectedIssue.title}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Issue pin list */}
          <div className="lg:col-span-4 space-y-2 max-h-[500px] overflow-y-auto pr-1">
            {geoIssues.map(issue => {
              const catMeta = CATEGORY_META[issue.category] || CATEGORY_META.other
              const status = STATUS_META[issue.status]
              return (
                <Card
                  key={issue.id}
                  className={cn(
                    'border shadow-sm cursor-pointer transition-all',
                    selectedIssueId === issue.id
                      ? 'border-orange-500 border-2 bg-orange-50'
                      : 'border-orange-200/60 hover:border-orange-400'
                  )}
                  onClick={() => setSelectedIssueId(issue.id)}
                >
                  <CardContent className="p-3">
                    <div className="flex items-start gap-2">
                      <div className={cn('h-7 w-7 rounded shrink-0 flex items-center justify-center', status.bg, status.color)}>
                        <Navigation className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1 flex-wrap mb-0.5">
                          <Badge variant="outline" className={cn('text-[9px] border-0', status.bg, status.color)}>{status.label}</Badge>
                          <Badge variant="outline" className="text-[9px] bg-orange-50 text-orange-700 border-orange-200">{catMeta.label}</Badge>
                        </div>
                        <p className="text-xs font-semibold text-orange-900 line-clamp-1">{issue.title}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5 flex items-center gap-1">
                          <MapPin className="h-2.5 w-2.5" /> {issue.locationText}
                        </p>
                        <div className="flex items-center justify-between mt-1.5 text-[10px]">
                          <span className="text-muted-foreground">{issue.ticketId}</span>
                          <span className="flex items-center gap-0.5 text-orange-700">
                            <ThumbsUp className="h-2.5 w-2.5" /> {issue.upvotes}
                          </span>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* Selected issue details */}
      {selectedIssue && (
        <Card className="border-orange-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-orange-900">{selectedIssue.title}</CardTitle>
            <CardDescription className="text-xs">
              {selectedIssue.ticketId} • {selectedIssue.locationText} • {selectedIssue.lat?.toFixed(4)}, {selectedIssue.lng?.toFixed(4)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">{selectedIssue.description}</p>
            <div className="flex items-center gap-2 mt-3">
              <a
                href={`https://www.openstreetmap.org/?mlat=${selectedIssue.lat}&mlon=${selectedIssue.lng}#map=18/${selectedIssue.lat}/${selectedIssue.lng}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="outline" size="sm" className="border-orange-300 text-orange-700">
                  <MapIcon className="h-3.5 w-3.5 mr-1.5" /> Open in OpenStreetMap
                </Button>
              </a>
              <Button variant="outline" size="sm" onClick={() => onUpvote(selectedIssue.id)} className="border-orange-300 text-orange-700">
                <ThumbsUp className="h-3.5 w-3.5 mr-1.5" /> Upvote ({selectedIssue.upvotes})
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  )
}

// ===== Heatmap View =====
function HeatmapView({ stats, selectedWard }: { stats: StatsResponse | null; selectedWard: string }) {
  const density = stats?.wardDensity || []
  const maxTotal = Math.max(1, ...density.map(d => d.total))

  // Density color: green (low) → amber (medium) → orange (high) → red (very high)
  function densityColor(total: number): string {
    const ratio = total / maxTotal
    if (ratio === 0) return 'bg-slate-100 text-slate-500 border-slate-200'
    if (ratio < 0.25) return 'bg-emerald-100 text-emerald-800 border-emerald-300'
    if (ratio < 0.5) return 'bg-amber-100 text-amber-800 border-amber-300'
    if (ratio < 0.75) return 'bg-orange-100 text-orange-800 border-orange-300'
    return 'bg-red-100 text-red-800 border-red-300'
  }

  function densityIntensity(total: number): number {
    if (total === 0) return 0
    const ratio = total / maxTotal
    return Math.round(ratio * 100)
  }

  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-bold text-orange-900 flex items-center gap-2">
          <Grid3x3 className="h-5 w-5 text-orange-600" />
          Issue Density Heatmap
        </h3>
        <p className="text-sm text-muted-foreground">
          Civic issue density by ward. Darker colors indicate more reported issues. Click a ward card to focus the citizen feed on that ward.
        </p>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-3 text-xs flex-wrap">
        <span className="text-muted-foreground">Density:</span>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-slate-100 border border-slate-200" /> None
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" /> Low
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-amber-100 border border-amber-300" /> Medium
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-orange-100 border border-orange-300" /> High
        </div>
        <div className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-red-100 border border-red-300" /> Very High
        </div>
      </div>

      {/* Ward grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {density.map(d => {
          const wardKey = d.ward
          const isSelected = selectedWard === wardKey
          const colorClass = densityColor(d.total)
          const intensity = densityIntensity(d.total)
          return (
            <Card
              key={d.ward}
              className={cn(
                'border-2 shadow-sm transition-all cursor-pointer overflow-hidden',
                isSelected ? 'border-orange-500 ring-2 ring-orange-200' : colorClass.split(' ').filter(c => c.startsWith('border')).join(' ')
              )}
            >
              <CardContent className="p-4">
                {/* Heatmap intensity bar at top */}
                <div className="h-1.5 rounded-full bg-slate-200 mb-3 overflow-hidden">
                  <div
                    className={cn(
                      'h-full transition-all',
                      d.total === 0 ? 'bg-slate-300'
                      : intensity < 25 ? 'bg-emerald-500'
                      : intensity < 50 ? 'bg-amber-500'
                      : intensity < 75 ? 'bg-orange-500'
                      : 'bg-red-500'
                    )}
                    style={{ width: `${Math.max(8, intensity)}%` }}
                  />
                </div>

                <div className="flex items-start justify-between gap-2 mb-2">
                  <h4 className="font-semibold text-orange-900 text-sm leading-tight">{d.ward}</h4>
                  <Badge variant="outline" className={cn('text-[10px] border-0', colorClass)}>
                    {d.total} {d.total === 1 ? 'issue' : 'issues'}
                  </Badge>
                </div>

                {d.total > 0 ? (
                  <div className="grid grid-cols-5 gap-1 text-center mt-3">
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Sub</p>
                      <p className="text-sm font-semibold text-slate-700">{d.submitted}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Rev</p>
                      <p className="text-sm font-semibold text-amber-700">{d.underReview}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Prog</p>
                      <p className="text-sm font-semibold text-blue-700">{d.inProgress}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Res</p>
                      <p className="text-sm font-semibold text-emerald-700">{d.resolved}</p>
                    </div>
                    <div>
                      <p className="text-[9px] uppercase text-muted-foreground">Urg</p>
                      <p className="text-sm font-semibold text-red-700">{d.urgent}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground italic mt-2">No issues reported in this ward</p>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Category breakdown */}
      {stats && Object.keys(stats.categoryCounts).length > 0 && (
        <Card className="border-orange-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-orange-600" /> Issues by Category {selectedWard !== 'all' ? `(in ${selectedWard})` : '(city-wide)'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(stats.categoryCounts)
              .sort(([, a], [, b]) => b - a)
              .map(([cat, count]) => {
                const meta = CATEGORY_META[cat as IssueCategory] || CATEGORY_META.other
                const maxCat = Math.max(...Object.values(stats.categoryCounts))
                const pct = Math.round((count / maxCat) * 100)
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-orange-900">{meta.label}</span>
                      <span className="text-muted-foreground">{count} {count === 1 ? 'issue' : 'issues'}</span>
                    </div>
                    <div className="relative h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-orange-400 to-red-500 rounded-full transition-all" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                  </div>
                )
              })}
          </CardContent>
        </Card>
      )}
    </section>
  )
}

function CitizenStatTile({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number | string; sub: string }) {
  return (
    <Card className="border-orange-200/60 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">{label}</p>
            <p className="text-xl sm:text-2xl font-bold text-orange-900">{value}</p>
            <p className="text-xs text-muted-foreground">{sub}</p>
          </div>
          <div className="rounded-lg p-2 bg-orange-100 text-orange-700 [&>svg]:h-5 [&>svg]:w-5">{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}

function AnnouncementCard({ ann }: { ann: Announcement }) {
  const meta = ANNOUNCEMENT_META[ann.category] || ANNOUNCEMENT_META.general
  const priorityBorder =
    ann.priority === 'urgent' ? 'border-l-red-500'
    : ann.priority === 'high' ? 'border-l-orange-500'
    : 'border-l-blue-500'

  return (
    <Card className={cn('border-l-4 border-orange-200 shadow-sm hover:shadow-md transition-shadow', priorityBorder)}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start gap-3 mb-2">
          <div className={cn('rounded-lg p-2 shrink-0', meta.bg, meta.color)}>
            <IconByName name={meta.icon} className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="outline" className={cn('text-[10px]', meta.bg, meta.color, 'border-0')}>
                {meta.label}
              </Badge>
              {ann.priority === 'urgent' && (
                <Badge className="bg-red-100 text-red-700 border-red-300 text-[10px]">
                  <AlertTriangle className="h-2.5 w-2.5 mr-1" /> Urgent
                </Badge>
              )}
              {ann.priority === 'high' && (
                <Badge className="bg-orange-100 text-orange-700 border-orange-300 text-[10px]">High Priority</Badge>
              )}
              {ann.pinned && (
                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-300">
                  <Pin className="h-2.5 w-2.5 mr-1" /> Pinned
                </Badge>
              )}
            </div>
            <h4 className="font-semibold text-orange-900 text-sm sm:text-base">{ann.title}</h4>
          </div>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">{ann.content}</p>
        <div className="mt-3 pt-3 border-t border-orange-100 flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <MapPin className="h-3 w-3" /> {ann.ward || 'City-wide'}
          </span>
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" /> {timeAgo(ann.createdAt)} · {ann.authorName}
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function CitizenIssueCard({ issue, onUpvote }: { issue: IssueListItem; onUpvote: (id: string) => void }) {
  const catMeta = CATEGORY_META[issue.category] || CATEGORY_META.other
  const status = STATUS_META[issue.status]

  return (
    <Card className="border-orange-200/60 shadow-sm hover:shadow-md transition-shadow">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start gap-3 mb-3">
          <div className="rounded-lg p-2 bg-orange-100 text-orange-700 shrink-0">
            <IconByName name={catMeta.icon} className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="outline" className={cn('text-[10px] border-0', status.bg, status.color)}>
                {status.label}
              </Badge>
              <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                <Ticket className="h-2.5 w-2.5 mr-1" /> {issue.ticketId}
              </Badge>
              <Badge variant="outline" className={cn('text-[10px] border-0', PRIORITY_META[issue.priority].bg, PRIORITY_META[issue.priority].color)}>
                {PRIORITY_META[issue.priority].label}
              </Badge>
            </div>
            <h4 className="font-semibold text-orange-900 text-sm line-clamp-2">{issue.title}</h4>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{issue.description}</p>
          </div>
        </div>
        <div className="flex items-center justify-between pt-3 border-t border-orange-100 text-xs">
          <div className="flex items-center gap-3 text-muted-foreground">
            <span className="flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {issue.ward || 'Unknown ward'}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3" /> {timeAgo(issue.createdAt)}
            </span>
          </div>
          <button
            onClick={() => onUpvote(issue.id)}
            className="flex items-center gap-1 px-2 py-0.5 rounded-md text-orange-700 hover:bg-orange-100 transition-colors"
            aria-label="Upvote issue"
          >
            <ThumbsUp className="h-3 w-3" />
            <span className="font-medium">{issue.upvotes}</span>
          </button>
        </div>
        {issue.lastComment && (
          <div className="mt-2 p-2 rounded-md bg-orange-50/60 border border-orange-100">
            <p className="text-[11px] text-orange-900 line-clamp-2">
              <span className="font-medium">{issue.lastComment.authorName}:</span> {issue.lastComment.content}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ===== Report Issue Dialog =====
function ReportIssueDialog({
  open, onOpenChange, onSubmitted,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onSubmitted: () => void
}) {
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<IssueCategory>('pothole')
  const [ward, setWard] = useState('')
  const [locationText, setLocationText] = useState('')
  const [isAnonymous, setIsAnonymous] = useState(false)
  const [reporterName, setReporterName] = useState('')
  const [reporterPhone, setReporterPhone] = useState('')
  const [reporterEmail, setReporterEmail] = useState('')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [successTicket, setSuccessTicket] = useState<string | null>(null)
  const [successDuplicates, setSuccessDuplicates] = useState<Array<{ ticketId: string; title: string; distance: number; status: string }>>([])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    setTitle(''); setDescription(''); setCategory('pothole'); setWard('')
    setLocationText(''); setIsAnonymous(false); setReporterName('')
    setReporterPhone(''); setReporterEmail(''); setImageUrl(null)
    setSuccessTicket(null)
    setSuccessDuplicates([])
  }

  const handleFile = async (file: File) => {
    if (file.size > 1_500_000) {
      toast({ title: 'Image too large', description: 'Please use an image under 1.5 MB', variant: 'destructive' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setImageUrl(reader.result as string)
    }
    reader.readAsDataURL(file)
  }

  const submit = async () => {
    if (title.trim().length < 5 || description.trim().length < 10 || locationText.trim().length < 3) {
      toast({ title: 'Please fill required fields', description: 'Title (5+), Description (10+), and Location (3+) are required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/uv/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, description, category, ward, locationText,
          isAnonymous, reporterName, reporterPhone, reporterEmail,
          imageUrl,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to submit')
      setSuccessTicket(data.ticketId)
      setSuccessDuplicates(data.duplicates || [])
      const dupCount = (data.duplicates || []).length
      toast({
        title: 'Issue submitted!',
        description: dupCount > 0
          ? `Ticket ${data.ticketId} created. ⚠ ${dupCount} possible duplicate(s) detected nearby.`
          : `Your ticket ID is ${data.ticketId}`,
      })
    } catch (e: any) {
      toast({ title: 'Submission failed', description: e.message, variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  const close = (open: boolean) => {
    if (!open) {
      if (successTicket) {
        reset()
        onSubmitted()
      }
    }
    onOpenChange(open)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-900">
            <Plus className="h-5 w-5 text-orange-600" />
            {successTicket ? 'Issue Reported Successfully' : 'Report a Civic Issue'}
          </DialogTitle>
          <DialogDescription>
            {successTicket
              ? 'Save your ticket ID below to track resolution status in real time.'
              : 'Provide as much detail as possible to help municipal teams respond quickly.'}
          </DialogDescription>
        </DialogHeader>

        {successTicket ? (
          <div className="space-y-4 py-4">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-5 text-center">
              <CheckCircle className="h-12 w-12 mx-auto text-emerald-600 mb-3" />
              <p className="text-sm text-emerald-900 mb-2">Your issue has been submitted.</p>
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border-2 border-emerald-300">
                <Ticket className="h-5 w-5 text-emerald-600" />
                <span className="text-lg font-bold font-mono text-emerald-900 tracking-wide">{successTicket}</span>
              </div>
              <p className="text-xs text-emerald-700 mt-3">Use this ticket ID in "Track a Ticket" to follow progress.</p>
            </div>

            {successDuplicates.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-300 p-4">
                <p className="text-sm font-semibold text-amber-900 flex items-center gap-2 mb-2">
                  <AlertCircle className="h-4 w-4" /> Possible duplicates detected nearby
                </p>
                <p className="text-xs text-amber-800 mb-3">
                  Our system found {successDuplicates.length} existing report(s) of the same category within 250 meters of your location.
                  These may already cover the same issue. Consider upvoting the existing one instead of waiting for yours to be processed.
                </p>
                <div className="space-y-2">
                  {successDuplicates.map(d => (
                    <div key={d.ticketId} className="flex items-center gap-3 p-2 rounded bg-white border border-amber-200">
                      <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-700 border-slate-200 shrink-0">
                        <Ticket className="h-2.5 w-2.5 mr-1" /> {d.ticketId}
                      </Badge>
                      <span className="text-xs text-orange-900 truncate flex-1">{d.title}</span>
                      <Badge variant="outline" className="text-[10px] bg-blue-50 text-blue-700 border-blue-200 shrink-0">
                        {Math.round(d.distance)}m away
                      </Badge>
                      <Badge variant="outline" className="text-[10px] border-0 bg-slate-100 text-slate-700 shrink-0">
                        {d.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button onClick={() => close(false)} className="bg-orange-600 hover:bg-orange-700">Done</Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="title" className="text-xs">Issue title <span className="text-red-500">*</span></Label>
              <Input id="title" placeholder="Brief summary, e.g. 'Pothole near SV Road junction'" value={title} onChange={(e) => setTitle(e.target.value)} className="bg-orange-50/30 border-orange-200" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-xs">Category</Label>
                <Select value={category} onValueChange={(v) => setCategory(v as IssueCategory)}>
                  <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(CATEGORY_META) as IssueCategory[]).map(k => (
                      <SelectItem key={k} value={k}>{CATEGORY_META[k].label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ward" className="text-xs">Ward / Area</Label>
                <Input id="ward" placeholder="e.g., Ward 7 — Bandra West" value={ward} onChange={(e) => setWard(e.target.value)} className="bg-orange-50/30 border-orange-200" />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="location" className="text-xs">Specific location <span className="text-red-500">*</span></Label>
              <Input id="location" placeholder="e.g., SV Road, near 16th Road junction, opposite Stationery Mart" value={locationText} onChange={(e) => setLocationText(e.target.value)} className="bg-orange-50/30 border-orange-200" />
            </div>

            <div className="space-y-2">
              <Label htmlFor="desc" className="text-xs">Description <span className="text-red-500">*</span></Label>
              <Textarea id="desc" placeholder="Describe the issue, when you noticed it, and any other relevant details (severity, photos, etc.)" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-[100px] bg-orange-50/30 border-orange-200" />
            </div>

            {/* Image upload */}
            <div className="space-y-2">
              <Label className="text-xs">Photo (optional, &lt; 1.5 MB)</Label>
              <div className="flex items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handleFile(f)
                  }}
                />
                <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} className="border-orange-300 text-orange-700">
                  <Plus className="h-3.5 w-3.5 mr-1" /> Choose Image
                </Button>
                {imageUrl && (
                  <div className="flex items-center gap-2">
                    <img src={imageUrl} alt="Preview" className="h-12 w-12 object-cover rounded border border-orange-200" />
                    <Button type="button" variant="ghost" size="sm" onClick={() => setImageUrl(null)} className="text-red-600 h-7">
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            </div>

            <Separator />

            <div className="space-y-3">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} className="rounded border-orange-300" />
                Report anonymously
              </label>
              {!isAnonymous && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="name" className="text-xs">Your name</Label>
                    <Input id="name" value={reporterName} onChange={(e) => setReporterName(e.target.value)} className="bg-orange-50/30 border-orange-200" placeholder="Full name" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-xs">Phone</Label>
                    <Input id="phone" value={reporterPhone} onChange={(e) => setReporterPhone(e.target.value)} className="bg-orange-50/30 border-orange-200" placeholder="10-digit mobile" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-xs">Email</Label>
                    <Input id="email" value={reporterEmail} onChange={(e) => setReporterEmail(e.target.value)} className="bg-orange-50/30 border-orange-200" placeholder="Optional" />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {!successTicket && (
          <DialogFooter className="border-t border-orange-100 pt-3">
            <Button variant="outline" onClick={() => close(false)} disabled={submitting}>Cancel</Button>
            <Button onClick={submit} disabled={submitting} className="bg-orange-600 hover:bg-orange-700">
              {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Submitting…</> : <><Send className="h-4 w-4 mr-2" /> Submit Issue</>}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}

// ===== Track Issue Dialog =====
function TrackIssueDialog({
  open, onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { toast } = useToast()
  const [ticketId, setTicketId] = useState('')
  const [issue, setIssue] = useState<IssueDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastTicketId, setLastTicketId] = useState<string>('')

  // Poll for real-time updates every 5s once an issue is loaded
  useEffect(() => {
    if (!issue) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/uv/issues/track/${encodeURIComponent(issue.ticketId)}`)
        if (res.ok) {
          const data = await res.json()
          if (data.issue) {
            setIssue(prev => {
              // Avoid replacing if nothing changed
              if (prev && JSON.stringify(prev.timeline.length) === String(data.issue.timeline.length) && prev.status === data.issue.status) return prev
              return data.issue
            })
          }
        }
      } catch {}
    }, 5000)
    return () => clearInterval(interval)
  }, [issue])

  const track = async () => {
    if (!ticketId.trim()) return
    setLoading(true)
    setError(null)
    setIssue(null)
    try {
      const res = await fetch(`/api/uv/issues/track/${encodeURIComponent(ticketId.trim())}`)
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Not found')
      } else {
        setIssue(data.issue)
        setLastTicketId(ticketId.trim())
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const close = (open: boolean) => {
    if (!open) {
      setTicketId('')
      setIssue(null)
      setError(null)
    }
    onOpenChange(open)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-900">
            <Ticket className="h-5 w-5 text-orange-600" />
            Track Your Issue
          </DialogTitle>
          <DialogDescription>
            Enter the ticket ID you received when reporting the issue to see real-time resolution status.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="flex gap-2">
            <Input
              placeholder="e.g., URV-2026-00001"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && track()}
              className="font-mono bg-orange-50/30 border-orange-200"
            />
            <Button onClick={track} disabled={loading || !ticketId.trim()} className="bg-orange-600 hover:bg-orange-700">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {loading ? '' : 'Track'}
            </Button>
          </div>

          {error && (
            <div className="rounded-md bg-red-50 border border-red-200 p-3 text-sm text-red-700 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {issue && (
            <div className="space-y-4">
              {/* Issue summary card */}
              <Card className={cn('border-l-4 border-orange-200 shadow-sm',
                issue.status === 'resolved' ? 'border-l-emerald-500'
                : issue.status === 'rejected' ? 'border-l-red-500'
                : issue.status === 'in-progress' ? 'border-l-blue-500'
                : 'border-l-amber-500')}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-2 flex-wrap mb-2">
                    <Badge variant="outline" className={cn('text-[10px] border-0', STATUS_META[issue.status].bg, STATUS_META[issue.status].color)}>
                      {STATUS_META[issue.status].label}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                      <Ticket className="h-2.5 w-2.5 mr-1" /> {issue.ticketId}
                    </Badge>
                    <Badge variant="outline" className={cn('text-[10px] border-0', PRIORITY_META[issue.priority].bg, PRIORITY_META[issue.priority].color)}>
                      {PRIORITY_META[issue.priority].label}
                    </Badge>
                  </div>
                  <h4 className="font-semibold text-orange-900">{issue.title}</h4>
                  <p className="text-sm text-muted-foreground mt-1">{issue.description}</p>
                  <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-orange-100 text-xs">
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {issue.locationText}
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Building2 className="h-3 w-3" /> {issue.ward || 'City-wide'}
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" /> Reported {timeAgo(issue.createdAt)}
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <UserCog className="h-3 w-3" /> {issue.assignedTo || 'Unassigned'}
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Timeline */}
              <div>
                <p className="text-sm font-semibold text-orange-900 mb-3 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-orange-600" /> Resolution Timeline
                  <span className="text-xs font-normal text-muted-foreground flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
                  </span>
                </p>
                <ol className="space-y-3 relative pl-6 border-l-2 border-orange-200">
                  {issue.timeline.map((evt, i) => (
                    <li key={evt.id} className="relative">
                      <div className={cn(
                        'absolute -left-[1.65rem] top-1 h-3 w-3 rounded-full border-2 border-white',
                        evt.newStatus === 'resolved' ? 'bg-emerald-500'
                        : evt.newStatus === 'rejected' ? 'bg-red-500'
                        : evt.newStatus === 'in-progress' ? 'bg-blue-500'
                        : evt.newStatus === 'under-review' ? 'bg-amber-500'
                        : 'bg-orange-500'
                      )} />
                      <div className="rounded-md bg-orange-50/40 border border-orange-100 p-3">
                        <div className="flex items-center justify-between mb-1">
                          <p className="text-xs font-medium text-orange-900">{evt.authorName}</p>
                          <p className="text-[10px] text-muted-foreground">{timeAgo(evt.createdAt)}</p>
                        </div>
                        <p className="text-sm text-muted-foreground">{evt.content}</p>
                        {evt.newStatus && (
                          <Badge variant="outline" className={cn('text-[10px] mt-1 border-0', STATUS_META[evt.newStatus as IssueStatus]?.bg, STATUS_META[evt.newStatus as IssueStatus]?.color)}>
                            Status → {STATUS_META[evt.newStatus as IssueStatus]?.label}
                          </Badge>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {issue.imageUrl && (
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Attached photo</p>
                  <img src={issue.imageUrl} alt="Issue attachment" className="rounded-md border border-orange-200 max-h-48" />
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="border-t border-orange-100 pt-3">
          <Button onClick={() => close(false)} className="bg-orange-600 hover:bg-orange-700">Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ===== Broadcast Dialog (Admin) =====
function BroadcastDialog({
  open, onOpenChange, onCreated, adminName,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  onCreated: () => void
  adminName?: string
}) {
  const { toast } = useToast()
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState('alert')
  const [priority, setPriority] = useState('normal')
  const [ward, setWard] = useState('')
  const [pinned, setPinned] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const submit = async () => {
    if (!title.trim() || !content.trim()) {
      toast({ title: 'Missing fields', description: 'Title and content are required', variant: 'destructive' })
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch('/api/uv/announcements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title, content, category, priority,
          ward: ward || null, pinned,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Announcement broadcast', description: `${priority.toUpperCase()} priority — visible to citizens now` })
      setTitle(''); setContent(''); setCategory('alert'); setPriority('normal'); setWard(''); setPinned(false)
      onCreated()
      onOpenChange(false)
    } catch (e: any) {
      toast({ title: 'Failed to broadcast', description: e.message, variant: 'destructive' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-orange-900">
            <Megaphone className="h-5 w-5 text-orange-600" />
            Broadcast Announcement
          </DialogTitle>
          <DialogDescription>
            Publish a city-wide or ward-specific announcement. Citizens see it immediately on their portal.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="b-title" className="text-xs">Title <span className="text-red-500">*</span></Label>
            <Input id="b-title" placeholder="e.g., Water Supply Maintenance in Ward 7" value={title} onChange={(e) => setTitle(e.target.value)} className="bg-orange-50/30 border-orange-200" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="b-content" className="text-xs">Content <span className="text-red-500">*</span></Label>
            <Textarea id="b-content" placeholder="Full announcement details…" value={content} onChange={(e) => setContent(e.target.value)} className="min-h-[120px] bg-orange-50/30 border-orange-200" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label className="text-xs">Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(ANNOUNCEMENT_META).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="b-ward" className="text-xs">Ward (blank = all)</Label>
              <Input id="b-ward" placeholder="e.g., Ward 7" value={ward} onChange={(e) => setWard(e.target.value)} className="bg-orange-50/30 border-orange-200" />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="rounded border-orange-300" />
            Pin to top of citizen feed
          </label>
        </div>

        <DialogFooter className="border-t border-orange-100 pt-3">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={submit} disabled={submitting} className="bg-orange-600 hover:bg-orange-700">
            {submitting ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Broadcasting…</> : <><Megaphone className="h-4 w-4 mr-2" /> Broadcast Now</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ===== Admin Login =====
function AdminLogin({ onLogin }: { onLogin: (s: AdminSession) => void }) {
  const { toast } = useToast()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async () => {
    if (!username || !password) {
      toast({ title: 'Missing credentials', variant: 'destructive' })
      return
    }
    setLoading(true)
    try {
      const res = await fetch('/api/uv/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      onLogin(data.session)
    } catch (e: any) {
      toast({ title: 'Login failed', description: e.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const quickFill = (u: string, p: string) => {
    setUsername(u)
    setPassword(p)
  }

  return (
    <div className="max-w-md mx-auto py-12">
      <Card className="border-orange-200 shadow-md">
        <CardHeader className="space-y-1 text-center">
          <div className="mx-auto h-12 w-12 rounded-xl bg-orange-100 flex items-center justify-center mb-2">
            <UserCog className="h-6 w-6 text-orange-700" />
          </div>
          <CardTitle className="text-orange-900">Admin Portal Login</CardTitle>
          <CardDescription>Sign in to review issues, update statuses, and broadcast announcements.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="u" className="text-xs">Username</Label>
            <Input id="u" value={username} onChange={(e) => setUsername(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} className="bg-orange-50/30 border-orange-200" placeholder="admin" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p" className="text-xs">Password</Label>
            <Input id="p" type="password" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()} className="bg-orange-50/30 border-orange-200" placeholder="••••••" />
          </div>
          <Button onClick={submit} disabled={loading} className="w-full bg-orange-600 hover:bg-orange-700">
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <LogIn className="h-4 w-4 mr-2" />}
            Sign In
          </Button>
          <div className="rounded-md bg-orange-50/60 border border-orange-200 p-3 text-xs text-orange-800 space-y-1">
            <p className="font-semibold mb-1.5">Demo accounts (click to autofill):</p>
            <button
              onClick={() => quickFill('admin', 'city2026')}
              className="w-full text-left p-2 rounded bg-white hover:bg-orange-50 border border-orange-200 transition-colors"
            >
              <p className="font-semibold">admin / city2026</p>
              <p className="text-muted-foreground">Super-admin · full city-wide access</p>
            </button>
            <button
              onClick={() => quickFill('bandra', 'ward2026')}
              className="w-full text-left p-2 rounded bg-white hover:bg-orange-50 border border-orange-200 transition-colors"
            >
              <p className="font-semibold">bandra / ward2026</p>
              <p className="text-muted-foreground">Ward officer · Ward 7 — Bandra West only</p>
            </button>
            <button
              onClick={() => quickFill('andheri', 'ward2026')}
              className="w-full text-left p-2 rounded bg-white hover:bg-orange-50 border border-orange-200 transition-colors"
            >
              <p className="font-semibold">andheri / ward2026</p>
              <p className="text-muted-foreground">Ward officer · Ward 3 — Andheri East only</p>
            </button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ===== Admin Portal =====
function AdminPortal({
  session, stats, announcements, onBroadcastClick, onRefresh, onLogout,
}: {
  session: AdminSession
  stats: StatsResponse | null
  announcements: Announcement[]
  onBroadcastClick: () => void
  onRefresh: () => void
  onLogout: () => void
}) {
  const [activeView, setActiveView] = useState<'queue' | 'announcements' | 'notifications'>('queue')
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifLoading, setNotifLoading] = useState(false)
  const { toast } = useToast()

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch('/api/uv/notifications')
      if (!res.ok) return
      const data = await res.json()
      setNotifications(data.notifications || [])
      setUnreadCount(data.unreadCount || 0)
    } catch (e) {
      console.error(e)
    }
  }, [])

  // Initial + polling fetch of notifications
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      if (cancelled) return
      await fetchNotifications()
    }
    load()
    const interval = setInterval(fetchNotifications, 15000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [fetchNotifications])

  const markAsRead = async (id: string) => {
    try {
      await fetch(`/api/uv/notifications/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ read: true }),
      })
      fetchNotifications()
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    }
  }

  const markAllRead = async () => {
    try {
      await fetch('/api/uv/notifications/mark-all-read', { method: 'POST' })
      toast({ title: 'All notifications marked as read' })
      fetchNotifications()
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    }
  }

  const deleteNotification = async (id: string) => {
    try {
      await fetch(`/api/uv/notifications/${id}`, { method: 'DELETE' })
      fetchNotifications()
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    }
  }

  return (
    <div className="space-y-5">
      {/* Admin header strip */}
      <Card className="border-orange-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-orange-600 to-amber-700 p-4 sm:p-5">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-xs uppercase tracking-wider text-orange-100">Welcome,</p>
              <p className="text-lg font-bold text-white">{session.displayName}</p>
              <p className="text-xs text-orange-100 mt-0.5">
                {session.role === 'super-admin' ? 'Super Admin · city-wide access'
                : `Ward Officer · scoped to ${session.assignedWard || 'unknown ward'}`}
              </p>
            </div>
            <div className="flex gap-2">
              <Button onClick={onBroadcastClick} size="sm" className="bg-white text-orange-800 hover:bg-orange-50">
                <Megaphone className="h-4 w-4 mr-1.5" /> Broadcast
              </Button>
              <Button onClick={onRefresh} size="sm" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20">
                <Activity className="h-4 w-4 mr-1.5" /> Refresh
              </Button>
            </div>
          </div>
        </div>
      </Card>

      {/* Stats tiles — ward officers see scoped stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <AdminStatTile icon={<Inbox />} label="Pending Review" value={stats?.totals.pendingReview ?? 0} sub={stats?.scoped ? `in ${stats.ward?.split('—')[1]?.trim() || 'your ward'}` : 'awaiting action'} accent="bg-amber-100 text-amber-700" />
        <AdminStatTile icon={<Loader />} label="In Progress" value={stats?.totals.inProgress ?? 0} sub="being resolved" accent="bg-blue-100 text-blue-700" />
        <AdminStatTile icon={<CheckCircle />} label="Resolved" value={stats?.totals.resolved ?? 0} sub={`avg ${stats?.avgResolutionHours ?? 0}h`} accent="bg-emerald-100 text-emerald-700" />
        <AdminStatTile icon={<BellRing />} label="Notifications" value={unreadCount} sub={unreadCount === 1 ? 'unread' : 'unread'} accent="bg-orange-100 text-orange-700" />
      </div>

      {/* View toggle — now includes Notifications */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-orange-50/80 border border-orange-200 w-fit">
        <button
          onClick={() => setActiveView('queue')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
            activeView === 'queue' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <ListChecks className="h-4 w-4" /> Issue Queue
          {session.role === 'ward-officer' && (
            <Badge variant="outline" className="text-[9px] ml-1 bg-orange-50 text-orange-700 border-orange-300">
              {session.assignedWard?.split('—')[1]?.trim() || session.assignedWard}
            </Badge>
          )}
        </button>
        <button
          onClick={() => setActiveView('announcements')}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
            activeView === 'announcements' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <Megaphone className="h-4 w-4" /> Announcements
        </button>
        <button
          onClick={() => { setActiveView('notifications'); fetchNotifications() }}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors relative',
            activeView === 'notifications' ? 'bg-white shadow-sm text-orange-900' : 'text-orange-700 hover:bg-orange-100'
          )}
        >
          <Bell className="h-4 w-4" /> Notifications
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-500 rounded-full">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>

      {activeView === 'queue' && (
        <AdminIssueQueue
          selectedIssueId={selectedIssueId}
          onSelect={setSelectedIssueId}
          onRefresh={onRefresh}
        />
      )}
      {activeView === 'announcements' && (
        <AdminAnnouncementsManager
          announcements={announcements}
          onRefresh={onRefresh}
        />
      )}
      {activeView === 'notifications' && (
        <NotificationCenter
          notifications={notifications}
          loading={notifLoading}
          unreadCount={unreadCount}
          sessionRole={session.role}
          sessionWard={session.assignedWard}
          onMarkRead={markAsRead}
          onMarkAllRead={markAllRead}
          onDelete={deleteNotification}
        />
      )}
    </div>
  )
}

// ===== Notification Center =====
function NotificationCenter({
  notifications, loading, unreadCount, sessionRole, sessionWard,
  onMarkRead, onMarkAllRead, onDelete,
}: {
  notifications: NotificationItem[]
  loading: boolean
  unreadCount: number
  sessionRole: string
  sessionWard?: string
  onMarkRead: (id: string) => void
  onMarkAllRead: () => void
  onDelete: (id: string) => void
}) {
  const notifIcon = (type: string) => {
    switch (type) {
      case 'new-issue': return <Inbox className="h-4 w-4" />
      case 'status-change': return <Activity className="h-4 w-4" />
      case 'broadcast': return <Megaphone className="h-4 w-4" />
      case 'duplicate-flag': return <AlertCircle className="h-4 w-4" />
      default: return <Bell className="h-4 w-4" />
    }
  }
  const notifColor = (type: string) => {
    switch (type) {
      case 'new-issue': return 'bg-amber-100 text-amber-700'
      case 'status-change': return 'bg-blue-100 text-blue-700'
      case 'broadcast': return 'bg-orange-100 text-orange-700'
      case 'duplicate-flag': return 'bg-red-100 text-red-700'
      default: return 'bg-slate-100 text-slate-700'
    }
  }
  const notifTypeLabel = (type: string) => {
    switch (type) {
      case 'new-issue': return 'New Issue'
      case 'status-change': return 'Status Update'
      case 'broadcast': return 'Broadcast'
      case 'duplicate-flag': return 'Duplicate Flag'
      default: return type
    }
  }

  return (
    <div className="space-y-4">
      <Card className="border-orange-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2 text-orange-900">
                <BellRing className="h-5 w-5 text-orange-600" />
                Notifications
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {sessionRole === 'ward-officer' && sessionWard
                  ? `Scoped to ${sessionWard} · auto-refreshing every 15s`
                  : 'City-wide · auto-refreshing every 15s'}
              </CardDescription>
            </div>
            {unreadCount > 0 && (
              <Button onClick={onMarkAllRead} size="sm" variant="outline" className="border-orange-300 text-orange-700">
                <CheckCircle className="h-3.5 w-3.5 mr-1.5" /> Mark all as read ({unreadCount})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {notifications.length === 0 ? (
            <div className="py-12 text-center">
              <Bell className="h-10 w-10 mx-auto text-orange-300 mb-2" />
              <p className="text-sm text-muted-foreground">No notifications yet.</p>
              <p className="text-xs text-muted-foreground mt-1">Notifications are auto-created when citizens report issues, admins update statuses, or broadcasts are sent.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {notifications.map(n => (
                <div
                  key={n.id}
                  className={cn(
                    'rounded-md border p-3 transition-colors',
                    n.read ? 'bg-white border-orange-100' : 'bg-orange-50/60 border-orange-300'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className={cn('rounded-md p-1.5 shrink-0', notifColor(n.type))}>
                      {notifIcon(n.type)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Badge variant="outline" className={cn('text-[9px] border-0', notifColor(n.type))}>
                          {notifTypeLabel(n.type)}
                        </Badge>
                        {n.targetWard && (
                          <Badge variant="outline" className="text-[9px] bg-blue-50 text-blue-700 border-blue-200">
                            <MapPin className="h-2.5 w-2.5 mr-1" /> {n.targetWard.split('—')[1]?.trim() || n.targetWard}
                          </Badge>
                        )}
                        {!n.read && (
                          <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                        )}
                        <span className="text-[10px] text-muted-foreground ml-auto">{timeAgo(n.createdAt)}</span>
                      </div>
                      <p className="text-sm font-semibold text-orange-900 line-clamp-1">{n.title}</p>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{n.message}</p>
                    </div>
                    <div className="flex flex-col gap-1 shrink-0">
                      {!n.read && (
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-orange-700 hover:bg-orange-100" onClick={() => onMarkRead(n.id)} aria-label="Mark as read">
                          <CheckCircle className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600 hover:bg-red-50" onClick={() => onDelete(n.id)} aria-label="Delete">
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Notification types explainer */}
      <Card className="border-orange-200/60 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Info className="h-4 w-4 text-orange-600" /> Notification Types
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <div className="flex items-start gap-2">
            <span className={cn('rounded p-0.5 shrink-0', notifColor('new-issue'))}><Inbox className="h-3 w-3" /></span>
            <span><strong className="text-orange-900">New Issue</strong> — auto-created when a citizen reports a new issue (scoped to the issue's ward)</span>
          </div>
          <div className="flex items-start gap-2">
            <span className={cn('rounded p-0.5 shrink-0', notifColor('status-change'))}><Activity className="h-3 w-3" /></span>
            <span><strong className="text-orange-900">Status Update</strong> — when an admin changes an issue's status (Under Review → In Progress → Resolved)</span>
          </div>
          <div className="flex items-start gap-2">
            <span className={cn('rounded p-0.5 shrink-0', notifColor('broadcast'))}><Megaphone className="h-3 w-3" /></span>
            <span><strong className="text-orange-900">Broadcast</strong> — when an admin publishes a new announcement</span>
          </div>
          <div className="flex items-start gap-2">
            <span className={cn('rounded p-0.5 shrink-0', notifColor('duplicate-flag'))}><AlertCircle className="h-3 w-3" /></span>
            <span><strong className="text-orange-900">Duplicate Flag</strong> — when a new issue is reported within 250m of an existing same-category issue</span>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function AdminStatTile({ icon, label, value, sub, accent }: { icon: React.ReactNode; label: string; value: number | string; sub: string; accent: string }) {
  return (
    <Card className="border-orange-200/60 shadow-sm">
      <CardContent className="p-4 sm:p-5">
        <div className="flex items-start justify-between">
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground">{label}</p>
            <p className="text-xl sm:text-2xl font-bold text-orange-900">{value}</p>
            <p className="text-xs text-muted-foreground">{sub}</p>
          </div>
          <div className={cn('rounded-lg p-2 [&>svg]:h-5 [&>svg]:w-5', accent)}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}

// ===== Admin Issue Queue =====
function AdminIssueQueue({
  selectedIssueId, onSelect, onRefresh,
}: {
  selectedIssueId: string | null
  onSelect: (id: string | null) => void
  onRefresh: () => void
}) {
  const [issues, setIssues] = useState<IssueListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<'recent' | 'trending'>('recent')
  const [search, setSearch] = useState('')

  const fetchIssues = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (statusFilter !== 'all') params.set('status', statusFilter)
      if (categoryFilter !== 'all') params.set('category', categoryFilter)
      if (priorityFilter !== 'all') params.set('priority', priorityFilter)
      params.set('sort', sortBy)
      const res = await fetch(`/api/uv/issues?${params}`)
      const data = await res.json()
      setIssues(data.issues || [])
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [statusFilter, categoryFilter, priorityFilter, sortBy])

  useEffect(() => {
    fetchIssues()
  }, [fetchIssues])

  // Poll for real-time updates every 10s
  useEffect(() => {
    const interval = setInterval(fetchIssues, 10000)
    return () => clearInterval(interval)
  }, [fetchIssues])

  const filtered = issues.filter(i => {
    if (search) {
      const q = search.toLowerCase()
      if (!i.title.toLowerCase().includes(q) && !i.ticketId.toLowerCase().includes(q) && !i.locationText.toLowerCase().includes(q)) return false
    }
    return true
  })

  if (selectedIssueId) {
    return (
      <AdminIssueDetail
        issueId={selectedIssueId}
        onBack={() => { onSelect(null); fetchIssues(); onRefresh() }}
      />
    )
  }

  return (
    <div className="space-y-4">
      {/* Filters */}
      <Card className="border-orange-200/60 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-end">
            <div className="flex-1 min-w-0">
              <Label className="text-xs text-muted-foreground">Search</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Title, ticket ID, or location…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 bg-orange-50/30 border-orange-200"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 lg:w-[600px]">
              <div>
                <Label className="text-xs text-muted-foreground">Status</Label>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="submitted">Submitted</SelectItem>
                    <SelectItem value="under-review">Under Review</SelectItem>
                    <SelectItem value="in-progress">In Progress</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                    <SelectItem value="rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Category</Label>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    {(Object.keys(CATEGORY_META) as IssueCategory[]).map(k => (
                      <SelectItem key={k} value={k}>{CATEGORY_META[k].label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Priority</Label>
                <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                  <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="low">Low</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Sort by</Label>
                <Select value={sortBy} onValueChange={(v) => setSortBy(v as 'recent' | 'trending')}>
                  <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="recent">Most Recent</SelectItem>
                    <SelectItem value="trending">Most Upvoted</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <div className="mt-3 pt-3 border-t border-orange-100 text-xs text-muted-foreground flex items-center justify-between">
            <span>{filtered.length} issues found</span>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Auto-refreshing every 10s
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Queue */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map(i => (
            <Card key={i} className="border-orange-200/40">
              <CardContent className="p-4"><div className="h-12 bg-orange-100/60 rounded animate-pulse" /></CardContent>
            </Card>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <Card className="border-dashed border-2 border-orange-200">
          <CardContent className="py-12 text-center">
            <Inbox className="h-10 w-10 mx-auto text-orange-300 mb-2" />
            <p className="text-sm text-muted-foreground">No issues match your filters.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map(issue => (
            <AdminIssueRow key={issue.id} issue={issue} onClick={() => onSelect(issue.id)} />
          ))}
        </div>
      )}
    </div>
  )
}

function AdminIssueRow({ issue, onClick }: { issue: IssueListItem; onClick: () => void }) {
  const catMeta = CATEGORY_META[issue.category] || CATEGORY_META.other
  const status = STATUS_META[issue.status]
  const priority = PRIORITY_META[issue.priority]

  return (
    <Card className="border-orange-200/60 shadow-sm hover:shadow-md hover:border-orange-400 transition-all cursor-pointer" onClick={onClick}>
      <CardContent className="p-4">
        <div className="flex items-start gap-3">
          <div className={cn('rounded-lg p-2 shrink-0', priority.bg, priority.color)}>
            <IconByName name={catMeta.icon} className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <Badge variant="outline" className={cn('text-[10px] border-0', status.bg, status.color)}>{status.label}</Badge>
              <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                <Ticket className="h-2.5 w-2.5 mr-1" /> {issue.ticketId}
              </Badge>
              <Badge variant="outline" className={cn('text-[10px] border-0', priority.bg, priority.color)}>{priority.label}</Badge>
              <Badge variant="outline" className="text-[10px] bg-orange-50 text-orange-700 border-orange-200">{catMeta.label}</Badge>
              {issue.upvotes > 0 && (
                <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-300">
                  <ThumbsUp className="h-2.5 w-2.5 mr-1" /> {issue.upvotes}
                </Badge>
              )}
            </div>
            <h4 className="font-semibold text-orange-900 text-sm line-clamp-1">{issue.title}</h4>
            <div className="flex items-center gap-3 text-xs text-muted-foreground mt-1">
              <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {issue.locationText}</span>
              <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {timeAgo(issue.createdAt)}</span>
              {issue.assignedTo && <span className="flex items-center gap-1"><UserCog className="h-3 w-3" /> {issue.assignedTo}</span>}
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-orange-600 shrink-0" />
        </div>
      </CardContent>
    </Card>
  )
}

// ===== Admin Issue Detail =====
function AdminIssueDetail({ issueId, onBack }: { issueId: string; onBack: () => void }) {
  const { toast } = useToast()
  const [issue, setIssue] = useState<IssueDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [newStatus, setNewStatus] = useState<IssueStatus>('under-review')
  const [statusComment, setStatusComment] = useState('')
  const [newPriority, setNewPriority] = useState<IssuePriority>('normal')
  const [assignTo, setAssignTo] = useState('')
  const [adminComment, setAdminComment] = useState('')
  const [acting, setActing] = useState(false)

  const fetchDetail = useCallback(async () => {
    try {
      const res = await fetch(`/api/uv/issues/${issueId}`)
      const data = await res.json()
      if (res.ok) {
        setIssue(data.issue)
        setNewPriority(data.issue.priority)
        setAssignTo(data.issue.assignedTo || '')
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [issueId])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  // Poll for real-time timeline updates
  useEffect(() => {
    if (!issue) return
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`/api/uv/issues/${issueId}`)
        const data = await res.json()
        if (res.ok && data.issue) {
          setIssue(prev => prev && (prev.timeline?.length ?? 0) === (data.issue.timeline?.length ?? 0) && prev.status === data.issue.status ? prev : data.issue)
        }
      } catch {}
    }, 5000)
    return () => clearInterval(interval)
  }, [issueId, issue?.timeline?.length, issue?.status])

  const updateStatus = async () => {
    if (!issue) return
    setActing(true)
    try {
      const res = await fetch(`/api/uv/issues/${issue.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update-status',
          status: newStatus,
          comment: statusComment,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Status updated', description: `${issue.ticketId} → ${STATUS_META[newStatus].label}` })
      setStatusComment('')
      fetchDetail()
    } catch (e: any) {
      toast({ title: 'Update failed', description: e.message, variant: 'destructive' })
    } finally {
      setActing(false)
    }
  }

  const updatePriority = async () => {
    if (!issue) return
    setActing(true)
    try {
      const res = await fetch(`/api/uv/issues/${issue.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-priority', priority: newPriority }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Priority updated', description: `${issue.ticketId} → ${PRIORITY_META[newPriority].label}` })
      fetchDetail()
    } catch (e: any) {
      toast({ title: 'Update failed', description: e.message, variant: 'destructive' })
    } finally {
      setActing(false)
    }
  }

  const assignIssue = async () => {
    if (!issue) return
    setActing(true)
    try {
      const res = await fetch(`/api/uv/issues/${issue.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'assign', assignedTo: assignTo }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: assignTo ? 'Assigned' : 'Assignment cleared', description: assignTo || 'No assignee' })
      fetchDetail()
    } catch (e: any) {
      toast({ title: 'Update failed', description: e.message, variant: 'destructive' })
    } finally {
      setActing(false)
    }
  }

  const addComment = async () => {
    if (!issue || !adminComment.trim()) return
    setActing(true)
    try {
      const res = await fetch(`/api/uv/issues/${issue.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'comment', content: adminComment }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      toast({ title: 'Comment added' })
      setAdminComment('')
      fetchDetail()
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    } finally {
      setActing(false)
    }
  }

  if (loading || !issue) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="text-orange-700"><ChevronLeft className="h-4 w-4 mr-1" /> Back</Button>
        <div className="h-96 bg-orange-50/40 rounded-xl animate-pulse" />
      </div>
    )
  }

  const catMeta = CATEGORY_META[issue.category] || CATEGORY_META.other

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="text-orange-700 hover:bg-orange-50">
        <ChevronLeft className="h-4 w-4 mr-1" /> Back to Queue
      </Button>

      {/* Issue header card */}
      <Card className="border-orange-200 shadow-sm">
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className={cn('rounded-lg p-2.5 shrink-0', PRIORITY_META[issue.priority].bg, PRIORITY_META[issue.priority].color)}>
              <IconByName name={catMeta.icon} className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <Badge variant="outline" className={cn('text-[10px] border-0', STATUS_META[issue.status].bg, STATUS_META[issue.status].color)}>
                  {STATUS_META[issue.status].label}
                </Badge>
                <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                  <Ticket className="h-2.5 w-2.5 mr-1" /> {issue.ticketId}
                </Badge>
                <Badge variant="outline" className={cn('text-[10px] border-0', PRIORITY_META[issue.priority].bg, PRIORITY_META[issue.priority].color)}>
                  {PRIORITY_META[issue.priority].label}
                </Badge>
              </div>
              <CardTitle className="text-base sm:text-lg text-orange-900">{issue.title}</CardTitle>
              <CardDescription className="text-sm mt-1">{issue.description}</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-orange-100">
            <Detail label="Category" value={catMeta.label} />
            <Detail label="Ward" value={issue.ward || 'N/A'} />
            <Detail label="Location" value={issue.locationText} />
            <Detail label="Reported" value={timeAgo(issue.createdAt)} />
            <Detail label="Reporter" value={issue.isAnonymous ? 'Anonymous' : (issue.reporterName || 'N/A')} />
            <Detail label="Phone" value={issue.isAnonymous ? '—' : (issue.reporterPhone || 'N/A')} />
            <Detail label="Email" value={issue.isAnonymous ? '—' : (issue.reporterEmail || 'N/A')} />
            <Detail label="Upvotes" value={`${issue.upvotes}`} />
          </div>
          {issue.imageUrl && (
            <div className="pt-3 border-t border-orange-100">
              <p className="text-xs text-muted-foreground mb-1">Attached photo</p>
              <img src={issue.imageUrl} alt="Attachment" className="rounded-md border border-orange-200 max-h-64" />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Admin actions grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Status update */}
        <Card className="border-orange-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><Activity className="h-4 w-4 text-orange-600" /> Update Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Select value={newStatus} onValueChange={(v) => setNewStatus(v as IssueStatus)}>
              <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="under-review">Under Review</SelectItem>
                <SelectItem value="in-progress">In Progress</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
            <Textarea
              placeholder="Optional public note about this status change (visible to the reporter)"
              value={statusComment}
              onChange={(e) => setStatusComment(e.target.value)}
              className="min-h-[80px] bg-orange-50/30 border-orange-200 text-sm"
            />
            <Button onClick={updateStatus} disabled={acting} className="w-full bg-orange-600 hover:bg-orange-700">
              {acting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
              Update Status
            </Button>
          </CardContent>
        </Card>

        {/* Priority + assignment */}
        <Card className="border-orange-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><UserCog className="h-4 w-4 text-orange-600" /> Priority &amp; Assignment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label className="text-xs text-muted-foreground mb-1">Priority</Label>
              <Select value={newPriority} onValueChange={(v) => setNewPriority(v as IssuePriority)}>
                <SelectTrigger className="bg-orange-50/30 border-orange-200"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
              <Button onClick={updatePriority} disabled={acting} size="sm" variant="outline" className="w-full mt-1.5 border-orange-300 text-orange-700">
                Set Priority
              </Button>
            </div>
            <Separator />
            <div>
              <Label className="text-xs text-muted-foreground mb-1">Assign to</Label>
              <Input value={assignTo} onChange={(e) => setAssignTo(e.target.value)} placeholder="e.g., Roads Dept — Team 3" className="bg-orange-50/30 border-orange-200" />
              <Button onClick={assignIssue} disabled={acting} size="sm" variant="outline" className="w-full mt-1.5 border-orange-300 text-orange-700">
                Assign
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Add comment */}
        <Card className="border-orange-200 shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2"><MessageSquare className="h-4 w-4 text-orange-600" /> Add Note</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Textarea
              placeholder="Add a note to the issue timeline (visible to reporter)…"
              value={adminComment}
              onChange={(e) => setAdminComment(e.target.value)}
              className="min-h-[120px] bg-orange-50/30 border-orange-200 text-sm"
            />
            <Button onClick={addComment} disabled={acting || !adminComment.trim()} className="w-full bg-orange-600 hover:bg-orange-700">
              <Send className="h-4 w-4 mr-2" /> Post Note
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Timeline */}
      <Card className="border-orange-200 shadow-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <Activity className="h-4 w-4 text-orange-600" /> Resolution Timeline
            <span className="text-xs font-normal text-muted-foreground flex items-center gap-1 ml-auto">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3 relative pl-6 border-l-2 border-orange-200">
            {issue.timeline.map(evt => (
              <li key={evt.id} className="relative">
                <div className={cn(
                  'absolute -left-[1.65rem] top-1 h-3 w-3 rounded-full border-2 border-white',
                  evt.newStatus === 'resolved' ? 'bg-emerald-500'
                  : evt.newStatus === 'rejected' ? 'bg-red-500'
                  : evt.newStatus === 'in-progress' ? 'bg-blue-500'
                  : evt.newStatus === 'under-review' ? 'bg-amber-500'
                  : 'bg-orange-500'
                )} />
                <div className="rounded-md bg-orange-50/40 border border-orange-100 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-medium text-orange-900">{evt.authorName} <span className="text-muted-foreground font-normal">· {evt.authorRole}</span></p>
                    <p className="text-[10px] text-muted-foreground">{formatDateTime(evt.createdAt)}</p>
                  </div>
                  <p className="text-sm text-muted-foreground">{evt.content}</p>
                  {evt.newStatus && (
                    <Badge variant="outline" className={cn('text-[10px] mt-1 border-0', STATUS_META[evt.newStatus as IssueStatus]?.bg, STATUS_META[evt.newStatus as IssueStatus]?.color)}>
                      Status → {STATUS_META[evt.newStatus as IssueStatus]?.label}
                    </Badge>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-xs font-medium text-orange-900 truncate" title={value}>{value}</p>
    </div>
  )
}

// ===== Admin Announcements Manager =====
function AdminAnnouncementsManager({
  announcements, onRefresh,
}: {
  announcements: Announcement[]
  onRefresh: () => void
}) {
  const { toast } = useToast()
  const [list, setList] = useState(announcements)

  useEffect(() => {
    setList(announcements)
  }, [announcements])

  const togglePin = async (id: string, current: boolean) => {
    try {
      await fetch(`/api/uv/announcements/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: !current }),
      })
      setList(prev => prev.map(a => a.id === id ? { ...a, pinned: !current } : a))
      toast({ title: !current ? 'Pinned' : 'Unpinned' })
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    }
  }

  const remove = async (id: string) => {
    if (!confirm('Delete this announcement? This cannot be undone.')) return
    try {
      await fetch(`/api/uv/announcements/${id}`, { method: 'DELETE' })
      setList(prev => prev.filter(a => a.id !== id))
      toast({ title: 'Announcement deleted' })
      onRefresh()
    } catch (e: any) {
      toast({ title: 'Failed', description: e.message, variant: 'destructive' })
    }
  }

  const sorted = [...list].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })

  return (
    <div className="space-y-3">
      {sorted.length === 0 ? (
        <Card className="border-dashed border-2 border-orange-200">
          <CardContent className="py-12 text-center">
            <Megaphone className="h-10 w-10 mx-auto text-orange-300 mb-2" />
            <p className="text-sm text-muted-foreground">No announcements yet.</p>
          </CardContent>
        </Card>
      ) : (
        sorted.map(a => {
          const meta = ANNOUNCEMENT_META[a.category] || ANNOUNCEMENT_META.general
                  return (
            <Card key={a.id} className={cn('border-orange-200 shadow-sm', a.pinned && 'border-l-4 border-l-amber-500')}>
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <div className={cn('rounded-lg p-2 shrink-0', meta.bg, meta.color)}>
                    <IconByName name={meta.icon} className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <Badge variant="outline" className={cn('text-[10px] border-0', meta.bg, meta.color)}>{meta.label}</Badge>
                      <Badge variant="outline" className={cn('text-[10px] border-0', PRIORITY_META[a.priority as IssuePriority]?.bg || 'bg-slate-100', PRIORITY_META[a.priority as IssuePriority]?.color || 'text-slate-700')}>
                        {a.priority}
                      </Badge>
                      {a.pinned && (
                        <Badge variant="outline" className="text-[10px] bg-amber-50 text-amber-700 border-amber-300">
                          <Pin className="h-2.5 w-2.5 mr-1" /> Pinned
                        </Badge>
                      )}
                    </div>
                    <h4 className="font-semibold text-orange-900 text-sm">{a.title}</h4>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{a.content}</p>
                    <p className="text-[10px] text-muted-foreground mt-1">{a.authorName} · {timeAgo(a.createdAt)}{a.ward ? ` · ${a.ward}` : ' · City-wide'}</p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-orange-700 hover:bg-orange-100" onClick={() => togglePin(a.id, a.pinned)} aria-label="Toggle pin">
                      <Pin className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-red-600 hover:bg-red-50" onClick={() => remove(a.id)} aria-label="Delete">
                      <Trash className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })
      )}
    </div>
  )
}
