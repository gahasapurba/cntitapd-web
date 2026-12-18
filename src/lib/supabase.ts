import { DEFAULT_CORE_VALUE } from '../utils/coreValues';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { compressImage } from '../utils/imageCompress';
import { THUMB_MARK, storagePathsWithThumb } from '../utils/galleryThumb';
export { galleryThumbUrl } from '../utils/galleryThumb';
import { formatWibEventRange, toDatetimeLocalSecondsValue, toDatetimeLocalValue } from '../utils/dateUtils';
import { getCategoryFromLevel } from '../utils/memberQuotaUtils';
import type { Database, Json, Tables } from '../types/database';

const supabaseUrl: string = import.meta.env?.VITE_SUPABASE_URL || 'https://xarcxbfgeoetyhpqsick.supabase.co';
const supabaseAnonKey: string =
  import.meta.env?.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhhcmN4YmZnZW9ldHlocHFzaWNrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM2MTM1MjMsImV4cCI6MjEwOTE4OTUyM30.xQzKu3bL9Pzp3OeL6s2s9sEtTBQukr1y0XQSf21bzWI';

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);

/**
 * Untyped view of the same client, used only where the table name is chosen at runtime
 * (generic row writes). Typed access should go through `supabase`.
 */
const dynamicDb = supabase as unknown as SupabaseClient;

/**
 * Item shape held in web state (camelCase). Components are still JavaScript, so this stays
 * loose until the state itself is typed (TanStack Query step).
 */
export type AppItem = Record<string, any>;

type DbFunctions = Database['public']['Functions'];

const LOCAL_PREFIX = 'cnt_it_apd_v2_';

export function loadLocalCache<T>(key: string, fallbackValue: T): T {
  try {
    const raw = localStorage.getItem(LOCAL_PREFIX + key);
    if (raw !== null && raw !== undefined) {
      return JSON.parse(raw);
    }
  } catch (e) {
    // ignore storage errors
  }
  return fallbackValue;
}

export function saveLocalCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify(value));
  } catch (e) {
    // ignore quota errors
  }
}

// ============================================================================
// ROW MAPPERS: Web State (camelCase) <-> Dedicated Supabase Tables (snake_case)
// Kolom mengikuti skema produksi (lihat supabase_schema.sql).
// ============================================================================

const TABLE_MAP = {
  tenures: 'tenures',
  divisions: 'divisions',
  departments: 'departments',
  members: 'members',
  events: 'events',
  galleries: 'galleries',
  kudosList: 'kudos',
  aspirasiList: 'aspirasi',
  forms: 'forms',
  submissions: 'submissions',
  brandAssets: 'brand_assets',
  eventRsvps: 'event_rsvps',
  faqs: 'faqs',
  tenureRoles: 'tenure_roles',
  luckyDraws: 'lucky_draws'
} as const satisfies Record<string, keyof Database['public']['Tables']>;

export type TableKey = keyof typeof TABLE_MAP;
type TableName<K extends TableKey> = (typeof TABLE_MAP)[K];

/**
 * Database row as returned by Supabase. The intersection keeps the generated column types while
 * tolerating the fallbacks for retired column names that some mappers still read.
 */
type DbRow<K extends TableKey> = Tables<TableName<K>> & Record<string, any>;

interface LuckyDrawDetails {
  winnerName?: string;
  winnerIdentifier?: string;
  winnerDepartment?: string;
  drawNumber?: number;
  source?: string;
  drawnFieldLabel?: string;
  drawnFieldValue?: string;
}

interface RowMapper<K extends TableKey> {
  toDb: (item: AppItem, idx?: number) => Record<string, unknown>;
  fromDb: (row: DbRow<K>) => AppItem;
}

