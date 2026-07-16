import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '../Shared/Ipc'
import type {
  TeacherProfile,
  Student,
  Course,
  ScheduleSlot,
  ScheduleRequest
} from '../Shared/Types'

// 通过 contextBridge 向渲染进程暴露安全 API（不泄露 ipcRenderer 本身）
contextBridge.exposeInMainWorld('easysched', {
  teacher_load: (): Promise<TeacherProfile | null> => ipcRenderer.invoke(IPC.TEACHER_LOAD),
  teacher_save: (profile: TeacherProfile): Promise<void> => ipcRenderer.invoke(IPC.TEACHER_SAVE, profile),
  student_list: (): Promise<Student[]> => ipcRenderer.invoke(IPC.STUDENT_LIST),
  student_save: (student: Student): Promise<Student> => ipcRenderer.invoke(IPC.STUDENT_SAVE, student),
  student_delete: (id: string): Promise<void> => ipcRenderer.invoke(IPC.STUDENT_DELETE, id),
  course_list: (): Promise<Course[]> => ipcRenderer.invoke(IPC.COURSE_LIST),
  course_save: (course: Course): Promise<Course> => ipcRenderer.invoke(IPC.COURSE_SAVE, course),
  course_delete: (id: string): Promise<void> => ipcRenderer.invoke(IPC.COURSE_DELETE, id),
  slot_list: (): Promise<ScheduleSlot[]> => ipcRenderer.invoke(IPC.SLOT_LIST),
  slot_save: (slot: ScheduleSlot): Promise<ScheduleSlot> => ipcRenderer.invoke(IPC.SLOT_SAVE, slot),
  slot_save_many: (slots: ScheduleSlot[]): Promise<void> => ipcRenderer.invoke(IPC.SLOT_SAVE_MANY, slots),
  slot_delete: (id: string): Promise<void> => ipcRenderer.invoke(IPC.SLOT_DELETE, id),
  staged_list: (): Promise<ScheduleSlot[]> => ipcRenderer.invoke(IPC.STAGED_LIST),
  staged_save_many: (slots: ScheduleSlot[]): Promise<void> => ipcRenderer.invoke(IPC.STAGED_SAVE_MANY, slots),
  staged_delete: (id: string): Promise<void> => ipcRenderer.invoke(IPC.STAGED_DELETE, id),
  schedule_run: (request: ScheduleRequest): Promise<unknown> => ipcRenderer.invoke(IPC.SCHEDULE_RUN, request)
})
