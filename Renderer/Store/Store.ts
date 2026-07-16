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

  // 视图状态
  view: 'onboarding' | 'main'
  new_course_open: boolean
  current_week_start: string // 当前周一日期 YYYY-MM-DD

  // 操作方法
  data_load: () => Promise<void>
  teacher_save_and_load: (profile: TeacherProfile) => Promise<void>
  current_week_shift: (delta_weeks: number) => void
  slot_save: (slot: ScheduleSlot) => Promise<void>
  slot_delete: (id: string) => Promise<void>
  set_new_course_open: (open: boolean) => void
}

export const use_store = create<StoreState>((set, get) => ({
  // 初始状态
  teacher: null,
  student_list: [],
  course_list: [],
  slot_list: [],
  view: 'onboarding',
  new_course_open: false,
  current_week_start: get_current_monday(),

  // 数据加载：并发拉取所有数据
  data_load: async () => {
    try {
      const [teacher, student_list, course_list, slot_list] = await Promise.all([
        ipc.teacher_load(),
        ipc.student_list(),
        ipc.course_list(),
        ipc.slot_list()
      ])

      set({
        teacher,
        student_list: student_list || [],
        course_list: course_list || [],
        slot_list: slot_list || [],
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