export const rowMappers: { [K in TableKey]: RowMapper<K> } = {
  tenures: {
    toDb: (item: AppItem, idx = 0) => ({
      id: String(item.id),
      code: item.code || '',
      title: item.title || '',
      theme_tagline: item.themeTagline || '',
      hero_headline: item.heroHeadline || '',
      hero_highlight: item.heroHighlight || '',
      visi: item.visi || '',
      misi: Array.isArray(item.misi) ? item.misi : [],
      is_active: Boolean(item.isActive),
      sort_order: Number(item.sortOrder ?? idx)
    }),
    fromDb: (row: DbRow<'tenures'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      code: row.code,
      title: row.title,
      themeTagline: row.theme_tagline,
      heroHeadline: row.hero_headline,
      heroHighlight: row.hero_highlight,
      visi: row.visi,
      misi: Array.isArray(row.misi) && row.misi.length > 0 ? row.misi : undefined,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  divisions: {
    toDb: (item: AppItem, idx = 0) => {
      const row: Record<string, unknown> = {
        id: String(item.id),
        tenure_id: item.tenureId || null,
        name: item.name || '',
        color: item.color || '#0284c7',
        motto: item.motto || '',
        description: item.description || '',
        focus_areas: Array.isArray(item.focusAreas) ? item.focusAreas : [],
        is_recruiting: Boolean(item.isRecruiting),
        sort_order: Number(item.sortOrder ?? idx)
      };
      return row;
    },
    fromDb: (row: DbRow<'divisions'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      tenureId: row.tenure_id,
      name: row.name,
      slug: row.slug || (row.name ? row.name.toLowerCase().replace(/\s+/g, '-') : ''),
      memberId: row.member_id || null,
      leadName: row.lead_name || '',
      color: row.color || '#0284c7',
      motto: row.motto,
      description: row.description,
      focusAreas: Array.isArray(row.focus_areas) ? row.focus_areas : [],
      isRecruiting: Boolean(row.is_recruiting),
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  tenureRoles: {
    toDb: (item: AppItem, idx = 0) => ({
      id: String(item.id),
      tenure_id: item.tenureId || 'tenure-2027',
      name: item.name || '',
      level: Number(item.level ?? 5),
      max_quota: Number(item.maxQuota ?? item.max ?? 0),
      requires_division: Boolean(item.requiresDivision),
      sort_order: Number(item.sortOrder ?? idx)
    }),
    fromDb: (row: DbRow<'tenureRoles'>) => ({
      id: row.id,
      tenureId: row.tenure_id || '',
      name: row.name || '',
      level: Number(row.level ?? 5),
      max: Number(row.max_quota ?? 0),
      maxQuota: Number(row.max_quota ?? 0),
      requiresDivision: Boolean(row.requires_division),
      sortOrder: row.sort_order ?? 0,
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  departments: {
    toDb: (item: AppItem, idx = 0) => ({
      id: String(item.id),
      name: item.name || '',
      code: item.code || '',
      description: item.description || '',
      sort_order: Number(item.sortOrder ?? idx)
    }),
    fromDb: (row: DbRow<'departments'>) => ({
      id: row.id,
      name: row.name || '',
      code: row.code || '',
      description: row.description || '',
      sortOrder: row.sort_order ?? 0,
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  members: {
    toDb: (item: AppItem, idx = 0) => {
      const row: Record<string, unknown> = {
        id: String(item.id),
        tenure_id: item.tenureId || null,
        division_id: item.divisionId || null,
        name: item.name || '',
        image: item.image || '',
        whatsapp: item.whatsapp || '',
        motto: item.motto || '',
        responsibilities: Array.isArray(item.responsibilities) ? item.responsibilities : [],
        sort_order: Number(item.sortOrder ?? idx)
      };
      row.role_id = item.roleId || null;
      return row;
    },
    fromDb: (row: DbRow<'members'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      tenureId: row.tenure_id,
      divisionId: row.division_id || undefined,
      roleId: row.role_id || '',
      category: row.category || '',
      name: row.name,
      role: row.role || '',
      title: row.title || '',
      image: row.image || '',
      whatsapp: row.whatsapp || '',
      motto: row.motto || '',
      responsibilities: Array.isArray(row.responsibilities) ? row.responsibilities : [],
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  events: {
    toDb: (item: AppItem, idx = 0) => {
      const catVal = item.kategori || item.category || item.badge || '';
      const pesertaVal = item.peserta || item.kpi || '';
      const row: Record<string, unknown> = {
        id: String(item.id),
        tenure_id: item.tenureId || null,
        division_id: item.divisionId || null,
        title: item.title || '',
        start_date: item.startDate ? toDatetimeLocalValue(item.startDate) : '',
        end_date: item.endDate ? toDatetimeLocalValue(item.endDate) : '',
        location: item.location || '',
        description: item.description || '',
        total_rab: Number(item.totalRab || 0),
        status: item.status || 'Upcoming',
        sort_order: Number(item.sortOrder ?? idx)
      };
      row.is_limited = Boolean(item.isLimited);
      row.max_quota = Number(item.maxQuota || item.quota || 0);
      row.is_public = Boolean(item.isPublic);
      row.category = catVal;
      row.peserta = pesertaVal;
      row.attendance_target = Math.floor(Number(item.attendanceTarget)) > 0 ? Math.floor(Number(item.attendanceTarget)) : null;
      row.certificate_enabled = Boolean(item.certificateEnabled);
      row.certificate_signer_name = item.certificateSignerName || '';
      row.certificate_signer_title = item.certificateSignerTitle || '';
      row.certificate_with_signature = item.certificateWithSignature !== false;
      row.certificate_signature_url = item.certificateSignatureUrl || '';
      return row;
    },
    fromDb: (row: DbRow<'events'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      tenureId: row.tenure_id,
      divisionId: row.division_id,
      divisionName: row.division_name,
      title: row.title,
      date: row.date || formatWibEventRange(row.start_date, row.end_date),
      startDate: row.start_date ? toDatetimeLocalValue(row.start_date) : '',
      endDate: row.end_date ? toDatetimeLocalValue(row.end_date) : '',
      isLimited: Boolean(row.is_limited),
      maxQuota: Number(row.max_quota || row.quota || 0),
      isPublic: Boolean(row.is_public),
      kategori: row.kategori || row.category || row.badge || '',
      category: row.kategori || row.category || row.badge || '',
      badge: row.kategori || row.category || row.badge || '',
      location: row.location || '',
      peserta: row.peserta || row.kpi || '',
      kpi: row.peserta || row.kpi || '',
      description: row.description,
      totalRab: Number(row.total_rab || 0),
      status: row.status || 'Upcoming',
      attendanceTarget: row.attendance_target ?? null,
      certificateEnabled: Boolean(row.certificate_enabled),
      certificateSignerName: row.certificate_signer_name || '',
      certificateSignerTitle: row.certificate_signer_title || '',
      certificateWithSignature: row.certificate_with_signature !== false,
      certificateSignatureUrl: row.certificate_signature_url || '',
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  galleries: {
    toDb: (item: AppItem, idx = 0) => {
      const row: Record<string, unknown> = {
        id: String(item.id),
        tenure_id: item.tenureId || null,
        title: item.title || '',
        date: item.date || '',
        description: item.description || '',
        photos: Array.isArray(item.photos) ? item.photos : [],
        doc_links: Array.isArray(item.docLinks) ? item.docLinks : [],
        sort_order: Number(item.sortOrder ?? idx)
      };
      row.division_id = item.divisionId || null;
      row.event_id = item.eventId || null;
      return row;
    },
    fromDb: (row: DbRow<'galleries'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      tenureId: row.tenure_id,
      divisionId: row.division_id || undefined,
      eventId: row.event_id || undefined,
      title: row.title,
      date: row.date,
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null,
      division: row.division || undefined,
      divisionName: row.division || undefined,
      description: row.description,
      photos: Array.isArray(row.photos) ? row.photos : [],
      docLinks: Array.isArray(row.doc_links) ? row.doc_links : []
    })
  },

  kudosList: {
    toDb: (item: AppItem) => ({
      id: String(item.id),
      sender: item.sender || 'Anonim',
      recipient: item.recipient || '',
      category: item.category || DEFAULT_CORE_VALUE,
      message: item.message || '',
      likes: Number(item.likes ?? 1),
      created_at: item.createdAt || item.created_at || new Date().toISOString(),
      status: item.status || 'published',
      moderated_at: item.moderatedAt || null
    }),
    fromDb: (row: DbRow<'kudosList'>) => ({
      id: row.id,
      sender: row.sender,
      recipient: row.recipient,
      category: row.category || DEFAULT_CORE_VALUE,
      message: row.message,
      likes: Number(row.likes ?? 1),
      status: row.status || 'published',
      moderatedAt: row.moderated_at || null,
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  aspirasiList: {
    toDb: (item: AppItem) => ({
      id: String(item.id),
      sender: item.sender || 'Anonim',
      title: item.title || item.description || '',
      category: item.category || 'Kegiatan & Event',
      description: item.description || item.title || '',
      created_at: item.createdAt || new Date().toISOString(),
      status: item.status || 'Menunggu Review',
      admin_reply: item.adminReply || '',
      is_public: item.isPublic !== false
    }),
    fromDb: (row: DbRow<'aspirasiList'>) => ({
      id: row.id,
      sender: row.sender || 'Anonim',
      title: row.title || row.description || '',
      category: row.category || 'Kegiatan & Event',
      description: row.description || row.title || '',
      submittedAt: row.created_at || row.submitted_at || '',
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null,
      status: row.status || 'Menunggu Review',
      adminReply: row.admin_reply || '',
      isPublic: row.is_public !== false
    })
  },

  forms: {
    toDb: (item: AppItem, idx = 0) => {
      const rawFields = Array.isArray(item.fields) ? [...item.fields] : [];
      const showAnnouncementVal = item.showAnnouncement === true;
      const isLimitedVal = item.isLimited === true;
      const maxQuotaVal = Math.max(0, parseInt(item.maxQuota, 10) || 0);
      const isEventConnectedVal = item.isEventConnected === true;
      const eventIdVal = String(item.eventId || item.event_id || '');
      const isLuckyDrawVal = item.isLuckyDraw === true;

      // Persist requiresTracking, tenureId, showAnnouncement, isLimited, maxQuota, isEventConnected, eventId & isLuckyDraw inside fields[0] as resilient fallback if database column does not exist yet
      if (rawFields.length > 0) {
        rawFields[0] = {
          ...rawFields[0],
          _requiresTracking: item.requiresTracking !== false,
          _tenureId: item.tenureId || item.tenure_id || '',
          _showAnnouncement: showAnnouncementVal,
          _isShowAccepted: showAnnouncementVal,
          _isLimited: isLimitedVal,
          _maxQuota: maxQuotaVal,
          _isEventConnected: isEventConnectedVal,
          _eventId: eventIdVal,
          _isLuckyDraw: isLuckyDrawVal,
          _notes: item.notes || ''
        };
      }

      const row: Record<string, unknown> = {
        id: String(item.id),
        title: item.title || '',
        subtitle: item.subtitle || '',
        category: item.category || 'Kegiatan & Event',
        // Kolom TIMESTAMPTZ menyimpan digit jam WIB apa adanya (lihat form_deadline_wib di migration)
        deadline: item.deadline ? toDatetimeLocalSecondsValue(item.deadline) : null,
        is_open: item.isOpen !== false,
        fields: rawFields,
        sort_order: Number(item.sortOrder ?? idx)
      };
      row.requires_tracking = item.requiresTracking !== false;
      row.tenure_id = item.tenureId || item.tenure_id || null;
      row.is_show_accepted = showAnnouncementVal;
      row.is_limited = isLimitedVal;
      row.max_quota = maxQuotaVal;
      row.is_event_connected = isEventConnectedVal;
      row.event_id = eventIdVal || null;
      row.is_lucky_draw = isLuckyDrawVal;
      // Event-day submissions are checked in by submit_form (only meaningful for event-connected forms)
      row.auto_check_in = isEventConnectedVal && item.autoCheckIn === true;
      row.auto_check_in_anytime = row.auto_check_in === true && item.autoCheckInAnytime === true;
      row.notes = item.notes !== undefined && item.notes !== null ? item.notes : null;
      return row;
    },
    fromDb: (row: DbRow<'forms'>) => {
      const rawFields = (Array.isArray(row.fields) ? row.fields : []) as AppItem[];
      let isTracking = true;
      if (row.requires_tracking !== undefined && row.requires_tracking !== null) {
        isTracking = row.requires_tracking !== false;
      } else if (rawFields.length > 0 && rawFields[0]?._requiresTracking !== undefined) {
        isTracking = rawFields[0]._requiresTracking !== false;
      }

      let showAnnouncement = false;
      if (row.is_show_accepted !== undefined && row.is_show_accepted !== null) {
        showAnnouncement = row.is_show_accepted === true;
      } else if (row.show_announcement !== undefined && row.show_announcement !== null) {
        showAnnouncement = row.show_announcement === true;
      } else if (rawFields.length > 0 && (rawFields[0]?._showAnnouncement !== undefined || rawFields[0]?._isShowAccepted !== undefined)) {
        showAnnouncement = (rawFields[0]._showAnnouncement === true || rawFields[0]._isShowAccepted === true);
      }

      let isLimited = false;
      if (row.is_limited !== undefined && row.is_limited !== null) {
        isLimited = row.is_limited === true;
      } else if (rawFields.length > 0 && rawFields[0]?._isLimited !== undefined) {
        isLimited = rawFields[0]._isLimited === true;
      }

      let maxQuota = 0;
      if (row.max_quota !== undefined && row.max_quota !== null) {
        maxQuota = Math.max(0, parseInt(String(row.max_quota), 10) || 0);
      } else if (rawFields.length > 0 && rawFields[0]?._maxQuota !== undefined) {
        maxQuota = Math.max(0, parseInt(rawFields[0]._maxQuota, 10) || 0);
      }

      let isEventConnected = false;
      if (row.is_event_connected !== undefined && row.is_event_connected !== null) {
        isEventConnected = row.is_event_connected === true;
      } else if (rawFields.length > 0 && rawFields[0]?._isEventConnected !== undefined) {
        isEventConnected = rawFields[0]._isEventConnected === true;
      }

      let eventId = '';
      if (row.event_id !== undefined && row.event_id !== null) {
        eventId = String(row.event_id);
      } else if (rawFields.length > 0 && rawFields[0]?._eventId) {
        eventId = String(rawFields[0]._eventId);
      }

      let isLuckyDraw = false;
      if (row.is_lucky_draw !== undefined && row.is_lucky_draw !== null) {
        isLuckyDraw = row.is_lucky_draw === true;
      } else if (rawFields.length > 0 && rawFields[0]?._isLuckyDraw !== undefined) {
        isLuckyDraw = rawFields[0]._isLuckyDraw === true;
      }

      const tenureIdVal = row.tenure_id || (rawFields.length > 0 && rawFields[0]?._tenureId) || '';

      let notesVal = '';
      if (row.notes !== undefined && row.notes !== null) {
        notesVal = row.notes;
      } else if (rawFields.length > 0 && rawFields[0]?._notes !== undefined && rawFields[0]?._notes !== null) {
        notesVal = rawFields[0]._notes;
      }

      return {
        id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
        title: row.title,
        subtitle: row.subtitle || row.description || '',
        category: row.category,
        deadline: row.deadline ? toDatetimeLocalSecondsValue(row.deadline) : '',
        isOpen: row.is_open !== false,
        requiresTracking: isTracking,
        showAnnouncement: showAnnouncement,
        isLimited: isLimited,
        maxQuota: maxQuota,
        isEventConnected: isEventConnected,
        eventId: eventId,
        isLuckyDraw: isLuckyDraw,
        autoCheckIn: row.auto_check_in === true,
        autoCheckInAnytime: row.auto_check_in_anytime === true,
        tenureId: tenureIdVal,
        notes: notesVal || '',
        fields: rawFields,
        createdAt: row.created_at || null,
        updatedAt: row.updated_at || row.created_at || null
      };
    }
  },

  submissions: {
    toDb: (item: AppItem) => ({
      id: String(item.id),
      form_id: item.formId || null,
      status: item.status || 'Submitted',
      admin_notes: item.adminNotes || '',
      data: item.data || {},
      files: item.files || {},
      draw_excluded: Boolean(item.drawExcluded),
      draw_excluded_at: item.drawExcluded ? item.drawExcludedAt || new Date().toISOString() : null
    }),
    fromDb: (row: DbRow<'submissions'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      formId: row.form_id,
      formTitle: row.form_title || '',
      submittedAt: row.created_at || row.submitted_at || '',
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null,
      status: row.status || 'Submitted',
      adminNotes: row.admin_notes || '',
      data: row.data || {},
      files: row.files || {},
      drawExcluded: Boolean(row.draw_excluded),
      drawExcludedAt: row.draw_excluded_at || null,
      // Read-only here: written only by check_in_registration / undo_check_in (never by saveRow).
      checkedInAt: row.checked_in_at || null
    })
  },

  brandAssets: {
    toDb: (item: AppItem, idx = 0) => ({
      id: String(item.id),
      title: item.title || '',
      category: item.category || 'Logo & Brand',
      description: item.description || '',
      file_url: item.fileUrl || '',
      preview_url: item.previewUrl || '',
      file_type: item.fileType || 'PNG / ZIP',
      file_size: item.fileSize || '',
      badge: item.badge || 'Official Asset',
      sort_order: Number(item.sortOrder ?? idx)
    }),
    fromDb: (row: DbRow<'brandAssets'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      title: row.title,
      category: row.category || 'Logo & Brand',
      description: row.description || '',
      fileUrl: row.file_url || '',
      previewUrl: row.preview_url || '',
      fileType: row.file_type || 'PNG / ZIP',
      fileSize: row.file_size || '',
      badge: row.badge || 'Official Asset',
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  eventRsvps: {
    toDb: (item: AppItem) => {
      const deptVal = item.departmentId || item.department || item.squadUnit || item.departemen || '';
      const row: Record<string, unknown> = {
        id: String(item.id),
        event_id: item.eventId || null,
        attendee_name: item.attendeeName || '',
        attendance_mode: item.attendanceMode || 'Hadir Onsite',
        notes: item.notes || ''
      };
      row.department_id = deptVal || null;
      return row;
    },
    fromDb: (row: DbRow<'eventRsvps'>) => ({
      id: row.id,
      eventId: row.event_id || '',
      attendeeName: row.attendee_name || '',
      departmentId: row.department_id || row.department || row.squad_unit || '',
      department: row.department || row.department_id || row.squad_unit || '',
      squadUnit: row.department || row.department_id || row.squad_unit || '',
      attendanceMode: row.attendance_mode || 'Hadir Onsite',
      notes: row.notes || '',
      checkedInAt: row.checked_in_at || null,
      submittedAt: row.created_at || row.submitted_at || '',
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null
    })
  },

  faqs: {
    toDb: (item: AppItem, idx = 0) => ({
      id: String(item.id),
      question: item.question || '',
      answer: item.answer || '',
      category: item.category || 'Umum',
      asked_by: item.askedBy || 'Admin CNT',
      is_published: item.isPublished !== false,
      sort_order: Number(item.sortOrder ?? idx)
    }),
    fromDb: (row: DbRow<'faqs'>) => ({
      id: row.id,
      sortOrder: Number(row.sort_order ?? 0),
      question: row.question || '',
      answer: row.answer || '',
      category: row.category || 'Umum',
      askedBy: row.asked_by || 'Admin CNT',
      submittedAt: row.created_at || row.submitted_at || '',
      createdAt: row.created_at || '',
      updatedAt: row.updated_at || row.created_at || null,
      isPublished: row.is_published !== false
    })
  },

  luckyDraws: {
    toDb: (item: AppItem) => {
      const row: Record<string, unknown> = {
        id: String(item.id),
        event_id: item.eventId || '',
        submission_id: item.submissionId || '',
        form_id: item.formId || null,
        prize_name: item.prizeTitle || item.prizeName || 'Doorprize Utama',
        drawn_at: item.drawnAt || new Date().toISOString()
      };
      row.details = {
        winnerName: item.winnerName || '',
        winnerDepartment: item.winnerDepartment || item.winnerUnit || '',
        winnerIdentifier: item.winnerIdentifier || item.winnerPhone || '',
        drawNumber: Number(item.drawNumber || 0),
        source: item.source || '',
        drawnFieldLabel: item.drawnFieldLabel || '',
        drawnFieldValue: item.drawnFieldValue || ''
      };
      return row;
    },
    fromDb: (row: DbRow<'luckyDraws'>) => {
      const details = (row.details || {}) as LuckyDrawDetails;
      return {
        id: row.id,
        eventId: row.event_id || '',
        submissionId: row.submission_id || '',
        formId: row.form_id || '',
        winnerName: details.winnerName || row.winner_name || '',
        winnerUnit: details.winnerDepartment || row.winner_unit || '',
        winnerDepartment: details.winnerDepartment || row.winner_unit || '',
        winnerPhone: details.winnerIdentifier || row.winner_phone || '',
        winnerIdentifier: details.winnerIdentifier || row.winner_phone || '',
        drawNumber: Number(details.drawNumber || 0),
        source: details.source || '',
        drawnFieldLabel: details.drawnFieldLabel || '',
        drawnFieldValue: details.drawnFieldValue || '',
        prizeName: row.prize_name || 'Doorprize Utama',
        prizeTitle: row.prize_name || 'Doorprize Utama',
        drawnAt: row.drawn_at || row.created_at || ''
      };
    }
  }
};
// ============================================================================
// DATA FETCHING (dipakai oleh lapisan TanStack Query di src/lib/queries.ts)
// ============================================================================

// Data pribadi pendaftar & isi aspirasi: hanya dibaca admin berwenang dan tidak pernah
// disimpan di cache browser.
export const PRIVATE_TABLE_KEYS: readonly TableKey[] = ['submissions', 'eventRsvps', 'luckyDraws', 'aspirasiList'];
PRIVATE_TABLE_KEYS.forEach((key) => {
  try { localStorage.removeItem(LOCAL_PREFIX + key); } catch (e) { /* storage unavailable */ }
});

export function isPrivateTableKey(key: TableKey): boolean {
  return PRIVATE_TABLE_KEYS.includes(key);
}

const FETCH_ORDER: Record<TableKey, string> = {
  tenures: 'sort_order',
  divisions: 'sort_order',
  departments: 'sort_order',
  members: 'sort_order',
  events: 'sort_order',
  galleries: 'sort_order',
  kudosList: 'created_at',
  aspirasiList: 'created_at',
  forms: 'sort_order',
  submissions: 'created_at',
  brandAssets: 'sort_order',
  eventRsvps: 'created_at',
  faqs: 'sort_order',
  tenureRoles: 'sort_order',
  luckyDraws: 'drawn_at'
};
const DESCENDING_ORDER = new Set(['created_at', 'drawn_at']);

export const TABLE_KEYS = Object.keys(FETCH_ORDER) as TableKey[];

/** Web-state key of a database table, for routing realtime change events. */
export const TABLE_KEY_BY_DB_TABLE: Record<string, TableKey> = Object.fromEntries(
  TABLE_KEYS.map((key) => [TABLE_MAP[key], key])
);

const SETTING_KEYS = {
  pageVisibility: 'page_visibility',
  activeTenureId: 'active_tenure_id',
  announcementBar: 'announcement_bar',
  roleQuotas: 'role_quotas',
  kudosModeration: 'kudos_moderation'
} as const;

export type SettingKey = keyof typeof SETTING_KEYS;

export interface RegistrationCounts {
  forms: Record<string, number>;
  events: Record<string, number>;
}

export interface PageSettings {
  /** 'pre' = new kudos wait for approval; 'post' (default) = published at once, admins can hide. */
  kudosModeration?: { mode: 'pre' | 'post' };
  pageVisibility?: AppItem;
  activeTenureId?: string;
  announcementBar?: AppItem;
  roleQuotas?: AppItem;
}

const SETTING_STATE_KEYS = Object.keys(SETTING_KEYS) as SettingKey[];

/**
 * Melengkapi pengurus dengan kategori (pembina, inti, pimpro, anggota), nama jabatan & divisi
 * dari tenure_roles. Dipanggil lewat useMemo agar selalu konsisten dengan tabel sumbernya.
 */
export function deriveMembers(members: AppItem[], tenureRoles: AppItem[], divisions: AppItem[]): AppItem[] {
  return members.map(m => {
    const roleObj = tenureRoles.find(r => r.id === m.roleId) ||
      tenureRoles.find(r => String(r.name || '').toLowerCase() === String(m.role || '').toLowerCase());
    const divObj = divisions.find(d => d.id === m.divisionId);
    const level = roleObj ? Number(roleObj.level) : 5;
    const cat = roleObj ? getCategoryFromLevel(level) : (m.category || 'anggota');

    let roleName = m.role || '';
    let titleName = m.title || '';

    if (roleObj) {
      const rName = roleObj.name || '';
      const dName = divObj?.name || '';
      if (roleObj.requiresDivision && divObj && dName) {
        roleName = rName.toLowerCase().includes(dName.toLowerCase())
          ? rName
          : `${rName} ${dName}`;
        titleName = dName;
      } else {
        roleName = roleName || rName;
        titleName = divObj?.name || (titleName && titleName.toLowerCase() !== roleName.toLowerCase() ? titleName : '');
      }
    }

    return {
      ...m,
      roleId: roleObj?.id || m.roleId || '',
      category: cat,
      role: roleName || 'Anggota',
      title: titleName || ''
    };
  });
}

/**
 * Memuat satu tabel (bentuk state web). Melempar error bila gagal, sehingga pemanggil tetap
 * memakai data yang sudah ada dan tidak mengira request gagal sebagai tabel kosong. Tabel publik
 * juga disimpan di localStorage agar kunjungan berikutnya langsung tampil.
 */
/**
 * Kolom pengurus yang boleh dibaca pengunjung. Nomor WhatsApp hanya untuk admin: hak baca anon atas kolom
 * itu dicabut di database (migrasi 20261204030000), jadi pengunjung tidak boleh meminta `*`.
 */
export const MEMBER_PUBLIC_COLUMNS = 'id,tenure_id,division_id,role_id,name,image,motto,responsibilities,sort_order,created_at,updated_at';

async function selectFor(key: TableKey): Promise<string> {
  if (key !== 'members') return '*';
  const { data } = await supabase.auth.getSession();
  return data.session ? '*' : MEMBER_PUBLIC_COLUMNS;
}

/** Salinan localStorage tidak pernah menyimpan nomor WhatsApp, juga saat admin yang memuat. */
export function withoutWhatsapp(row: AppItem): AppItem {
  const { whatsapp: _omit, ...rest } = row as AppItem & { whatsapp?: unknown };
  return rest as AppItem;
}

export async function fetchTableRows(key: TableKey): Promise<AppItem[]> {
  const column = FETCH_ORDER[key];
  let query = dynamicDb.from(tableFor(key)).select(await selectFor(key)).order(column, { ascending: !DESCENDING_ORDER.has(column) });
  if (column === 'sort_order') query = query.order('created_at', { ascending: true });
  const { data, error } = await query;
  if (error || !Array.isArray(data)) {
    throw new Error(`Gagal memuat data ${tableFor(key)}: ${error?.message || 'respons tidak valid'}`);
  }
  // Rows come from the table that `key` maps to, so they match that mapper's row type.
  const fromDb = rowMappers[key].fromDb as (row: unknown) => AppItem;
  const rows = data.map(fromDb);
  if (!isPrivateTableKey(key)) saveLocalCache(key, key === 'members' ? rows.map(withoutWhatsapp) : rows);
  return rows;
}

/** Aspirasi bertanda publik (beserta status & balasan admin), untuk pengunjung & admin divisi. */
export async function fetchPublicAspirasi(): Promise<AppItem[]> {
  const { data, error } = await supabase.rpc('get_public_aspirasi');
  if (error || !Array.isArray(data)) {
    throw new Error(`Gagal memuat aspirasi: ${error?.message || 'respons tidak valid'}`);
  }
  return data.map((row) => ({ ...rowMappers.aspirasiList.fromDb(row as DbRow<'aspirasiList'>), isPublic: true }));
}

/** Pengaturan halaman terakhir yang tersimpan di browser ini, dipakai sampai server merespons. */
export function loadCachedPageSettings(): PageSettings {
  const cached: PageSettings = {};
  for (const key of SETTING_STATE_KEYS) {
    const value = loadLocalCache<unknown>(key, undefined);
    if (value !== undefined && value !== null) (cached as Record<string, unknown>)[key] = value;
  }
  return cached;
}

export async function fetchPageSettings(): Promise<PageSettings> {
  const { data, error } = await supabase.from('page_settings').select('*');
  if (error || !Array.isArray(data)) {
    throw new Error(`Gagal memuat pengaturan halaman: ${error?.message || 'respons tidak valid'}`);
  }
  const result: PageSettings = {};
  for (const row of data) {
    const value = row.value as AppItem | null;
    if (!value) continue;
    if (row.key === SETTING_KEYS.pageVisibility) {
      result.pageVisibility = { ...value, _updatedAt: row.updated_at };
    } else if (row.key === SETTING_KEYS.activeTenureId && value.id) {
      result.activeTenureId = String(value.id);
    } else if (row.key === SETTING_KEYS.announcementBar) {
      result.announcementBar = { ...value, _updatedAt: row.updated_at };
    } else if (row.key === SETTING_KEYS.roleQuotas) {
      result.roleQuotas = value;
    } else if (row.key === SETTING_KEYS.kudosModeration) {
      result.kudosModeration = { mode: value.mode === 'pre' ? 'pre' : 'post' };
    }
  }
  SETTING_STATE_KEYS.forEach((key) => {
    if (result[key] !== undefined) saveLocalCache(key, result[key]);
  });
  return result;
}

/** Jumlah pendaftar (agregat) untuk pengunjung, yang tidak dapat membaca submissions/RSVP. */
export async function fetchRegistrationCounts(): Promise<RegistrationCounts> {
  const { data, error } = await supabase.rpc('get_registration_counts');
  if (error || !Array.isArray(data)) {
    throw new Error(`Gagal memuat jumlah pendaftar: ${error?.message || 'respons tidak valid'}`);
  }
  const counts: RegistrationCounts = { forms: {}, events: {} };
  data.forEach(({ kind, ref_id: refId, total }) => {
    if (kind === 'form') counts.forms[refId] = total;
    if (kind === 'event') counts.events[refId] = total;
  });
  return counts;
}

// ============================================================================
// ROW-LEVEL WRITES
// Setiap penulisan menyasar baris tertentu dan melempar error bila Supabase menolak,
// sehingga pemanggil dapat membatalkan perubahan atau memberi tahu pengguna.
// ============================================================================

const WRITE_CHUNK_SIZE = 200;
const DELETE_CHUNK_SIZE = 100;

function tableFor(key: TableKey): string {
  const table = TABLE_MAP[key];
  if (!table) throw new Error(`Tabel untuk "${key}" tidak dikenal`);
  return table;
}

function assertOk(response: { error: { message: string } | null }, action: string): void {
  if (response.error) {
    throw new Error(`${action}: ${response.error.message}`);
  }
}

function chunk<T>(list: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

/** Urutan berikutnya untuk item baru (di akhir daftar, atau di awal bila position = 'start'). */
export function nextSortOrder(list: AppItem[] = [], position: 'start' | 'end' = 'end'): number {
  const orders = (Array.isArray(list) ? list : []).map((item) => Number(item?.sortOrder ?? 0));
  if (orders.length === 0) return 0;
  return position === 'start' ? Math.min(...orders) - 1 : Math.max(...orders) + 1;
}

/** Membuat atau memperbarui satu baris berdasarkan id. */
export async function saveRow(key: TableKey, item: AppItem): Promise<void> {
  const table = tableFor(key);
  assertOk(
    await dynamicDb.from(table).upsert(rowMappers[key].toDb(item), { onConflict: 'id' }),
    `Gagal menyimpan data ${table}`
  );
}

/** Membuat atau memperbarui beberapa baris. Tidak pernah menghapus baris yang tidak ada di daftar. */
export async function saveRows(key: TableKey, items: AppItem[]): Promise<void> {
  if (!Array.isArray(items) || items.length === 0) return;
  const table = tableFor(key);
  for (const part of chunk(items, WRITE_CHUNK_SIZE)) {
    assertOk(
      await dynamicDb.from(table).upsert(part.map((item) => rowMappers[key].toDb(item)), { onConflict: 'id' }),
      `Gagal menyimpan data ${table}`
    );
  }
}

export async function deleteRow(key: TableKey, id: string | number): Promise<void> {
  const table = tableFor(key);
  assertOk(await dynamicDb.from(table).delete().eq('id', String(id)), `Gagal menghapus data ${table}`);
}

export async function deleteRows(key: TableKey, ids: (string | number)[]): Promise<void> {
  if (!Array.isArray(ids) || ids.length === 0) return;
  const table = tableFor(key);
  for (const part of chunk(ids.map(String), DELETE_CHUNK_SIZE)) {
    assertOk(await dynamicDb.from(table).delete().in('id', part), `Gagal menghapus data ${table}`);
  }
}

export async function deleteRowsWhere(key: TableKey, column: string, value: unknown): Promise<void> {
  const table = tableFor(key);
  assertOk(await dynamicDb.from(table).delete().eq(column, value), `Gagal menghapus data ${table}`);
}

export async function saveSetting(key: SettingKey, value: unknown): Promise<void> {
  const settingKey = SETTING_KEYS[key];
  if (!settingKey) throw new Error(`Pengaturan "${key}" tidak dikenal`);
  let storedValue = (key === 'activeTenureId' ? { id: value } : value) as AppItem;
  if (storedValue && typeof storedValue === 'object' && '_updatedAt' in storedValue) {
    storedValue = { ...storedValue };
    delete storedValue._updatedAt;
  }
  assertOk(
    await supabase.from('page_settings').upsert({ key: settingKey, value: storedValue as Json, updated_at: new Date().toISOString() }),
    `Gagal menyimpan pengaturan ${settingKey}`
  );
  saveLocalCache(key, value);
}

// ============================================================================
// PUBLIC RPC (pendaftaran & kiriman publik lewat fungsi database yang memeriksa
// tenggat, kuota, keunikan & panjang isian secara atomik)
// ============================================================================

const RPC_ERROR_MESSAGES: Record<string, string> = {
  FORM_NOT_FOUND: 'Formulir tidak ditemukan atau sudah dihapus.',
  FORM_CLOSED: 'Formulir ini sedang ditutup.',
  FORM_DEADLINE_PASSED: 'Batas waktu pendaftaran formulir ini telah berakhir.',
  FORM_QUOTA_FULL: 'Maaf, kuota pendaftaran formulir ini telah terpenuhi.',
  FORM_DUPLICATE: 'Data pada isian unik sudah pernah didaftarkan sebelumnya.',
  EVENT_NOT_FOUND: 'Acara tidak ditemukan atau tidak dibuka untuk umum.',
  RSVP_QUOTA_FULL: 'Maaf, kuota kehadiran acara ini telah terpenuhi.',
  SELF_CHECK_IN_INVALID: 'QR absen ini tidak berlaku lagi. Pindai QR terbaru di lokasi acara.',
  SELF_CHECK_IN_CLOSED: 'Absen mandiri untuk acara ini sedang ditutup. Hubungi panitia.',
  SELF_CHECK_IN_NOT_TODAY: 'Absen mandiri hanya bisa dilakukan pada hari acara.',
  KUDOS_NOT_FOUND: 'Kudos tidak ditemukan atau sudah dihapus.',
  // Shared by kudos (3 per 10 minutes and 10 per day per network) and pulse survey (site-wide burst limit)
  RATE_LIMITED: 'Batas kiriman dari jaringan ini sudah tercapai. Coba lagi nanti.',
  DUPLICATE_KUDOS: 'Kudos dengan penerima dan pesan yang sama sudah terkirim hari ini.',
  INVALID_CATEGORY: 'Pilih salah satu nilai: Akrab, Kompak, atau Melesat.',
  INVALID_PAYLOAD: 'Data yang dikirim tidak valid. Periksa kembali panjang isian.',
  PAYLOAD_TOO_LARGE: 'Data yang dikirim terlalu besar.',
  NOT_AUTHORIZED: 'Anda tidak memiliki izin untuk tindakan ini.',
  USER_NOT_FOUND: 'Email belum terdaftar di Supabase Authentication. Buat akunnya terlebih dahulu.',
  CANNOT_DEMOTE_SELF: 'Anda tidak dapat menurunkan peran akun Anda sendiri.',
  CANNOT_REVOKE_SELF: 'Anda tidak dapat mencabut akses akun Anda sendiri.',
  OWNER_PROTECTED: 'Akun Pemilik tidak dapat dicabut atau diturunkan perannya.',
  OWNER_FLAG_LOCKED: 'Status Pemilik tidak dapat diubah dari portal.',
  ONLY_OWNER_MANAGES_SUPER_ADMIN: 'Hanya Pemilik yang dapat mencabut atau menurunkan Super Admin lain.',
  SURVEY_CLOSED: 'Survei ini sudah ditutup. Terima kasih atas minat Anda.',
  ALREADY_RESPONDED: 'Perangkat ini sudah mengisi survei ini. Satu perangkat hanya bisa menjawab sekali.'
};

/** Error dari RPC, membawa kode mesin & pesan untuk pengguna. */
export class RpcError extends Error {
  code: string | null;
  detail: string | undefined;

  constructor(code: string, detail?: string, rawMessage?: string) {
    const isKnown = Object.prototype.hasOwnProperty.call(RPC_ERROR_MESSAGES, code);
    super(isKnown ? RPC_ERROR_MESSAGES[code] : (rawMessage || 'Terjadi kesalahan pada server.'));
    // Hanya penolakan aturan bisnis yang memiliki kode; kegagalan jaringan/izin tidak.
    this.code = isKnown ? code : null;
    this.detail = detail;
  }
}

async function callRpc<F extends keyof DbFunctions>(
  name: F,
  params: DbFunctions[F]['Args']
): Promise<DbFunctions[F]['Returns']> {
  // The generic overloads of `rpc` do not narrow on a union name, so call through the untyped view.
  const { data, error } = await dynamicDb.rpc(name as string, params as Record<string, unknown>);
  if (error) {
    const [code, detail] = String(error.message || '').split(':');
    throw new RpcError(code, detail, error.message);
  }
  return data as DbFunctions[F]['Returns'];
}

/** Mengirim formulir publik. Mengembalikan id pendaftaran dari database. */
export function submitFormRegistration(formId: string, data: Json, files: Json = {}) {
  return callRpc('submit_form', { p_form_id: formId, p_data: data, p_files: files });
}

/** Mengirim RSVP publik. Mengembalikan id RSVP dari database. */
export function submitEventRsvp(eventId: string, attendeeName: string, attendanceMode: string, notes = '', departmentId: string | null = null) {
  return callRpc('submit_rsvp', {
    p_event_id: eventId,
    p_attendee_name: attendeeName,
    p_attendance_mode: attendanceMode,
    p_notes: notes,
    p_department_id: departmentId || undefined
  });
}

export async function fetchEventAttendees(eventId: string) {
  const rows = await callRpc('get_event_attendees', { p_event_id: eventId });
  return (rows || []).map((row) => ({
    id: row.id,
    eventId,
    attendeeName: row.attendee_name,
    departmentId: row.department_id || '',
    department: row.department_id || '',
    attendanceMode: row.attendance_mode,
    createdAt: row.created_at,
    submittedAt: row.created_at
  }));
}

export function isSubmissionValueTaken(formId: string, fieldId: string, value: string) {
  return callRpc('is_submission_value_taken', { p_form_id: formId, p_field_id: fieldId, p_value: value });
}

export async function trackSubmissions(query: string) {
  const rows = await callRpc('track_submissions', { p_query: query });
  return (rows || []).map((row) => ({
    id: row.id,
    formId: row.form_id,
    status: row.status,
    adminNotes: row.admin_notes || '',
    // The RPC returns only a name and one short detail (never NIP/WA/email); the identity line shows them
    participantName: row.participant_name || '',
    participantDetail: row.participant_detail || '',
    createdAt: row.created_at,
    submittedAt: row.created_at
  }));
}

export async function fetchAcceptedSubmissions(formId: string) {
  const rows = await callRpc('get_accepted_submissions', { p_form_id: formId });
  return (rows || []).map((row) => ({
    id: row.id,
    formId: row.form_id,
    createdAt: row.created_at,
    submittedAt: row.created_at,
    adminNotes: row.admin_notes || '',
    participantName: row.participant_name,
    participantDetail: row.participant_detail
  }));
}

export interface KudosInput {
  sender?: string;
  recipient: string;
  category: string;
  message: string;
}

export function submitKudos({ sender, recipient, category, message }: KudosInput) {
  return callRpc('submit_kudos', {
    p_sender: sender || '',
    p_recipient: recipient || '',
    p_category: category,
    p_message: message || ''
  });
}

const DEVICE_ID_KEY = 'cnt_device_id';

/** Id acak per perangkat untuk membatasi satu like per kudos (bukan data pribadi). */
export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id || id.length < 8) {
      id = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch (e) {
    return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

/** Like / batal like. Mengembalikan { liked, likes } dari database. */
export async function toggleKudosLike(kudosId: string): Promise<{ liked: boolean; likes: number }> {
  const rows = await callRpc('toggle_kudos_like', { p_kudos_id: kudosId, p_device_id: getDeviceId() });
  const row = Array.isArray(rows) ? rows[0] : rows;
  return { liked: Boolean(row?.liked), likes: Number(row?.likes ?? 1) };
}

export interface AspirasiInput {
  sender?: string;
  title?: string;
  category?: string;
  description: string;
  isPublic?: boolean;
}

export function submitAspirasi({ sender, title, category, description, isPublic = true }: AspirasiInput) {
  return callRpc('submit_aspirasi', {
    p_sender: sender || '',
    p_title: title || '',
    p_category: category || '',
    p_description: description || '',
    p_is_public: isPublic !== false
  });
}

/** Pertanyaan FAQ dari pengunjung (belum terbit sampai dijawab admin). */
export async function submitPublicFaqQuestion(item: AppItem): Promise<void> {
  const row = rowMappers.faqs.toDb({ ...item, isPublished: false });
  assertOk(await dynamicDb.from('faqs').insert(row), 'Gagal mengirim pertanyaan');
}

// ============================================================================
// ADMIN AUTHENTICATION (Supabase Auth + peran di admin_profiles)
// ============================================================================

export interface AdminProfile {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  divisionId: string | null;
  /** Pemilik portal: tidak bisa dicabut/diturunkan; satu-satunya yang boleh mencabut super admin lain. */
  isOwner: boolean;
}

function mapAdminProfile(row: Tables<'admin_profiles'>): AdminProfile {
  return {
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name || '',
    role: row.role,
    divisionId: row.division_id || null,
    isOwner: row.is_owner === true
  };
}

/** Profil admin untuk user yang login, atau null bila user bukan admin. */
export async function fetchAdminProfile(userId: string): Promise<AdminProfile | null> {
  const { data, error } = await supabase.from('admin_profiles').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error(`Gagal memuat profil admin: ${error.message}`);
  return data ? mapAdminProfile(data) : null;
}

export async function signInAdmin(email: string, password: string): Promise<AdminProfile> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: String(email || '').trim(), password });
  if (error) {
    throw new Error(error.message === 'Invalid login credentials' ? 'Email atau password salah' : error.message);
  }
  const profile = await fetchAdminProfile(data.user.id);
  if (!profile) {
    await supabase.auth.signOut();
    throw new Error('Akun ini belum memiliki akses admin. Hubungi super admin.');
  }
  return profile;
}

/**
 * Changes the signed-in admin's own password. The current password is checked first (a fresh
 * sign-in as the same user), so an unattended open session cannot be used to take the account over.
 */
export async function changeOwnPassword(currentPassword: string, newPassword: string): Promise<void> {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  const email = userData?.user?.email;
  if (userError || !email) throw new Error('Sesi admin berakhir. Masuk ulang lalu coba lagi.');
  const { error: verifyError } = await supabase.auth.signInWithPassword({ email, password: currentPassword });
  if (verifyError) {
    throw new Error(verifyError.message === 'Invalid login credentials' ? 'Password saat ini salah.' : verifyError.message);
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    const code = (error as { code?: string }).code;
    if (code === 'same_password') throw new Error('Password baru harus berbeda dari password saat ini.');
    if (code === 'weak_password') throw new Error('Password baru terlalu lemah. Gunakan lebih panjang dengan huruf dan angka.');
    throw new Error(`Gagal mengganti password: ${error.message}`);
  }
}

export async function signOutAdmin(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error(error.message);
}

export async function listAdminProfiles(): Promise<AdminProfile[]> {
  const { data, error } = await supabase.from('admin_profiles').select('*').order('created_at', { ascending: true });
  if (error) throw new Error(`Gagal memuat daftar admin: ${error.message}`);
  return data.map(mapAdminProfile);
}

export function assignAdminRole(email: string, role: string, divisionId?: string | null, displayName = '') {
  return callRpc('assign_admin_role', {
    p_email: email,
    p_role: role,
    p_division_id: divisionId || undefined,
    p_display_name: displayName
  });
}

export function revokeAdminRole(userId: string) {
  return callRpc('revoke_admin_role', { p_user_id: userId });
}

/**
 * Catat kartu Social Wellbeing yang diunduh/dibagikan di Log aktivitas: jenis, cara kirim, dan isian teks
 * kartu (nama, jenis kelamin, departemen, jabatan; foto tidak pernah dikirim). Server hanya menyimpan
 * kolom yang dikenal, maks. 80 karakter. Tidak pernah melempar. 'retry' = gagal di jaringan (boleh
 * dikirim ulang), 'drop' = ditolak server (izin/isian). Antrean ulang: admin/wellbeing/wellbeingLog.ts.
 */
export async function logWellbeingCard(kind: string, channel: 'download' | 'share', inputs?: Record<string, string>): Promise<'ok' | 'retry' | 'drop'> {
  try {
    await callRpc('log_wellbeing_card', { p_kind: kind, p_channel: channel, p_inputs: inputs ?? null });
    return 'ok';
  } catch (err) {
    const raw = err instanceof RpcError ? (err.code ?? String(err.message || '').split(':')[0]) : '';
    return /^[A-Z][A-Z_]{3,}$/.test(raw) ? 'drop' : 'retry';
  }
}

/** Id akun admin yang sedang masuk (dari sesi lokal, tanpa permintaan jaringan), atau null. */
export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

// ============================================================================
// MEDIA STORAGE (bucket cnt-media)
// ============================================================================

const MEDIA_BUCKET = 'cnt-media';
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const SUBMISSION_FILE_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'rar'];

/**
 * Resolve correct MIME type by file extension or browser type
 * Ensures ZIP, RAR, PDF, Office, and media formats upload properly
 */
export function getFileMimeType(file: File | null | undefined): string {
  if (!file) return 'application/octet-stream';
  const ext = (file.name || '').split('.').pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    zip: 'application/zip',
    rar: 'application/x-rar-compressed',
    '7z': 'application/x-7z-compressed',
    tar: 'application/x-tar',
    gz: 'application/gzip',
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    gif: 'image/gif',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ppt: 'application/vnd.ms-powerpoint',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    doc: 'application/msword',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    xls: 'application/vnd.ms-excel',
    mp4: 'video/mp4'
  };
  if (ext && mimeMap[ext]) return mimeMap[ext];
  return file.type || 'application/octet-stream';
}

function uniqueSuffix() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Mengunggah berkas ke bucket `cnt-media` dan mengembalikan URL publiknya.
 * Bila akses langsung ke Supabase diblokir jaringan kantor, dicoba lewat reverse proxy
 * same-origin Netlify (/storage-proxy) dengan token sesi yang sama.
 */
export async function uploadMediaToCloud(file: File, folder = 'uploads'): Promise<string> {
  if (!file) throw new Error('File tidak valid atau tidak ditemukan');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Ukuran berkas melebihi batas 20 MB.');

  const originalName = file.name || 'file';
  const parts = originalName.split('.');
  const ext = parts.length > 1 ? parts.pop() : '';
  const baseName = parts.join('.').replace(/[^a-zA-Z0-9_-]/g, '_').slice(-40) || 'file';
  const cleanExt = (ext || 'dat').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (folder === 'submissions' && !SUBMISSION_FILE_EXTENSIONS.includes(cleanExt)) {
    throw new Error(`Format berkas .${cleanExt} tidak didukung. Gunakan: ${SUBMISSION_FILE_EXTENSIONS.join(', ')}.`);
  }
  const path = `${folder}/${uniqueSuffix()}_${baseName}.${cleanExt}`;
  return uploadToPath(path, file, getFileMimeType(file));
}

/** Uploads `file` to an exact bucket path (direct, then the same-origin proxy) and returns its public URL. */
async function uploadToPath(path: string, file: Blob, contentType: string): Promise<string> {
  let directError: unknown = null;
  try {
    const { error } = await supabase.storage.from(MEDIA_BUCKET).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType
    });
    if (!error) {
      return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
    }
    directError = error;
    // Penolakan izin/ukuran dari server tidak akan berubah lewat proxy
    const status = Number((error as { statusCode?: string | number; status?: number }).statusCode || (error as { status?: number }).status || 0);
    if (status === 400 || status === 403 || status === 413) {
      throw new Error(`Gagal mengunggah berkas: ${error.message}`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Gagal mengunggah')) throw err;
    directError = err;
  }

  console.warn('Unggah langsung gagal, mencoba lewat proxy same-origin...', directError);
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData?.session?.access_token || supabaseAnonKey;
  const proxyRes = await fetch(`/storage-proxy/object/${MEDIA_BUCKET}/${path}`, {
    method: 'POST',
    headers: {
      apikey: supabaseAnonKey,
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
      'x-upsert': 'false'
    },
    body: file
  });
  if (!proxyRes.ok) {
    throw new Error('Gagal mengunggah berkas. Periksa koneksi lalu coba lagi.');
  }
  return supabase.storage.from(MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Extract bucket-relative path from a Supabase Storage public CDN URL
 */
export function extractStoragePath(url: string | null | undefined, bucketName: string = MEDIA_BUCKET): string | null {
  if (!url || typeof url !== 'string') return null;
  const markers = [
    `/storage/v1/object/public/${bucketName}/`,
    `/storage-proxy/object/public/${bucketName}/`,
    `/storage-proxy/object/${bucketName}/`
  ];
  for (const marker of markers) {
    const idx = url.indexOf(marker);
    if (idx !== -1) {
      return decodeURIComponent(url.substring(idx + marker.length));
    }
  }
  return null;
}

function safeBaseName(name: string) {
  return (name || 'foto').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(-40) || 'foto';
}

/** Compresses a gallery photo, uploads its thumbnail first, then the photo. Returns the photo URL. */
export async function uploadGalleryPhoto(file: File): Promise<string> {
  if (!file) throw new Error('File tidak valid atau tidak ditemukan');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('Ukuran berkas melebihi batas 20 MB.');
  const full = await compressImage(file, { maxSide: 2048, quality: 0.82 });
  const thumb = await compressImage(file, { maxSide: 640, quality: 0.78 });
  // No marker unless both copies are real JPEGs made here (e.g. HEIC the browser cannot decode).
  if (full.type !== 'image/jpeg' || thumb === file || thumb.type !== 'image/jpeg') return uploadMediaToCloud(full, 'gallery');
  const name = `${uniqueSuffix()}_${safeBaseName(file.name)}${THUMB_MARK}.jpg`;
  const thumbUrl = await uploadToPath(`gallery/thumbs/${name}`, thumb, 'image/jpeg');
  try {
    return await uploadToPath(`gallery/${name}`, full, 'image/jpeg');
  } catch (err) {
    deleteMediaFromCloud(thumbUrl);
    throw err;
  }
}

/** Profile photos are shown at most ~200 px wide; 800 px keeps them sharp on high-density screens. */
export async function uploadMemberPhoto(file: File): Promise<string> {
  return uploadMediaToCloud(await compressImage(file, { maxSide: 800, quality: 0.85 }), 'members');
}

/** Menghapus berkas (best effort). Mengembalikan false bila berkas tidak dapat dihapus. */
export async function deleteMediaFromCloud(url: string | null | undefined, bucketName: string = MEDIA_BUCKET): Promise<boolean> {
  const path = extractStoragePath(url, bucketName);
  if (!path) return false;
  const paths = storagePathsWithThumb(path);
  const { error } = await supabase.storage.from(bucketName).remove(paths);
  if (error) {
    console.error('Gagal menghapus berkas media:', error.message);
    return false;
  }
  return true;
}

// ============================================================================
// ADMIN ACTIVITY LOG (Fase 4C-3) — written by database triggers, readable by super admins only.
// ============================================================================
export interface ActivityEntry {
  id: number;
  createdAt: string;
  actorEmail: string;
  /** 'generate' = kartu Social Wellbeing dibuat (diunduh/dibagikan), tanpa nilai. */
  action: 'insert' | 'update' | 'delete' | 'generate';
  table: string;
  rowId: string;
  label: string;
  changedFields: string[];
}

/** Newest first, `limit` rows starting after the `offset` newest; `since` (ISO time) limits the range. */
export async function fetchActivityLog(offset = 0, limit = 500, since: string | null = null): Promise<ActivityEntry[]> {
  // The before/after values are read per entry (fetchActivityDetail) so the list stays light.
  let query = dynamicDb.from('admin_activity_log').select('id, created_at, actor_email, action, table_name, row_id, label, changed_fields');
  if (since) query = query.gte('created_at', since);
  const { data, error } = await query.order('id', { ascending: false }).range(offset, offset + limit - 1);
  if (error) throw new Error(`Gagal memuat log aktivitas: ${error.message}`);
  return (data || []).map((r: Record<string, any>) => ({
    id: Number(r.id),
    createdAt: r.created_at,
    actorEmail: r.actor_email || '',
    action: r.action,
    table: r.table_name,
    rowId: r.row_id || '',
    label: r.label || '',
    changedFields: Array.isArray(r.changed_fields) ? r.changed_fields : []
  }));
}

export interface ActivityDetail { oldData: Record<string, unknown> | null; newData: Record<string, unknown> | null }

/** Before/after values of one entry (null for entries logged before values were stored, 8 Dec 2026). */
export async function fetchActivityDetail(id: number): Promise<ActivityDetail> {
  const { data, error } = await dynamicDb.from('admin_activity_log').select('old_data, new_data').eq('id', id).maybeSingle();
  if (error) throw new Error(`Gagal memuat rincian perubahan: ${error.message}`);
  return { oldData: (data as any)?.old_data ?? null, newData: (data as any)?.new_data ?? null };
}

// ============================================================================
// CHECK-IN & E-CERTIFICATES (Fase 4C-4)
// ============================================================================
export interface CheckInResult {
  status: 'checked_in' | 'already' | 'not_found';
  kind: 'submission' | 'rsvp' | null;
  registrationId: string | null;
  checkedInAt: string | null;
}

/** Marks attendance by registration id (QR) or search-index / NIP value. Admins of the event only. */
export async function checkInRegistration(eventId: string, code: string): Promise<CheckInResult> {
  const rows = await callRpc('check_in_registration', { p_event_id: eventId, p_code: code });
  const row = (rows || [])[0];
  return {
    status: (row?.status as CheckInResult['status']) || 'not_found',
    kind: (row?.kind as CheckInResult['kind']) || null,
    registrationId: row?.registration_id || null,
    checkedInAt: row?.checked_in_at || null
  };
}

export function undoCheckIn(eventId: string, registrationId: string) {
  return callRpc('undo_check_in', { p_event_id: eventId, p_registration_id: registrationId });
}

// ============================================================================
// SELF CHECK-IN (one secret QR per event, shown at the venue)
// ============================================================================

export interface SelfCheckInConfig { token: string; isActive: boolean }
export interface SelfCheckInInfo {
  eventTitle: string;
  eventStart: string | null;
  eventEnd: string | null;
  eventLocation: string;
  state: 'open' | 'upcoming' | 'ended' | 'closed';
  /** 'form': registered through a form (NIP / registration id); 'rsvp': direct RSVP (full name / id) */
  mode: 'form' | 'rsvp';
  keyLabels: string[];
}
export type SelfCheckInStatus = 'checked_in' | 'already' | 'not_found' | 'ambiguous';

/** Event admins: read, switch on/off, or replace the event's self check-in code (null = never switched on). */
export async function manageSelfCheckIn(eventId: string, action: 'get' | 'on' | 'off' | 'rotate'): Promise<SelfCheckInConfig | null> {
  const row = (await callRpc('manage_self_check_in', { p_event_id: eventId, p_action: action }))?.[0];
  return row ? { token: row.token, isActive: row.is_active } : null;
}

/** What the scanned QR belongs to; null when the code is unknown or was replaced. */
export async function fetchSelfCheckInInfo(token: string): Promise<SelfCheckInInfo | null> {
  const row = (await callRpc('self_check_in_info', { p_token: token }))?.[0];
  if (!row) return null;
  return {
    eventTitle: row.event_title,
    eventStart: row.event_start || null,
    eventEnd: row.event_end || null,
    eventLocation: row.event_location || '',
    state: row.state as SelfCheckInInfo['state'],
    mode: row.mode as SelfCheckInInfo['mode'],
    keyLabels: row.key_labels || []
  };
}

/** A registered participant marks their own attendance on the event day. */
export async function selfCheckIn(token: string, code: string): Promise<{ status: SelfCheckInStatus; checkedInAt: string | null }> {
  const row = (await callRpc('self_check_in', { p_token: token, p_code: code }))?.[0];
  return { status: (row?.status as SelfCheckInStatus) || 'not_found', checkedInAt: row?.checked_in_at || null };
}

export interface CertificateInfo {
  status: 'issued' | 'not_checked_in' | 'not_enabled';
  registrationId: string;
  participantName: string;
  eventId: string;
  eventTitle: string;
  eventStart: string;
  eventEnd: string;
  eventLocation: string;
  checkedInAt: string | null;
  signerName: string;
  signerTitle: string;
  /** false: no signature line, the verification QR alone proves authenticity. */
  withSignature: boolean;
  /** Uploaded signature image; empty = blank line to sign by hand. */
  signatureUrl: string;
}

/** Public: the certificate for a registration id, or null when the id is unknown. */
export async function fetchCertificate(registrationId: string): Promise<CertificateInfo | null> {
  const rows = await callRpc('get_certificate', { p_registration_id: registrationId });
  const r = (rows || [])[0];
  if (!r) return null;
  return {
    status: r.status as CertificateInfo['status'],
    registrationId: r.registration_id,
    participantName: r.participant_name || '',
    eventId: r.event_id,
    eventTitle: r.event_title || '',
    eventStart: r.event_start || '',
    eventEnd: r.event_end || '',
    eventLocation: r.event_location || '',
    checkedInAt: r.checked_in_at || null,
    signerName: r.signer_name || '',
    signerTitle: r.signer_title || '',
    withSignature: r.with_signature !== false,
    signatureUrl: r.signature_url || ''
  };
}

// ============================================================================
// PULSE SURVEY / eNPS (Fase 4C-5)
// ============================================================================
export interface PulseSurvey {
  id: string;
  title: string;
  question: string;
  commentPrompt: string;
  isOpen: boolean;
  closesAt: string | null;
  createdAt: string;
}

export interface PulseResponse {
  id: number;
  surveyId: string;
  score: number;
  comment: string;
  departmentId: string | null;
  createdAt: string;
}

const pulseFromDb = (r: Record<string, any>): PulseSurvey => ({
  id: r.id,
  title: r.title || '',
  question: r.question || '',
  commentPrompt: r.comment_prompt || '',
  isOpen: Boolean(r.is_open),
  closesAt: r.closes_at || null,
  createdAt: r.created_at || ''
});

/** Surveys visible to the caller: open ones for visitors, all for super admins. Newest first. */
export async function fetchPulseSurveys(): Promise<PulseSurvey[]> {
  const { data, error } = await dynamicDb.from('pulse_surveys').select('*').order('created_at', { ascending: false });
  if (error) throw new Error(`Gagal memuat survei: ${error.message}`);
  return (data || []).map(pulseFromDb);
}

/** Creates or updates a survey (super admin). */
export async function savePulseSurvey(s: Omit<PulseSurvey, 'createdAt'> & { createdAt?: string }): Promise<PulseSurvey> {
  const row = {
    id: s.id,
    title: s.title.trim(),
    question: s.question.trim(),
    comment_prompt: s.commentPrompt.trim(),
    is_open: s.isOpen,
    closes_at: s.closesAt || null,
    updated_at: new Date().toISOString()
  };
  const { data, error } = await dynamicDb.from('pulse_surveys').upsert(row).select('*');
  if (error) throw new Error(`Gagal menyimpan survei: ${error.message}`);
  return pulseFromDb({ created_at: s.createdAt || new Date().toISOString(), ...row, ...((data || [])[0] || {}) });
}

export async function deletePulseSurvey(id: string): Promise<void> {
  assertOk(await dynamicDb.from('pulse_surveys').delete().eq('id', id), 'Gagal menghapus survei');
}

/** All responses (super admin). The respondent key is never selected (no column grant). */
export async function fetchPulseResponses(): Promise<PulseResponse[]> {
  const out: PulseResponse[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await dynamicDb.from('pulse_responses').select('id, survey_id, score, comment, department_id, created_at')
      .order('id', { ascending: true }).range(from, from + 999);
    if (error) throw new Error(`Gagal memuat jawaban survei: ${error.message}`);
    out.push(...(data || []).map((r: Record<string, any>) => ({
      id: Number(r.id), surveyId: r.survey_id, score: Number(r.score), comment: r.comment || '', departmentId: r.department_id || null, createdAt: r.created_at
    })));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Anonymous answer; one per device per survey (enforced by the database). */
export function submitPulse(surveyId: string, score: number, comment: string, departmentId: string | null) {
  return callRpc('submit_pulse', { p_survey_id: surveyId, p_score: score, p_comment: comment, p_department_id: departmentId, p_device_id: getDeviceId() });
}
