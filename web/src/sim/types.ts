export type Place = [node: string, floor: number]
export type Session = [day: number, slot: number, type: number, room: number]      // type: 0 lecture, 1 tutorial, 2 lab
export type Options = {
  attendance: { L: number; TD: number; TP: number }; lead: [number, number]; lag: number; lunch: number; lunch_late: number; trip: [number, number]; leave_gap: number
  kiosk: number; sellers: number; kiosk_service: number; library: number; library_seats: number; library_stay: number; prayer: number; prayer_min: number; women: number; date: string
  speed: [number, number]; agronomy: number; scale: number; keep_rooms: boolean; early: number; shift: number; shifted: string[]
}
export type Faculty = {
  programmes: [code: string, students: number, groups: number][]; rooms: [name: string, kind: string][]; plans: Record<string, Session[]>
  members: Record<string, Session[]>[]; closer: Record<string, Session[]>[]; half: string[]; lost: string[]; subject: Record<string, [string, string, string]>; options: Options
  lunch: { start: number; late: number }; slots: [number, number][]; seats: Record<string, number>; volume: Record<string, number>; co2: Record<string, any>; seed: number
  building: {
    nodes: Record<string, [number, number]>; links: { from: string; to: string; via?: [number, number][]; metres?: number }[]; stairs: string[]; stair_m: number; same_floor_m: number
    services: Record<string, Place>; rooms: Record<string, [string, number, string]>; blocks: Record<string, [string, string]>
  }
  outline: { outline: [number, number][]; garden: [number, number][]; garden_m2: number }
}
/** One stretch of the day of a student.  what: see SPOT; walking goes from `a` to `b` (spot numbers). */
export type Day = {
  kpi: Record<string, number>; prayers: number[]; students: number
  start: Uint32Array; t0: Float32Array; t1: Float32Array; a: Int16Array; b: Int16Array        // stretches of student i: start[i] .. start[i+1]; b = -1 when he or she stays in a
  programme: Uint16Array; woman: Uint8Array; speed: Float32Array; delay: Uint8Array
  series: Record<string, Uint16Array>; links: Record<string, Uint16Array>; peaks: Record<string, number>
  kioskQueue: Uint16Array
}
/** Spot numbers: 0..rooms-1 are rooms; `DOORWAY + r` is the corridor in front of room r; then the services. */
export const DOORWAY = 200, SPOT = { street: 400, garden: 401, kiosk: 402, library: 403, prayer_men: 404, prayer_women: 405, away: 406, plaza: 407 }
