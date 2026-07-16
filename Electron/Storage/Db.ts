// JSON 文件读写基础层
import { app } from 'electron'
import { promises as fs } from 'fs'
import { join } from 'path'

/**
 * 数据文件名常量
 */
export const TEACHER_FILE = 'teacher.json'
export const STUDENTS_FILE = 'students.json'
export const COURSES_FILE = 'courses.json'
export const SLOTS_FILE = 'slots.json'
export const STAGED_FILE = 'staged.json'

/**
 * 获取用户数据目录
 */
function get_data_dir(): string {
  const user_data_path = app.getPath('userData')
  return user_data_path
}

/**
 * 获取完整文件路径
 */
function get_file_path(filename: string): string {
  return join(get_data_dir(), filename)
}

/**
 * 从 JSON 文件加载数据
 * @param filename 文件名
 * @returns 解析后的数据，文件不存在或解析失败返回 null
 */
export async function data_load<T>(filename: string): Promise<T | null> {
  const file_path = get_file_path(filename)
  try {
    const content = await fs.readFile(file_path, 'utf-8')
    return JSON.parse(content) as T
  } catch (error) {
    // 文件不存在（首次运行尚未创建）属正常情况，静默返回 null；
    // 仅对解析失败 / 权限等真实异常记录日志。
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    console.error(`加载文件失败: ${filename}`, error)
    return null
  }
}

/**
 * 保存数据到 JSON 文件
 * @param filename 文件名
 * @param data 要保存的数据
 */
export async function data_save<T>(filename: string, data: T): Promise<void> {
  try {
    const file_path = get_file_path(filename)
    const content = JSON.stringify(data, null, 2)
    await fs.writeFile(file_path, content, 'utf-8')
  } catch (error) {
    console.error(`保存文件失败: ${filename}`, error)
    throw error
  }
}
