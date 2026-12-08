import { safeImageSrc } from '../../utils/urlUtils';
import { Download, Edit2, MessageCircle, Plus, Trash2, Upload, UserRound } from 'lucide-react';
import { LEVEL_OPTIONS, findMatchingRole, getCategoryFromLevel, getTenureRoles } from '../../utils/memberQuotaUtils';
import { formatLastUpdatedWib } from '../../utils/dateUtils';
import { formatWaPhone } from '../adminShared';
import { Button, Notice, Pagination } from '../../ui';
import { useAdminPortal } from '../AdminPortalContext';
import {
  AdminEmpty, AdminField, AdminFilePick, AdminFormBox, AdminListHeader, AdminPanel, AdminSearch, AdminSelect, RowAction, StatusChip, fieldProps
} from '../AdminUi';

const PER_PAGE = 12;

const matchesRole = (m: any, role: any) => {
  if (m.roleId && m.roleId === role.id) return true;
  const mRole = String(m.role || '').toLowerCase().trim();
  const rName = role.name.toLowerCase().trim();
  return mRole === rName || (role.requiresDivision && mRole.startsWith(rName));
};

export default function MembersTab() {
  const {
    activeTab, activeTenure, adminMemCatFilter, adminMemDivFilter, adminMemPage, adminMemSearch, adminMemTenureFilter, clearFieldError, divisions,
    formErrors, handleCreateMember, handleDeleteMemberClick, handleMemberPhotoUpload, memDivisionId, memImage, memMotto, memName, memRole, memRoleId,
    memTenureId, memWhatsapp, members, roleQuotas, setAdminMemCatFilter, setAdminMemDivFilter, setAdminMemPage, setAdminMemSearch, setAdminMemTenureFilter,
    setEditingItem, setMemCategory, setMemDivisionId, setMemImage, setMemMotto, setMemName, setMemRole, setMemRoleId, setMemTenureId, setMemWhatsapp,
    setPendingMemberPhoto, showToast, tenureRoles, tenures
  } = useAdminPortal();
  if (activeTab !== 'members') return null;

  const err = (k: string) => formErrors?.[k] || null;

  // --- Form: roles, division and quota of the chosen tenure ---
  const currentTenureId = memTenureId || activeTenure?.id || '';
  const availableRoles = getTenureRoles(currentTenureId, roleQuotas, tenureRoles);
  const currentRoleObj = availableRoles.find((r: any) => r.id === memRoleId) ||
    availableRoles.find((r: any) => r.name.toLowerCase() === (memRole || '').toLowerCase()) || null;
  const needsDivision = Boolean(currentRoleObj?.requiresDivision);
  const divisionsForTenure = divisions.filter((d: any) => d.tenureId === currentTenureId);
  const tenureObj = tenures.find((t: any) => t.id === currentTenureId);
  const tenureMembers = members.filter((m: any) => !currentTenureId || m.tenureId === currentTenureId);

  const pickRole = (rId: string) => {
    const rObj: any = availableRoles.find((r: any) => r.id === rId);
    if (rObj) {
      setMemRoleId(rObj.id);
      setMemRole(rObj.name);
      setMemCategory(getCategoryFromLevel(rObj.level));
      if (!rObj.requiresDivision) setMemDivisionId('');
    } else {
      setMemRoleId('');
      setMemRole('');
    }
    clearFieldError('memRole');
    clearFieldError('memDivisionId');
  };

  // --- List filters ---
  const memberFilterRoles = (adminMemTenureFilter === 'all'
    ? tenures.flatMap((t: any) => getTenureRoles(t.id, roleQuotas, tenureRoles))
    : getTenureRoles(adminMemTenureFilter, roleQuotas, tenureRoles)
  ).sort((a: any, b: any) => a.level - b.level || a.sortOrder - b.sortOrder);
  const filtered = members.filter((m: any) => {
    const q = adminMemSearch.trim().toLowerCase();
    const matchesSearch = !q || [m.name, m.role, m.title, m.whatsapp].some((v) => String(v || '').toLowerCase().includes(q));
    const matchesTenure = adminMemTenureFilter === 'all' || m.tenureId === adminMemTenureFilter;
    const matchesCat = adminMemCatFilter === 'all' || (() => {
      const targetRole: any = memberFilterRoles.find((r: any) => r.id === adminMemCatFilter);
      if (!targetRole) return m.roleId === adminMemCatFilter || m.category === adminMemCatFilter;
      if (m.tenureId && targetRole.tenureId && m.tenureId !== targetRole.tenureId) return false;
      if (m.roleId && m.roleId === targetRole.id) return true;
      const matched: any = findMatchingRole(m, getTenureRoles(m.tenureId, roleQuotas, tenureRoles));
      return matched ? matched.id === targetRole.id : (m.role || '').toLowerCase().trim() === targetRole.name.toLowerCase().trim();
    })();
    const matchesDiv = adminMemDivFilter === 'all' || m.divisionId === adminMemDivFilter;
    return matchesSearch && matchesTenure && matchesCat && matchesDiv;
  });
  const totalPages = Math.ceil(filtered.length / PER_PAGE) || 1;
  const page = Math.min(Math.max(1, adminMemPage), totalPages);
  const items = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const yearOf = (tenureId: string) => {
    const t = tenures.find((x: any) => x.id === tenureId);
    return adminMemTenureFilter === 'all' && t ? ` (${t.code || t.title})` : '';
  };
  const roleLine = (m: any) => {
    const roleObj: any = findMatchingRole(m, tenureRoles);
    const roleName = roleObj?.name || m.role || 'Anggota';
    const divObj = (divisions || []).find((d: any) => d.id === m.divisionId);
    return divObj && !roleName.toLowerCase().includes(divObj.name.toLowerCase()) ? `${roleName} · ${divObj.name}` : roleName;
  };

  // Exports the members matching the current filters (WhatsApp included: admins only)
  const exportCsv = () => {
    const q = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header = ['Nama', 'Jabatan', 'Divisi', 'Periode', 'WhatsApp', 'Motto', 'Tanggung jawab'].map(q).join(',');
    const rows = filtered.map((m: any) => [
      m.name,
      (findMatchingRole(m, tenureRoles) as any)?.name || m.role || '',
      divisions.find((d: any) => d.id === m.divisionId)?.name || '',
      tenures.find((t: any) => t.id === m.tenureId)?.code || '',
      m.whatsapp || '',
      m.motto || '',
      Array.isArray(m.responsibilities) ? m.responsibilities.join('; ') : (m.responsibilities || '')
    ].map(q).join(','));
    const url = URL.createObjectURL(new Blob(['\uFEFF' + [header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `daftar_pengurus_cnt_it_apd_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Berhasil mengunduh ${filtered.length} data pengurus.`);
  };

  return (
    <AdminPanel id="admin-members" title={`Pengurus & anggota (${members.length})`}
      description="Pembina, pimpinan, pimpro, dan anggota divisi pada bagan organisasi. Jabatan dan divisi mengikuti periode yang dipilih, dan kuota jabatan dicek saat menyimpan."
      actions={filtered.length > 0 && <Button size="sm" variant="secondary" onClick={exportCsv} icon={<Download size={15} aria-hidden="true" />}>Ekspor CSV</Button>}>
      <AdminFormBox title="Tambah pengurus" onSubmit={handleCreateMember}>
        <div className="grid gap-4 md:grid-cols-2">
          <AdminField id="admin-mem-name" label="Nama lengkap" required error={err('memName')}>
            <input {...fieldProps('admin-mem-name', err('memName'))} type="text" value={memName} placeholder="Mis. Raden Bagus Prakoso" autoComplete="off"
              onChange={(e) => { setMemName(e.target.value); clearFieldError('memName'); }} />
          </AdminField>
          <AdminField id="admin-mem-wa" label="Nomor WhatsApp" hint="Opsional; hanya terlihat oleh admin">
            <input {...fieldProps('admin-mem-wa')} type="tel" inputMode="tel" value={memWhatsapp} placeholder="Mis. 08123456789" autoComplete="off"
              onChange={(e) => setMemWhatsapp(e.target.value)} />
          </AdminField>
          <AdminField id="admin-mem-tenure" label="Periode kepengurusan" required>
            <select {...fieldProps('admin-mem-tenure', null, 'cursor-pointer')} value={currentTenureId}
              onChange={(e) => { setMemTenureId(e.target.value); setMemDivisionId(''); clearFieldError('memDivisionId'); }}>
              {tenures.map((t: any) => <option key={t.id} value={t.id}>{t.title || t.code} ({t.code})</option>)}
            </select>
          </AdminField>
          <AdminField id="admin-mem-role" label="Jabatan" required error={err('memRole')}>
            <select {...fieldProps('admin-mem-role', err('memRole'), 'cursor-pointer')} value={currentRoleObj?.id || ''} onChange={(e) => pickRole(e.target.value)}
              disabled={availableRoles.length === 0}>
              {availableRoles.length === 0 ? <option value="">Belum ada jabatan di periode ini</option> : <>
                <option value="">Pilih jabatan…</option>
                {availableRoles.map((r: any) => {
                  const levelInfo = LEVEL_OPTIONS.find((l) => l.level === r.level);
                  return (
                    <option key={r.id} value={r.id}>
                      {r.name} ({levelInfo?.shortLabel || `Level ${r.level}`} · {r.max > 0 ? `maks ${r.max}` : 'tanpa batas'}{r.requiresDivision ? ' · per divisi' : ''})
                    </option>
                  );
                })}
              </>}
            </select>
          </AdminField>
          {needsDivision && (
            <AdminField id="admin-mem-division" label="Divisi penugasan" required error={err('memDivisionId')} hint={`Wajib untuk jabatan “${currentRoleObj?.name}”`}>
              <select {...fieldProps('admin-mem-division', err('memDivisionId'), 'cursor-pointer')} value={memDivisionId} disabled={divisionsForTenure.length === 0}
                onChange={(e) => { setMemDivisionId(e.target.value); clearFieldError('memDivisionId'); }}>
                {divisionsForTenure.length === 0 ? <option value="">Belum ada divisi di periode ini</option> : <>
                  <option value="">Pilih divisi…</option>
                  {divisionsForTenure.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </>}
              </select>
            </AdminField>
          )}
        </div>

        {availableRoles.length === 0 && (
          <Notice tone="warning" title="Jabatan masih kosong">Buat jabatan untuk periode ini terlebih dahulu di tab <strong>Jabatan &amp; kuota</strong>.</Notice>
        )}
        {needsDivision && divisionsForTenure.length === 0 && (
          <Notice tone="warning" title="Divisi masih kosong">Buat divisi untuk periode ini terlebih dahulu di tab <strong>Divisi</strong>.</Notice>
        )}

        {availableRoles.length > 0 && (
          <section aria-labelledby="admin-mem-quota-title" className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3 sm:p-4">
            <h4 id="admin-mem-quota-title" className="m-0 text-[0.9rem] font-extrabold text-ink">
              Kuota jabatan · {tenureObj?.title || tenureObj?.code || 'periode ini'} <span className="font-semibold text-muted">({tenureMembers.length} orang terdaftar)</span>
            </h4>
            <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Kuota per jabatan">
              {availableRoles.map((role: any) => {
                const matched = tenureMembers.filter((m: any) => matchesRole(m, role));
                const count = matched.length;
                const isFull = role.max > 0 && count >= role.max;
                return (
                  <li key={role.id} title={matched.length ? `Terisi oleh: ${matched.map((m: any) => m.name).join(', ')}` : undefined}>
                    <StatusChip tone={isFull ? 'gold' : 'neutral'}>{role.name}: {count}{role.max > 0 ? `/${role.max}` : ''}{isFull ? ' · penuh' : ''}</StatusChip>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <AdminField id="admin-mem-motto" label="Motto / pesan semangat">
          <input {...fieldProps('admin-mem-motto')} type="text" value={memMotto} placeholder="Mis. Siap berkontribusi aktif memajukan budaya kolaborasi IT APD"
            onChange={(e) => setMemMotto(e.target.value)} />
        </AdminField>
        <AdminField id="admin-mem-image" label="Foto profil" hint="Opsional; unggah berkas atau tempel URL gambar" error={err('memImage')}>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {safeImageSrc(memImage) && <img src={safeImageSrc(memImage)} alt="" className="size-11 shrink-0 rounded-full border-2 border-gold object-cover" />}
            <AdminFilePick label="Pilih foto" icon={<Upload size={15} aria-hidden="true" />} accept="image/*" onChange={(e) => handleMemberPhotoUpload(e, false)} />
            <input {...fieldProps('admin-mem-image', err('memImage'))} type="text" value={memImage} placeholder="Atau tempel URL foto (https://…)"
              onChange={(e) => { setMemImage(e.target.value); clearFieldError('memImage'); }} />
            {memImage && (
              <Button size="sm" variant="ghost" onClick={() => { setMemImage(''); setPendingMemberPhoto(null); clearFieldError('memImage'); }}>Hapus foto</Button>
            )}
          </div>
        </AdminField>
        <Button type="submit" variant="gold" className="self-end" icon={<Plus size={16} aria-hidden="true" />}>Simpan pengurus</Button>
      </AdminFormBox>

      <div className="flex flex-col gap-4">
        <AdminListHeader title={`Personel (${filtered.length} dari ${members.length})`}>
          <AdminSearch id="admin-mem-search" label="Cari personel" value={adminMemSearch} placeholder="Cari nama atau jabatan"
            onChange={(v) => { setAdminMemSearch(v); setAdminMemPage(1); }} />
          <AdminSelect id="admin-mem-tenure-filter" label="Saring periode" value={adminMemTenureFilter}
            onChange={(v) => { setAdminMemTenureFilter(v); setAdminMemCatFilter('all'); setAdminMemDivFilter('all'); setAdminMemPage(1); }}>
            <option value="all">Semua periode</option>
            {tenures.map((t: any) => <option key={t.id} value={t.id}>Periode {t.code || t.title}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-mem-role-filter" label="Saring jabatan" value={adminMemCatFilter} onChange={(v) => { setAdminMemCatFilter(v); setAdminMemPage(1); }}>
            <option value="all">Semua jabatan</option>
            {memberFilterRoles.map((r: any) => <option key={r.id} value={r.id}>{r.name}{yearOf(r.tenureId)}</option>)}
          </AdminSelect>
          <AdminSelect id="admin-mem-div-filter" label="Saring divisi" value={adminMemDivFilter} onChange={(v) => { setAdminMemDivFilter(v); setAdminMemPage(1); }}>
            <option value="all">Semua divisi</option>
            {(adminMemTenureFilter === 'all' ? divisions : divisions.filter((d: any) => d.tenureId === adminMemTenureFilter))
              .map((d: any) => <option key={d.id} value={d.id}>{d.name}{yearOf(d.tenureId)}</option>)}
          </AdminSelect>
        </AdminListHeader>
        {filtered.length === 0 ? <AdminEmpty>Tidak ada personel yang cocok dengan pencarian atau filter.</AdminEmpty> : (
          <ul aria-label="Daftar personel" className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 xl:grid-cols-3">
            {items.map((m: any) => (
              <li key={m.id} className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-subtle bg-cover bg-center text-muted"
                    style={m.image ? { backgroundImage: `url("${String(m.image).replace(/"/g, '%22')}")` } : undefined}>
                    {!m.image && <UserRound size={20} />}
                  </span>
                  <div className="min-w-0">
                    <h4 className="m-0 truncate text-[0.96rem] font-extrabold text-ink">{m.name}</h4>
                    <p className="m-0 truncate text-[0.84rem] text-muted">{roleLine(m)}</p>
                  </div>
                </div>
                {m.updatedAt && <p className="m-0 text-[0.78rem] text-dim">{formatLastUpdatedWib(m.updatedAt)}</p>}
                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  {m.whatsapp ? (
                    <a href={`https://wa.me/${formatWaPhone(m.whatsapp)}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${m.name}`}
                      className="inline-flex items-center gap-1.5 text-[0.84rem] font-bold text-navy-ink no-underline hover:underline">
                      <MessageCircle size={14} aria-hidden="true" /> WhatsApp
                    </a>
                  ) : <span className="text-[0.82rem] text-dim">Tanpa WhatsApp</span>}
                  <span className="flex gap-1.5">
                    <RowAction icon={<Edit2 size={14} aria-hidden="true" />} label={`Edit personel: ${m.name}`}
                      onClick={() => setEditingItem({ type: 'member', item: { ...m, rawResponsibilities: Array.isArray(m.responsibilities) ? m.responsibilities.join('\n') : (m.responsibilities || '') } })}>Edit</RowAction>
                    <RowAction danger icon={<Trash2 size={14} aria-hidden="true" />} label={`Hapus personel: ${m.name}`} onClick={() => handleDeleteMemberClick(m)}>Hapus</RowAction>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={page} total={totalPages} count={filtered.length} perPage={PER_PAGE} noun="personel" label="Halaman personel" onChange={setAdminMemPage} />
      </div>
    </AdminPanel>
  );
}
