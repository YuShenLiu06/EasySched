// IPC 通道名与渲染端 API 契约（主/渲染共享，冻结）。
// Preload 用 contextBridge 按 EasySchedApi 形状暴露；主进程按 IPC 常量注册 handler。

import type {
  TeacherProfile,
  Student,
  Course,
  ScheduleSlot,
  ScheduleRequest,
  ScheduleResult
} from './Types'

// IPC 通道名常量（方法名遵循「名词_动词」约定）
export const IPC = {
  TEACHER_LOAD: 'teacher:load',
  TEACHER_SAVE: 'teacher:save',
  STUDENT_LIST: 'student:list',
  STUDENT_SAVE: 'student:save',
  STUDENT_DELETE: 'student:delete',
  COURSE_LIST: 'course:list',
  COURSE_SAVE: 'course:save',
  COURSE_DELETE: 'course:delete',
  SLOT_LIST: 'slot:list',
  SLOT_SAVE: 'slot:save',
  SLOT_SAVE_MANY: 'slot:save_many',
  SLOT_DELETE: 'slot:delete',
  STAGED_LIST: 'staged:list',
  STAGED_SAVE_MANY: 'staged:save_many',
  STAGED_DELETE: 'staged:delete',
  SCHEDULE_RUN: 'schedule:run'
} as const

// 渲染进程通过 window.easysched 访问的 API 形状
export interface EasySchedApi {
  teacher_load(): Promise<TeacherProfile | null>
  teacher_save(profile: TeacherProfile): Promise<void>
  student_list(): Promise<Student[]>
  student_save(student: Student): Promise<Student>
  student_delete(id: string): Promise<void>
  course_list(): Promise<Course[]>
  course_save(course: Course): Promise<Course>
  course_delete(id: string): Promise<void>
  slot_list(): Promise<ScheduleSlot[]>
  slot_save(slot: ScheduleSlot): Promise<ScheduleSlot>
  slot_save_many(slots: ScheduleSlot[]): Promise<void>
  slot_delete(id: string): Promise<void>
  staged_list(): Promise<ScheduleSlot[]>
  staged_save_many(slots: ScheduleSlot[]): Promise<void>
  staged_delete(id: string): Promise<void>
  schedule_run(request: ScheduleRequest): Promise<ScheduleResult>
}
