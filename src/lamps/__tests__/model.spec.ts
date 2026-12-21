import { describe, expect, it } from 'vitest'
import { GetLampConfigFields } from '../config.js'
import { getDefaultDmxAddress, getLampChannels, parseLamps, validateLampAddresses } from '../model.js'

const percent = { min: 0, max: 100, suffix: '%' }
const dmx = { min: 0, max: 255, suffix: '' }

describe('parseLamps', () => {
	it('reads lamps and channels from the stored config keys', () => {
		const lamps = parseLamps({
			lamp_number: 1,
			lamp_0_name: 'Key light',
			lamp_0_channel_count: 2,
			lamp_0_channel_0_name: 'Dimmer',
			lamp_0_channel_0_dmx: 211,
			lamp_0_channel_0_default: 128,
			lamp_0_channel_0_range: '0-100%',
			lamp_0_channel_1_dmx: 212,
		})

		expect(lamps).toEqual([
			{
				id: 'lamp_0',
				index: 0,
				name: 'Key light',
				channels: [
					{
						id: 'lamp_0_channel_0',
						lampIndex: 0,
						index: 0,
						name: 'Dimmer',
						dmx: 211,
						defaultValue: 128,
						unit: percent,
					},
					{ id: 'lamp_0_channel_1', lampIndex: 0, index: 1, name: 'Channel 2', dmx: 212, defaultValue: 0, unit: dmx },
				],
			},
		])
	})

	it('clamps counts and ignores lamps beyond lamp_number', () => {
		const lamps = parseLamps({ lamp_number: 99, lamp_0_channel_count: 50 })
		expect(lamps).toHaveLength(32)
		expect(lamps[0].channels).toHaveLength(8)
		expect(parseLamps({ lamp_number: 0, lamp_0_channel_count: 2 })).toEqual([])
	})

	it('marks invalid addresses and clamps default values', () => {
		const [channel] = getLampChannels(
			{ lamp_0_channel_count: 1, lamp_0_channel_0_dmx: 0, lamp_0_channel_0_default: 999 },
			0,
		)
		expect(channel.dmx).toBeNull()
		expect(channel.defaultValue).toBe(255)
	})
})

describe('default DMX addresses', () => {
	it('gives each lamp its own block of channels', () => {
		expect(getDefaultDmxAddress(0, 0)).toBe(1)
		expect(getDefaultDmxAddress(0, 7)).toBe(8)
		expect(getDefaultDmxAddress(1, 0)).toBe(9)
	})

	it('uses them as config field defaults, capped at 512', () => {
		const fields = GetLampConfigFields({ lamp_number: 32, lamp_1_channel_count: 3, lamp_31_channel_count: 8 })
		const dmx = (id: string) => fields.find((f) => f.id === id) as { default: number }
		expect(dmx('lamp_1_channel_2_dmx').default).toBe(11)
		expect(dmx('lamp_31_channel_7_dmx').default).toBe(256)
	})
})

describe('GetLampConfigFields', () => {
	it('only has fields for the configured lamps and channels, without visibility expressions', () => {
		const fields = GetLampConfigFields({ lamp_number: 2, lamp_0_channel_count: 2, lamp_1_channel_count: 0 })
		const ids = fields.map((f) => f.id)
		expect(ids).toContain('lamp_0_channel_1_range')
		expect(ids).not.toContain('lamp_0_channel_2_name')
		expect(ids).toContain('lamp_1_channel_count')
		expect(ids.some((id) => id.startsWith('lamp_1_channel_0'))).toBe(false)
		expect(ids.some((id) => id.startsWith('lamp_2_'))).toBe(false)
		expect(fields.filter((f) => 'isVisibleExpression' in f)).toEqual([])
	})

	it('shows only the general lamp fields when nothing is configured', () => {
		expect(GetLampConfigFields().map((f) => f.id)).toEqual(['lamp_number', 'preset_slots', 'lamp_fields_info'])
	})
})

describe('validateLampAddresses', () => {
	it('reports invalid and duplicated addresses', () => {
		const lamps = parseLamps({
			lamp_number: 2,
			lamp_0_name: 'A',
			lamp_0_channel_count: 2,
			lamp_0_channel_0_dmx: 10,
			lamp_0_channel_1_dmx: 600,
			lamp_1_name: 'B',
			lamp_1_channel_count: 1,
			lamp_1_channel_0_dmx: 10,
		})

		expect(validateLampAddresses(lamps)).toEqual([
			'A / Channel 2: invalid DMX address, the channel is ignored',
			'DMX address 10 is used by A / Channel 1, B / Channel 1',
		])
	})
})
