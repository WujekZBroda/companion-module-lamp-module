import { describe, expect, it } from 'vitest'
import { parseLamps } from '../model.js'
import { getPresetChoices, getSnapshotChanges, parseLampPresets, snapshotLamp } from '../presets.js'

const [lamp] = parseLamps({
	lamp_number: 1,
	lamp_0_channel_count: 3,
	lamp_0_channel_0_dmx: 10,
	lamp_0_channel_1_dmx: 11,
	lamp_0_channel_2_dmx: 0, // invalid
})

describe('parseLampPresets', () => {
	it('reads the 0.0.x JSON format', () => {
		expect(parseLampPresets('{"1":{"0":128,"1":200},"2":{"0":40}}')).toEqual({ 1: { 0: 128, 1: 200 }, 2: { 0: 40 } })
	})

	it('ignores invalid content', () => {
		expect(parseLampPresets('')).toEqual({})
		expect(parseLampPresets('not json')).toEqual({})
		expect(parseLampPresets('[1,2]')).toEqual({})
		expect(parseLampPresets('{"1":{"0":"x","1":300}}')).toEqual({ 1: { 1: 255 } })
	})
})

describe('snapshots', () => {
	it('stores rounded values by channel index', () => {
		const data = new Array<number>(512).fill(0)
		data[9] = 127.6
		data[10] = 3
		expect(snapshotLamp(lamp, data)).toEqual({ 0: 128, 1: 3, 2: 0 })
	})

	it('recalls only channels in the snapshot with a valid address', () => {
		expect(getSnapshotChanges(lamp, { 0: 50, 2: 99 })).toEqual([{ index: 9, value: 50 }])
	})
})

describe('getPresetChoices', () => {
	it('follows preset_slots within 1-8', () => {
		expect(getPresetChoices({ preset_slots: 3 }).map((c) => c.id)).toEqual([1, 2, 3])
		expect(getPresetChoices({ preset_slots: 20 })).toHaveLength(8)
		expect(getPresetChoices({})).toHaveLength(5)
	})
})
