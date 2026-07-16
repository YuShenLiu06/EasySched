// @event-calendar/core v4.7.0 不自带 .d.ts，这里给出最小类型声明兜底（仅满足 typecheck）
// 运行时以官方 README 为准：https://www.npmjs.com/package/@event-calendar/core
declare module '@event-calendar/core' {
  export const DayGrid: unknown
  export const List: unknown
  export const TimeGrid: unknown
  export const Interaction: unknown
  export const ResourceTimeline: unknown
  export const ResourceTimeGrid: unknown

  export interface EcInstance {
    setOption(name: string, value: unknown): EcInstance
    getOption(name: string): unknown
    addEvent(event: unknown): unknown
    removeEventById(id: string): EcInstance
    updateEvent(event: unknown): EcInstance
    getEvents(): unknown[]
    getEventById(id: string): unknown
    dateFromPoint(x: number, y: number): unknown
    next(): EcInstance
    prev(): EcInstance
  }

  export function createCalendar(
    target: HTMLElement,
    plugins: unknown[],
    options: Record<string, unknown>,
  ): EcInstance
  export function destroyCalendar(ec: unknown): void
}
