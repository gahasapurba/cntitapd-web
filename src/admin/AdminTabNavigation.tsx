import { useState } from 'react';
import {
  Activity, Award, BarChart3, Building2, CalendarDays, History, CalendarRange, ClipboardList, Download, Eye, FileCheck2, Heart, Image as ImageIcon, Layers, Menu, MessageSquare,
  HeartHandshake, LineChart, Shield, ShieldCheck, Users, type LucideIcon
} from 'lucide-react';
import { Dialog, cn } from '../ui';
import { DIVISION_ADMIN_TABS } from './adminShared';
import { useAdminPortal } from './AdminPortalContext';

interface TabItem { id: string; label: string; icon: LucideIcon; count?: number }

/** Tabs grouped by what admins manage. Division admins only see DIVISION_ADMIN_TABS. */
function useTabGroups(): { title: string; items: TabItem[] }[] {
  const {
    applications, aspirasiList, brandAssets, departments, divisions, events, faqs, forms, galleries, isSuperAdmin, kudosList, members, submissions, tenureRoles, tenures
  } = useAdminPortal();
  const groups = [
    { title: 'Organisasi', items: [
      { id: 'members', label: 'Pengurus & anggota', icon: Users, count: members.length },
      { id: 'roles', label: 'Role & jabatan', icon: Shield, count: tenureRoles.length },
      { id: 'divisions', label: 'Divisi', icon: Layers, count: divisions.length },
      { id: 'departments', label: 'Departemen', icon: Building2, count: departments.length },
      { id: 'tenure', label: 'Periode', icon: CalendarRange, count: tenures.length },
      { id: 'certificates', label: 'Sertifikat', icon: Award }
    ] },
    { title: 'Acara & formulir', items: [
      { id: 'events', label: 'Acara', icon: CalendarDays, count: events.length },
      { id: 'gallery', label: 'Galeri', icon: ImageIcon, count: galleries.length },
      { id: 'forms', label: 'Formulir', icon: ClipboardList, count: forms.length },
      { id: 'submissions', label: 'Data pendaftaran', icon: FileCheck2, count: submissions.length + applications.length },
      { id: 'impact', label: 'Dampak program', icon: BarChart3 }
    ] },
    { title: 'Konten', items: [
      { id: 'kudos', label: 'Kudos & aspirasi', icon: Heart, count: kudosList.length + aspirasiList.length },
      { id: 'wellbeing', label: 'Social Wellbeing', icon: HeartHandshake },
      { id: 'assets', label: 'Aset & template', icon: Download, count: brandAssets.length },
      { id: 'faqs', label: 'FAQ', icon: MessageSquare, count: faqs.length },
      { id: 'pulse', label: 'Pulse survey', icon: Activity },
      { id: 'visibility', label: 'Visibilitas halaman', icon: Eye }
    ] },
    { title: 'Sistem', items: [
      { id: 'visitors', label: 'Statistik pengunjung', icon: LineChart },
      { id: 'activity', label: 'Log aktivitas', icon: History },
      { id: 'admins', label: 'Kelola admin', icon: ShieldCheck }
    ] }
  ];
  return groups
    .map((g) => ({ ...g, items: g.items.filter((t) => isSuperAdmin || DIVISION_ADMIN_TABS.includes(t.id)) }))
    .filter((g) => g.items.length > 0);
}

function NavList({ onPick }: { onPick?: () => void }) {
  const { activeTab, setActiveTab } = useAdminPortal();
  const groups = useTabGroups();
  return (
    <nav aria-label="Menu admin" className="flex flex-col gap-5">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="m-0 mb-1.5 px-3 text-[0.74rem] font-bold uppercase tracking-[0.08em] text-muted">{g.title}</p>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {g.items.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    data-admin-tab={t.id}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => { setActiveTab(t.id); onPick?.(); }}
                    className={cn(
                      'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl border-0 px-3 text-left [font:inherit] text-[0.92rem] font-semibold',
                      'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy',
                      active ? 'bg-navy text-white' : 'bg-transparent text-ink hover:bg-subtle'
                    )}
                  >
                    <Icon size={17} className={active ? 'text-white' : 'text-muted'} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{t.label}</span>
                    {t.count !== undefined && (
                      <span className={cn('rounded-full px-2 py-0.5 text-[0.74rem] font-bold tabular-nums', active ? 'bg-[#00000040] text-white' : 'bg-subtle text-muted')}>{t.count}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Sidebar on desktop; on phones a button that opens the same list in a sheet. */
export default function AdminTabNavigation() {
  const { activeTab } = useAdminPortal();
  const groups = useTabGroups();
  const [open, setOpen] = useState(false);
  const current = groups.flatMap((g) => g.items).find((t) => t.id === activeTab);
  const CurrentIcon = current?.icon || Menu;
  return (
    <>
      <aside className="hidden lg:block">
        <div className="sticky top-24 rounded-[20px] border border-line bg-surface p-3"><NavList /></div>
      </aside>
      <div className="lg:hidden">
        <button type="button" data-admin-menu-toggle onClick={() => setOpen(true)} aria-haspopup="dialog"
          className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl border border-line bg-surface px-4 text-left [font:inherit] font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
          <CurrentIcon size={18} className="text-muted" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{current?.label || 'Menu admin'}</span>
          <span className="inline-flex items-center gap-1.5 text-[0.86rem] text-muted"><Menu size={16} aria-hidden="true" /> Menu</span>
        </button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Menu admin" size="sm">
          <NavList onPick={() => setOpen(false)} />
        </Dialog>
      </div>
    </>
  );
}
