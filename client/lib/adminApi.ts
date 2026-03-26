import axios from 'axios'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api'

const adminApi = axios.create({
  baseURL: `${API_URL}/admin`,
  headers: {
    'Content-Type': 'application/json',
  },
})

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/auth/login'
    }
    return Promise.reject(error)
  }
)

// --- Types ---

export interface AdminUser {
  id: number
  email: string
  name: string
  role: 'normal_user' | 'super_admin'
  banned_at: string | null
  ban_reason: string | null
  created_at: string
  sub_status: string | null
  plan_name: string | null
}

export interface AdminUserDetail extends AdminUser {
  subscription: AdminSubscription | null
}

export interface AdminSubscription {
  id: number
  user_id: number
  plan_id: number
  plan_name: string
  status: string
  tokens_limit: number
  tokens_used: number
  current_period_start: string | null
  current_period_end: string | null
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
}

export interface AnalyticsSummary {
  total_users: number
  active_subscriptions: number
  total_pipeline_runs: number
  total_tokens_consumed: number
  new_users_today: number
  runs_today: number
}

export interface DailyAnalytics {
  day: string
  new_users: number
  tokens_consumed: number
  pipeline_runs: number
}

export interface PipelineRun {
  id: number
  user_id: number
  user_email: string
  pipeline_type: string
  status: string
  created_at: string
  completed_at: string | null
  error_message: string | null
}

export interface Announcement {
  id: number
  title: string
  body: string
  severity: 'info' | 'warning' | 'critical'
  active: boolean
  expires_at: string | null
  created_by: number
  created_at: string
  updated_at: string
}

export interface AuditLogEntry {
  id: number
  admin_user_id: number
  admin_email: string
  action_type: string
  target_entity: string
  target_entity_id: number | null
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
  created_at: string
}

// --- Users ---

export const adminUsers = {
  list: (params?: { page?: number; limit?: number; role?: string; banned?: boolean; search?: string }) =>
    adminApi.get<PaginatedResponse<AdminUser>>('/users', { params }),

  getOne: (id: number) =>
    adminApi.get<AdminUserDetail>(`/users/${id}`),

  ban: (id: number, ban_reason: string) =>
    adminApi.post(`/users/${id}/ban`, { ban_reason }),

  unban: (id: number) =>
    adminApi.post(`/users/${id}/unban`),

  setRole: (id: number, role: 'normal_user' | 'super_admin') =>
    adminApi.put(`/users/${id}/role`, { role }),
}

// --- Subscriptions ---

export const adminSubscriptions = {
  get: (userId: number) =>
    adminApi.get<AdminSubscription>(`/subscriptions/${userId}`),

  grantTokens: (userId: number, amount: number) =>
    adminApi.post(`/subscriptions/${userId}/grant-tokens`, { amount }),

  cancel: (userId: number) =>
    adminApi.post(`/subscriptions/${userId}/cancel`),

  setPlan: (userId: number, plan_id: number) =>
    adminApi.put(`/subscriptions/${userId}/plan`, { plan_id }),
}

// --- Analytics ---

export const adminAnalytics = {
  summary: () =>
    adminApi.get<AnalyticsSummary>('/analytics/summary'),

  daily: (params?: { start?: string; end?: string }) =>
    adminApi.get<DailyAnalytics[]>('/analytics/daily', { params }),
}

// --- Pipelines ---

export const adminPipelines = {
  list: (params?: { status?: string; pipeline_type?: string; page?: number; limit?: number }) =>
    adminApi.get<PaginatedResponse<PipelineRun>>('/pipeline-runs', { params }),

  cancel: (id: number) =>
    adminApi.post(`/pipeline-runs/${id}/cancel`),
}

// --- Announcements ---

export const adminAnnouncements = {
  list: () =>
    adminApi.get<Announcement[]>('/announcements'),

  create: (data: { title: string; body: string; severity: 'info' | 'warning' | 'critical'; expires_at?: string }) =>
    adminApi.post<Announcement>('/announcements', data),

  deactivate: (id: number) =>
    adminApi.put(`/announcements/${id}/deactivate`),
}

// --- Audit Log ---

export const adminAuditLog = {
  list: (params?: { action_type?: string; start?: string; end?: string; page?: number; limit?: number }) =>
    adminApi.get<PaginatedResponse<AuditLogEntry>>('/audit-log', { params }),
}

export default adminApi
