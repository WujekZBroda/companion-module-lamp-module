import type { JsonValue } from '@companion-module/base'
import { MAX_VALUE } from '../constants.js'

export interface ChannelUnit {
	/** Value sent as DMX 0 */
	readonly min: number
	/** Value sent as DMX 255 */
	readonly max: number
	/** Text shown after the value, eg `%` or ` K` */
	readonly suffix: string
}

export const DMX_UNIT: ChannelUnit = { min: 0, max: MAX_VALUE, suffix: '' }

const NUMBER = String.raw`-?\d+(?:[.,]\d+)?`
/** `<min>-<max> <unit>` or `<min>..<max> <unit>`, eg `2700-6500 K`, `0-100%`, `-10..10 °` */
const RANGE = new RegExp(String.raw`^(${NUMBER})\s*(?:\.\.|-|–|—)\s*(${NUMBER})\s*(.*)$`)

function toNumber(text: string): number {
	return Number(text.replace(',', '.'))
}

/** Symbols written right after the number; any other unit gets a space, eg `50%` but `4000 K` */
function formatSuffix(unit: string): string {
	return !unit || /^[%°]/.test(unit) ? unit : ` ${unit}`
}

/**
 * Parse the range field of a lamp channel. Empty means DMX (0-255).
 * Returns null for text that is not a range, or a range with min == max.
 */
export function parseRange(text: unknown): ChannelUnit | null {
	const value = typeof text === 'string' ? text.trim() : typeof text === 'number' ? String(text) : ''
	if (!value) return DMX_UNIT
	const match = RANGE.exec(value)
	if (!match) return null
	const min = toNumber(match[1])
	const max = toNumber(match[2])
	if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) return null
	return { min, max, suffix: formatSuffix(match[3].trim()) }
}

/** The unit of a lamp channel, from its `<prefix>_range` config key. An invalid range falls back to DMX */
export function parseChannelUnit(config: Readonly<Record<string, JsonValue | undefined>>, prefix: string): ChannelUnit {
	return parseRange(config[`${prefix}_range`]) ?? DMX_UNIT
}

/** Clamp a value to the range of the unit (min may be above max for a reversed custom range) */
export function clampToUnit(unit: ChannelUnit, value: number): number {
	const low = Math.min(unit.min, unit.max)
	const high = Math.max(unit.min, unit.max)
	return Math.max(low, Math.min(high, value))
}

/** Convert a value in the unit to DMX (0-255, not rounded) */
export function unitToDmx(unit: ChannelUnit, value: number): number {
	return ((clampToUnit(unit, value) - unit.min) / (unit.max - unit.min)) * MAX_VALUE
}

/** Convert a DMX value (0-255) to the unit */
export function dmxToUnit(unit: ChannelUnit, dmx: number): number {
	const clamped = Math.max(0, Math.min(MAX_VALUE, dmx))
	return unit.min + (clamped / MAX_VALUE) * (unit.max - unit.min)
}

/**
 * Values of lamp channels in their unit, so that repeated offsets in a unit (eg +1%) do not drift from rounding.
 * A stored value is only used while the DMX buffer still holds what it converts to, and is dropped as soon as anything
 * else is sent to the channel (another action, a preset); then the value is read back from the buffer.
 */
export class LampUnitState {
	readonly #values = new Map<number, { value: number; target: number; before: number }>()

	/** Current value of a channel in its unit */
	get(unit: ChannelUnit, dmxIndex: number, data: readonly number[]): number {
		const stored = this.#values.get(dmxIndex)
		const current = data[dmxIndex] ?? 0
		// Still valid if the fade reached its target, or has not started yet (it starts on the next tick)
		if (stored && (Math.round(current) === Math.round(stored.target) || current === stored.before)) {
			return clampToUnit(unit, stored.value)
		}
		return dmxToUnit(unit, current)
	}

	/** Remember the value of a channel in its unit, and return the DMX value to fade to */
	set(unit: ChannelUnit, dmxIndex: number, value: number, data: readonly number[]): number {
		const clamped = clampToUnit(unit, value)
		const target = unitToDmx(unit, clamped)
		this.#values.set(dmxIndex, { value: clamped, target, before: data[dmxIndex] ?? 0 })
		return target
	}

	/**
	 * Called for every value sent to a channel (see main.ts). A stored value stays valid only for the fade it started:
	 * any other value sent to the channel (all off, a preset, a DMX action) drops it, also when that value equals the
	 * value the channel had before.
	 */
	onRun(dmxIndex: number, to: number): void {
		const stored = this.#values.get(dmxIndex)
		if (stored && stored.target !== to) this.#values.delete(dmxIndex)
	}

	clear(): void {
		this.#values.clear()
	}
}

/** Warnings for range fields of configured channels that are not a valid range (those channels use DMX) */
export function validateLampRanges(
	config: Readonly<Record<string, JsonValue | undefined>>,
	lamps: readonly { name: string; channels: readonly { id: string; name: string }[] }[],
): string[] {
	const problems: string[] = []
	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			const text = config[`${channel.id}_range`]
			if (parseRange(text) === null) {
				problems.push(
					`${lamp.name} / ${channel.name}: range ${JSON.stringify(text)} is not valid (eg 2700-6500 K), using DMX 0-255`,
				)
			}
		}
	}
	return problems
}
