import { ipcMain, type IpcMainInvokeEvent } from 'electron'
import { IPC } from '../../Shared/Ipc'
import * as Repository from '../Storage/Repository'
import { course_schedule } from '../Scheduler/Greedy'
import type {
  TeacherProfile,
  Student,
  Course,
  ScheduleSlot,
  ScheduleRequest
} from '../../Shared/Types'

// 注册全部 IPC handler（须在 app ready 后调用）
export function ipc_register(): void {
  // —— 教师 ——
  ipcMain.handle(IPC.TEACHER_LOAD, () => Repository.teacher_load())
  ipcMain.handle(IPC.TEACHER_SAVE, (_e: IpcMainInvokeEvent, profile: TeacherProfile) =>
    Repository.teacher_save(profile)
  )

  // —— 学生 ——
  ipcMain.handle(IPC.STUDENT_LIST, () => Repository.student_list())
  ipcMain.handle(IPC.STUDENT_SAVE, (_e: IpcMainInvokeEvent, student: Student) =>
    Repository.student_save(student)
  )
  ipcMain.handle(IPC.STUDENT_DELETE, (_e: IpcMainInvokeEvent, id: string) =>
    Repository.student_delete(id)
  )

  // —— 课程 ——
  ipcMain.handle(IPC.COURSE_LIST, () => Repository.course_list())
  ipcMain.handle(IPC.COURSE_SAVE, (_e: IpcMainInvokeEvent, course: Course) =>
    Repository.course_save(course)
  )
  ipcMain.handle(IPC.COURSE_DELETE, (_e: IpcMainInvokeEvent, id: string) =>
    Repository.course_delete(id)
  )

  // —— 排课实例 ——
  ipcMain.handle(IPC.SLOT_LIST, () => Repository.slot_list())
  ipcMain.handle(IPC.SLOT_SAVE, (_e: IpcMainInvokeEvent, slot: ScheduleSlot) =>
    Repository.slot_save(slot)
  )
  ipcMain.handle(IPC.SLOT_SAVE_MANY, (_e: IpcMainInvokeEvent, slots: ScheduleSlot[]) =>
    Repository.slot_save_many(slots)
  )
  ipcMain.handle(IPC.SLOT_DELETE, (_e: IpcMainInvokeEvent, id: string) =>
    Repository.slot_delete(id)
  )

  // —— 暂存区 ——
  ipcMain.handle(IPC.STAGED_LIST, () => Repository.staged_list())
  ipcMain.handle(IPC.STAGED_SAVE_MANY, (_e: IpcMainInvokeEvent, slots: ScheduleSlot[]) =>
    Repository.staged_save_many(slots)
  )
  ipcMain.handle(IPC.STAGED_DELETE, (_e: IpcMainInvokeEvent, id: string) =>
    Repository.staged_delete(id)
  )

  // —— 排课引擎 ——
  ipcMain.handle(IPC.SCHEDULE_RUN, (_e: IpcMainInvokeEvent, request: ScheduleRequest) =>
    course_schedule(request)
  )
}
