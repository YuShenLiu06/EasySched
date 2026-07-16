// 各实体 CRUD 操作
import { randomUUID } from 'crypto'
import type {
  TeacherProfile,
  Student,
  Course,
  ScheduleSlot
} from '../../Shared/Types'
import {
  data_load,
  data_save,
  TEACHER_FILE,
  STUDENTS_FILE,
  COURSES_FILE,
  SLOTS_FILE,
  STAGED_FILE
} from './Db'

/**
 * 加载教师配置
 */
export async function teacher_load(): Promise<TeacherProfile | null> {
  return await data_load<TeacherProfile>(TEACHER_FILE)
}

/**
 * 保存教师配置
 */
export async function teacher_save(profile: TeacherProfile): Promise<void> {
  await data_save(TEACHER_FILE, profile)
}

/**
 * 获取学生列表
 */
export async function student_list(): Promise<Student[]> {
  const students = await data_load<Student[]>(STUDENTS_FILE)
  return students ?? []
}

/**
 * 保存学生（新增或更新）
 * @param student 学生对象，无 id 时自动生成
 * @returns 保存后的学生对象（带 id）
 */
export async function student_save(student: Student): Promise<Student> {
  const students = await student_list()

  // 无 id 则生成新 id
  if (!student.id) {
    student = { ...student, id: randomUUID() }
  }

  // 按 id 去重：存在则替换，不存在则追加
  const index = students.findIndex(s => s.id === student.id)
  if (index >= 0) {
    students[index] = student
  } else {
    students.push(student)
  }

  await data_save(STUDENTS_FILE, students)
  return student
}

/**
 * 删除学生
 */
export async function student_delete(id: string): Promise<void> {
  const students = await student_list()
  const filtered = students.filter(s => s.id !== id)
  await data_save(STUDENTS_FILE, filtered)
}

/**
 * 获取课程列表
 */
export async function course_list(): Promise<Course[]> {
  const courses = await data_load<Course[]>(COURSES_FILE)
  return courses ?? []
}

/**
 * 保存课程（新增或更新）
 * @param course 课程对象，无 id 时自动生成
 * @returns 保存后的课程对象（带 id）
 */
export async function course_save(course: Course): Promise<Course> {
  const courses = await course_list()

  // 无 id 则生成新 id
  if (!course.id) {
    course = { ...course, id: randomUUID() }
  }

  // 按 id 去重：存在则替换，不存在则追加
  const index = courses.findIndex(c => c.id === course.id)
  if (index >= 0) {
    courses[index] = course
  } else {
    courses.push(course)
  }

  await data_save(COURSES_FILE, courses)
  return course
}

/**
 * 删除课程
 */
export async function course_delete(id: string): Promise<void> {
  const courses = await course_list()
  const filtered = courses.filter(c => c.id !== id)
  await data_save(COURSES_FILE, filtered)
}

/**
 * 获取排课实例列表
 */
export async function slot_list(): Promise<ScheduleSlot[]> {
  const slots = await data_load<ScheduleSlot[]>(SLOTS_FILE)
  return slots ?? []
}

/**
 * 保存单个排课实例（新增或更新）
 * @param slot 排课实例对象，无 id 时自动生成
 * @returns 保存后的排课实例对象（带 id）
 */
export async function slot_save(slot: ScheduleSlot): Promise<ScheduleSlot> {
  const slots = await slot_list()

  // 无 id 则生成新 id
  if (!slot.id) {
    slot = { ...slot, id: randomUUID() }
  }

  // 按 id 去重：存在则替换，不存在则追加
  const index = slots.findIndex(s => s.id === slot.id)
  if (index >= 0) {
    slots[index] = slot
  } else {
    slots.push(slot)
  }

  await data_save(SLOTS_FILE, slots)
  return slot
}

/**
 * 批量保存排课实例
 * @param slots 排课实例数组
 */
export async function slot_save_many(slots: ScheduleSlot[]): Promise<void> {
  const existing = await slot_list()

  // 按 id 去重合并
  const merged = [...existing]
  for (const slot of slots) {
    const index = merged.findIndex(s => s.id === slot.id)
    if (index >= 0) {
      merged[index] = slot
    } else {
      merged.push(slot)
    }
  }

  await data_save(SLOTS_FILE, merged)
}

/**
 * 删除排课实例
 */
export async function slot_delete(id: string): Promise<void> {
  const slots = await slot_list()
  const filtered = slots.filter(s => s.id !== id)
  await data_save(SLOTS_FILE, filtered)
}

/**
 * 获取待定排课实例列表
 */
export async function staged_list(): Promise<ScheduleSlot[]> {
  const staged = await data_load<ScheduleSlot[]>(STAGED_FILE)
  return staged ?? []
}

/**
 * 批量保存待定排课实例
 * @param slots 待定排课实例数组
 */
export async function staged_save_many(slots: ScheduleSlot[]): Promise<void> {
  const existing = await staged_list()

  // 按 id 去重合并
  const merged = [...existing]
  for (const slot of slots) {
    const index = merged.findIndex(s => s.id === slot.id)
    if (index >= 0) {
      merged[index] = slot
    } else {
      merged.push(slot)
    }
  }

  await data_save(STAGED_FILE, merged)
}

/**
 * 删除待定排课实例
 */
export async function staged_delete(id: string): Promise<void> {
  const staged = await staged_list()
  const filtered = staged.filter(s => s.id !== id)
  await data_save(STAGED_FILE, filtered)
}
