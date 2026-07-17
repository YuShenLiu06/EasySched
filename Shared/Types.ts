// 共享类型契约：主进程与渲染进程共用。
// 并行开发前冻结，不得擅改；接口不足时回主导者统一修订。

// 联系方式类型
export type ContactType = 'phone' | 'wechat' | 'other'

// 联系方式（学生可有多条，支持额外行）
export interface Contact {
  type: ContactType
  value: string
}

// 日期范围
export interface DateRange {
  start: string // "2026-07-01"
  end: string   // "2026-08-31"
}

// 一周内某天的时段（保留以兼容其他模块）
export interface DayTimeSlot {
  day: number   // 1=周一 ... 7=周日
  start: string // "14:00"
  end: string   // "18:00"
}

// 学生不可上课时间段
export interface UnavailablePeriod {
  date_range: DateRange           // 日期范围
  time_range?: [string, string]   // 可选：每日时段范围，如 ["14:00", "18:00"]
}

// 教师默认值（首次引导填写，后续排课的默认依据）
export interface TeacherProfile {
  workdays: number[]             // 每周上课日，如 [1,2,3,4,5,6]
  daily_start: string            // 每天开始 "08:00"
  daily_end: string              // 每天结束 "20:00"
  daily_rest: [string, string]   // 每日休息 ["12:00","13:30"]
}

// 学生排课要求
export interface StudentRequirement {
  date_range: DateRange
  daily_rest: [string, string]
  total_hours: number                   // 总课时数
  lesson_duration: number               // 每次时长（小时），如 1.5
  preferred_start_hours: string[]       // 偏好开始时间（如 ["14:00", "19:00"]）
  unavailable_periods: UnavailablePeriod[] // 不可上课时间段
}

// 学生
export interface Student {
  id: string
  name: string
  contacts: Contact[]
  requirements: StudentRequirement
  created_at: string
}

// 课程（一次排课任务）
export interface Course {
  id: string
  student_id: string
  total_hours: number
  lesson_duration: number
  // 引擎据此算需排次数：required_slots = round(total_hours / lesson_duration)
  kind?: 'course' | 'single' // 缺省视为 'course'（多节）；'single' = 单节课程（不走引擎，直接落暂存）
  note?: string
  created_at: string
}

// 排课实例状态
export type SlotStatus = 'scheduled' | 'conflict' | 'staged'

// 排课实例
export interface ScheduleSlot {
  id: string
  course_id: string
  student_id: string
  date: string  // "2026-07-20"
  start: string // "14:00"
  end: string   // "15:30"
  status: SlotStatus
}

// 冲突原因
export type ConflictReason =
  | 'student_overlap'       // 与同学生已排课时间重叠
  | 'teacher_overlap'       // 与教师任意已排课重叠（教师仅一人）
  | 'teacher_unavailable'   // 教师非工作日 / 非工作时间 / 休息时间
  | 'student_out_of_range'  // 学生日期范围外
  | 'student_rest'          // 学生休息时间
  | 'student_daily_limit'   // 该学生当天已排课（每天仅一次）
  | 'student_unavailable'   // 学生该时段不可上课

// 冲突项
export interface Conflict {
  course_id: string
  student_id: string
  reason: ConflictReason
  attempted_date?: string
  attempted_start?: string
}

// 排课请求（渲染 → 主进程）
export interface ScheduleRequest {
  course: Course
  student: Student
  teacher: TeacherProfile
  existing_slots: ScheduleSlot[] // 已有排课，参与冲突检测
}

// 排课结果
export interface ScheduleResult {
  scheduled: ScheduleSlot[]
  conflicts: Conflict[]
}
