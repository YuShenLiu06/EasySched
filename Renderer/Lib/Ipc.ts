import type { EasySchedApi } from '@shared/Ipc'
import type { Student, Course, ScheduleSlot, TeacherProfile } from '@shared/Types'
// 仅在浏览器调试 mock 中使用真实排课算法（Greedy 为纯函数，无 electron 依赖）
import { course_schedule } from '../../Electron/Scheduler/Greedy'

// 渲染进程 IPC 客户端：统一从 window.easysched 调用，禁止直接访问 fs / ipcRenderer
const real_api = (window as unknown as { easysched?: EasySchedApi }).easysched

// ===== 浏览器调试模式 mock =====
// 当 window.easysched 不存在（在纯浏览器而非 Electron 中打开 dev server）时启用。
// 提供假数据让 UI 可在浏览器内调试；数据不持久化，排课走真实算法但不落盘，刷新即重置。

// 格式化日期为 YYYY-MM-DD
function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 获取当前周一
function current_monday(): string {
  const now = new Date()
  const day = now.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const monday = new Date(now)
  monday.setDate(now.getDate() + diff)
  return format_date(monday)
}

// 日期偏移（基于 YYYY-MM-DD）
function date_offset(base: string, days: number): string {
  const d = new Date(base)
  d.setDate(d.getDate() + days)
  return format_date(d)
}

function build_mock_data() {
  const monday = current_monday()
  const d = (n: number) => date_offset(monday, n) // n=0 周一 .. 6 周日

  const teacher: TeacherProfile = {
    workdays: [1, 2, 3, 4, 5],
    daily_start: '08:00',
    daily_end: '20:00',
    daily_rest: ['12:00', '13:30']
  }

  const students: Student[] = [
    {
      id: 'mock_s1',
      name: '张三',
      contacts: [{ type: 'phone', value: '13800000000' }],
      requirements: {
        date_range: { start: d(0), end: d(30) },
        daily_rest: ['12:00', '13:30'],
        total_hours: 10,
        lesson_duration: 1.5,
        preferred_start_hours: ['14:00'],
        unavailable_periods: [{ date_range: { start: d(1), end: d(2) } }]
      },
      created_at: '2026-07-16T00:00:00.000Z'
    },
    {
      id: 'mock_s2',
      name: '李四',
      contacts: [{ type: 'wechat', value: 'lisi_wx' }],
      requirements: {
        date_range: { start: d(0), end: d(30) },
        daily_rest: ['12:00', '13:30'],
        total_hours: 6,
        lesson_duration: 1.5,
        preferred_start_hours: ['19:00'],
        unavailable_periods: []
      },
      created_at: '2026-07-16T00:00:00.000Z'
    }
  ]

  const courses: Course[] = [
    { id: 'mock_c1', student_id: 'mock_s1', total_hours: 10, lesson_duration: 1.5, note: '', created_at: '2026-07-16T00:00:00.000Z' },
    { id: 'mock_c2', student_id: 'mock_s2', total_hours: 6, lesson_duration: 1.5, note: '', created_at: '2026-07-16T00:00:00.000Z' }
  ]

  const slots: ScheduleSlot[] = [
    { id: 'mock_sl1', course_id: 'mock_c1', student_id: 'mock_s1', date: d(0), start: '14:00', end: '15:30', status: 'scheduled' },
    { id: 'mock_sl2', course_id: 'mock_c2', student_id: 'mock_s2', date: d(2), start: '19:00', end: '20:30', status: 'scheduled' },
    { id: 'mock_sl3', course_id: 'mock_c1', student_id: 'mock_s1', date: d(3), start: '14:00', end: '15:30', status: 'scheduled' }
  ]

  const staged: ScheduleSlot[] = [
    { id: 'mock_st1', course_id: 'mock_c1', student_id: 'mock_s1', date: d(1), start: '14:00', end: '15:30', status: 'staged' }
  ]

  return { teacher, students, courses, slots, staged }
}

function create_mock_api(): EasySchedApi {
  // 浏览器调试：数据固定，save 系列假成功不落盘，刷新后重置
  const data = build_mock_data()
  return {
    teacher_load: async () => data.teacher,
    teacher_save: async (_profile: TeacherProfile) => {},
    student_list: async () => data.students,
    student_save: async (student: Student) => student,
    student_delete: async (_id: string) => {},
    course_list: async () => data.courses,
    course_save: async (course: Course) => course,
    course_delete: async (_id: string) => {},
    slot_list: async () => data.slots,
    slot_save: async (slot: ScheduleSlot) => slot,
    slot_save_many: async (_slots: ScheduleSlot[]) => {},
    slot_delete: async (_id: string) => {},
    staged_list: async () => data.staged,
    staged_save_many: async (_slots: ScheduleSlot[]) => {},
    staged_delete: async (_id: string) => {},
    schedule_run: async (request) => course_schedule(request)
  }
}

export const ipc: EasySchedApi = real_api ?? create_mock_api()
