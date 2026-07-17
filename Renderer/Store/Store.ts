// zustand 状态管理
import { create } from 'zustand'
import type { TeacherProfile, Student, Course, ScheduleSlot } from '@shared/Types'
import { ipc } from '@renderer/Lib/Ipc'

interface StoreState {
  // 数据状态
  teacher: TeacherProfile | null
  student_list: Student[]
  course_list: Course[]
  slot_list: ScheduleSlot[]
  staged_list: ScheduleSlot[] // 暂存区卡片列表

  // 视图状态
  view: 'onboarding' | 'main'
  new_course_open: boolean
  current_week_start: string // 当前周一日期 YYYY-MM-DD
  selected_student_id: string | null // 当前选中的学生 ID（用于详情弹窗）
  selected_slot_id: string | null // 当前点击的卡片 ID（详情弹窗顶部"本节课程"）

  // 操作方法
  data_load: () => Promise<void>
  teacher_save_and_load: (profile: TeacherProfile) => Promise<void>
  current_week_shift: (delta_weeks: number) => void
  slot_save: (slot: ScheduleSlot) => Promise<void>
  slot_delete: (id: string) => Promise<void>
  slot_to_staged: (id: string) => Promise<void> // 将已排卡片移入暂存区
  staged_save_many: (slots: ScheduleSlot[]) => Promise<void> // 批量新增暂存卡片（单节课程等）
  staged_delete: (id: string) => Promise<void> // 删除暂存区卡片
  staged_to_slot: (id: string, patch: { date: string; start: string; end: string }) => Promise<void> // 将暂存卡片移回已排（指定新日期/时段）
  set_new_course_open: (open: boolean) => void
  set_selected_student_id: (id: string | null) => void // 设置选中学生
  set_selected_slot_id: (id: string | null) => void // 设置点击的卡片
}

export const use_store = create<StoreState>((set, get) => ({
  // 初始状态
  teacher: null,
  student_list: [],
  course_list: [],
  slot_list: [],
  staged_list: [],
  view: 'onboarding',
  new_course_open: false,
  current_week_start: get_current_monday(),
  selected_student_id: null,
  selected_slot_id: null,

  // 数据加载：并发拉取所有数据
  data_load: async () => {
    try {
      const [teacher, student_list, course_list, slot_list, staged_list] = await Promise.all([
        ipc.teacher_load(),
        ipc.student_list(),
        ipc.course_list(),
        ipc.slot_list(),
        ipc.staged_list()
      ])

      set({
        teacher,
        student_list: student_list || [],
        course_list: course_list || [],
        slot_list: slot_list || [],
        staged_list: staged_list || [],
        // 根据 teacher 是否存在决定视图
        view: teacher ? 'main' : 'onboarding'
      })
    } catch (error) {
      console.error('数据加载失败:', error)
    }
  },

  // 保存教师配置并重新加载
  teacher_save_and_load: async (profile: TeacherProfile) => {
    await ipc.teacher_save(profile)
    await get().data_load()
  },

  // 周切换
  current_week_shift: (delta_weeks: number) => {
    const { current_week_start } = get()
    const new_date = new Date(current_week_start)
    new_date.setDate(new_date.getDate() + delta_weeks * 7)
    set({ current_week_start: format_date(new_date) })
  },

  // 保存单个时间段
  slot_save: async (slot: ScheduleSlot) => {
    const saved = await ipc.slot_save(slot)
    const { slot_list } = get()
    const index = slot_list.findIndex(s => s.id === slot.id)
    if (index >= 0) {
      // 更新现有
      set({
        slot_list: [
          ...slot_list.slice(0, index),
          saved,
          ...slot_list.slice(index + 1)
        ]
      })
    } else {
      // 新增
      set({ slot_list: [...slot_list, saved] })
    }
  },

  // 删除时间段
  slot_delete: async (id: string) => {
    await ipc.slot_delete(id)
    const { slot_list } = get()
    set({ slot_list: slot_list.filter(s => s.id !== id) })
  },

  // 设置新建课程弹窗状态
  set_new_course_open: (open: boolean) => {
    set({ new_course_open: open })
  },

  // 设置选中学生
  set_selected_student_id: (id: string | null) => {
    set({ selected_student_id: id })
  },

  // 设置点击的卡片（用于详情弹窗顶部"本节课程"）
  set_selected_slot_id: (id: string | null) => {
    set({ selected_slot_id: id })
  },

  // 将已排卡片移入暂存区
  slot_to_staged: async (id: string) => {
    const { slot_list, staged_list } = get()
    const slot = slot_list.find(s => s.id === id)
    if (!slot) return

    // 先从已排列表删除
    await ipc.slot_delete(id)
    // 再存入暂存区（status 改为 staged）
    await ipc.staged_save_many([{ ...slot, status: 'staged' }])

    set({
      slot_list: slot_list.filter(s => s.id !== id),
      staged_list: [...staged_list, { ...slot, status: 'staged' }]
    })
  },

  // 批量新增暂存卡片（先持久化再更新本地快照，RS-2）。按 id 合并，避免重复。
  staged_save_many: async (slots: ScheduleSlot[]) => {
    await ipc.staged_save_many(slots)
    const { staged_list } = get()
    const incoming_ids = new Set(slots.map(s => s.id))
    const merged = staged_list.filter(s => !incoming_ids.has(s.id)).concat(slots)
    set({ staged_list: merged })
  },

  // 删除暂存区卡片
  staged_delete: async (id: string) => {
    await ipc.staged_delete(id)
    const { staged_list } = get()
    set({ staged_list: staged_list.filter(s => s.id !== id) })
  },

  // 将暂存卡片移回已排课（指定新位置）
  staged_to_slot: async (id, patch) => {
    const { staged_list, slot_list } = get()
    const slot = staged_list.find(s => s.id === id)
    if (!slot) return

    // 先从暂存区删除，再存为已排（status 改 scheduled）
    await ipc.staged_delete(id)
    const saved = await ipc.slot_save({ ...slot, ...patch, status: 'scheduled' })

    set({
      staged_list: staged_list.filter(s => s.id !== id),
      slot_list: [...slot_list, saved]
    })
  }
}))

// 工具函数：获取当前周一日期
function get_current_monday(): string {
  const now = new Date()
  const day = now.getDay()
  const diff = day === 0 ? -6 : 1 - day // 周日特殊处理
  const monday = new Date(now)
  monday.setDate(now.getDate() + diff)
  return format_date(monday)
}

// 工具函数：格式化日期为 YYYY-MM-DD
function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
