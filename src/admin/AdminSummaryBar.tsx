import { kudosStatusOf } from '../components/kudos/kudosStatus';
import { findMatchingRole, getTenureRoles } from '../utils/memberQuotaUtils';
import { useAdminPortal } from './AdminPortalContext';

export default function AdminSummaryBar() {
  const {
    activeTenure,
    aspirasiList,
    divisions,
    events,
    forms,
    kudosList,
    members,
    roleQuotas,
    submissions,
    tenureRoles,
    tenures
  } = useAdminPortal();

  return (
    <>
      {(() => {
        const activeTenureId = activeTenure?.id || '';
        const scopedMembers = activeTenureId ? members.filter((m: any) => m.tenureId === activeTenureId) : members;
        const scopedEvents = activeTenureId
          ? events.filter((e: any) => e.tenureId === activeTenureId || (!e.tenureId && divisions.find((d: any) => d.id === e.divisionId)?.tenureId === activeTenureId))
          : events;
        const completedEvents = scopedEvents.filter((e: any) => e.status === 'Completed').length;
        const eventPercent = scopedEvents.length > 0 ? Math.round((completedEvents / scopedEvents.length) * 100) : 0;
        const totalRab = scopedEvents.reduce((acc: any, e: any) => acc + Number(e.totalRab || 0), 0);

        const scopedForms = activeTenureId ? forms.filter((f: any) => f.tenureId === activeTenureId) : forms;
        const scopedFormIds = new Set(scopedForms.map((f: any) => f.id));
        const scopedSubs = activeTenureId
          ? submissions.filter((s: any) => s.tenureId === activeTenureId || scopedFormIds.has(s.formId))
          : submissions;
        const acceptedSubs = scopedSubs.filter((s: any) => s.status === 'Accepted').length;
        const pendingSubs = scopedSubs.filter((s: any) => !s.status || s.status === 'Submitted').length;

        const tenureLabel = activeTenure?.code || activeTenure?.title || 'Aktif';

        // Top recipient of kudos
        const recipientCounts: Record<string, any> = {};
        kudosList.forEach((k: any) => {
          const rec = (k.recipient || '').trim();
          if (rec) recipientCounts[rec] = (recipientCounts[rec] || 0) + 1;
        });
        const pendingKudos = kudosList.filter((k: any) => kudosStatusOf(k) === 'pending').length;
        const topKudosRecipient = Object.entries(recipientCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Belum ada';

        // Breakdown personel dinamis berdasarkan role yang ada pada periode/tenure ini
        const currentTenureRoles = (activeTenureId
          ? getTenureRoles(activeTenureId, roleQuotas, tenureRoles)
          : (tenures.length > 0 ? getTenureRoles(tenures[0]?.id, roleQuotas, tenureRoles) : [])
        ).sort((a, b) => (Number(a.level ?? 5) - Number(b.level ?? 5)) || (Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)));

        const roleCounts = [];
        if (currentTenureRoles.length > 0) {
          const accountedMemberIds = new Set();
          currentTenureRoles.forEach(r => {
            const matchedMembers = scopedMembers.filter((m: any) => {
              if (m.roleId && m.roleId === r.id) return true;
              const matched = findMatchingRole(m, currentTenureRoles);
              return matched ? matched.id === r.id : (m.role || '').toLowerCase().trim() === r.name.toLowerCase().trim();
            });
            matchedMembers.forEach((m: any) => accountedMemberIds.add(m.id));
            roleCounts.push({ name: r.name, count: matchedMembers.length });
          });

          const unassigned = scopedMembers.filter((m: any) => !accountedMemberIds.has(m.id));
          if (unassigned.length > 0) {
            roleCounts.push({ name: 'Lainnya', count: unassigned.length });
          }
        } else {
          const dynamicMap: Record<string, any> = {};
          scopedMembers.forEach((m: any) => {
            const rName = (m.role || m.title || 'Personel').trim();
            dynamicMap[rName] = (dynamicMap[rName] || 0) + 1;
          });
          Object.entries(dynamicMap).forEach(([name, count]) => {
            roleCounts.push({ name, count });
          });
        }

        const tiles = [
          { label: `Pengurus (${tenureLabel})`, value: String(scopedMembers.length), unit: 'orang', accent: 'border-t-harmonis',
            detail: roleCounts.length > 0 ? roleCounts.map((rc) => `${rc.count} ${rc.name}`).join(' · ') : 'Belum ada role di periode ini' },
          { label: `Realisasi acara (${tenureLabel})`, value: `${completedEvents}/${scopedEvents.length}`, unit: `${eventPercent}%`, accent: 'border-t-kolaboratif',
            detail: `${scopedEvents.length - completedEvents} acara mendatang / berjalan` },
          { label: `Total RAB (${tenureLabel})`, value: `Rp ${(totalRab / 1000000).toFixed(1)} jt`, unit: '', accent: 'border-t-amanah',
            detail: `Akumulasi ${scopedEvents.length} acara periode ${tenureLabel}` },
          { label: `Data respon (${tenureLabel})`, value: String(scopedSubs.length), unit: 'respon', accent: 'border-t-adaptif',
            detail: `${acceptedSubs} diterima · ${pendingSubs} perlu ditinjau` },
          { label: 'Kudos & aspirasi', value: `${kudosList.length} · ${aspirasiList.length}`, unit: 'kudos · ide', accent: 'border-t-loyal',
            detail: pendingKudos ? `${pendingKudos} menunggu tinjauan · Terbanyak: ${topKudosRecipient}` : `Terbanyak: ${topKudosRecipient}` }
        ];
        const tileList = (
          <>
            {tiles.map((t, i) => (
              <div key={t.label} className={`flex min-w-0 flex-col gap-1 rounded-[20px] border border-line border-t-4 bg-surface p-4 ${t.accent} ${i === 0 ? 'col-span-2 md:col-span-1' : ''}`}>
                <p className="m-0 text-[0.74rem] font-bold uppercase tracking-[0.06em] text-muted">{t.label}</p>
                <p className="m-0 text-[1.45rem] font-extrabold leading-tight tabular-nums text-ink">
                  {t.value}{t.unit && <span className="ml-1 text-[0.82rem] font-semibold text-muted">{t.unit}</span>}
                </p>
                <p className="m-0 line-clamp-3 text-[0.8rem] leading-snug text-muted" title={t.detail}>{t.detail}</p>
              </div>
            ))}
          </>
        );
        return (
          <>
            {/* Desktop: always visible. Phones and tablets: folded so each tab's content starts near the top (as in Bapekkris). */}
            <section aria-label={`Ringkasan periode ${tenureLabel}`} className="hidden grid-cols-3 gap-3 lg:grid xl:grid-cols-5">{tileList}</section>
            <details data-admin-summary-fold className="group rounded-[20px] border border-line bg-surface lg:hidden">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[0.92rem] font-extrabold text-ink [&::-webkit-details-marker]:hidden">
                <span>Ringkasan periode {tenureLabel}</span>
                <span className="text-[0.82rem] font-bold text-navy-ink group-open:hidden">Tampilkan</span>
                <span className="hidden text-[0.82rem] font-bold text-navy-ink group-open:inline">Sembunyikan</span>
              </summary>
              <div className="grid grid-cols-2 gap-3 border-t border-line p-3 md:grid-cols-3">{tileList}</div>
            </details>
          </>
        );
      })()}
    </>
  );
}
