import type { SomeCompanionConfigField } from '@companion-module/base'
import { MAX_CHANNEL, MAX_VALUE } from '../constants.js'
import { DEFAULT_PRESETS_PER_LAMP, MAX_CHANNELS_PER_LAMP, MAX_LAMPS, MAX_PRESETS_PER_LAMP } from './constants.js'
import { getChannelCount, getDefaultDmxAddress, getLampCount, type LampConfigSource } from './model.js'

/**
 * Lamp config fields, built from the current config: only the configured lamps and channels get fields, so the form
 * stays small (Companion re-evaluates every visibility expression on each change, which made a form pre-built for
 * MAX_LAMPS x MAX_CHANNELS_PER_LAMP slow). Companion requests the fields again after the config is saved, so changing
 * the number of lamps or channels shows the new fields after saving.
 * The field ids are the stored config keys and must not change. Values of lamps and channels without fields are kept.
 */
export function GetLampConfigFields(config: LampConfigSource = {}): SomeCompanionConfigField[] {
	const fields: SomeCompanionConfigField[] = [
		{
			type: 'number',
			id: 'lamp_number',
			label: 'Number of lamps',
			width: 3,
			default: 1,
			min: 0,
			max: MAX_LAMPS,
			step: 1,
		},
		{
			type: 'number',
			id: 'preset_slots',
			label: 'Preset slots per lamp',
			width: 3,
			default: DEFAULT_PRESETS_PER_LAMP,
			min: 1,
			max: MAX_PRESETS_PER_LAMP,
			step: 1,
		},
	]

	fields.push({
		type: 'static-text',
		id: 'lamp_fields_info',
		label: '',
		value: 'After changing the number of lamps or channels, save to show their fields.',
		width: 6,
	})

	const lampCount = getLampCount(config)
	for (let l = 0; l < lampCount; l++) {
		fields.push(
			{
				type: 'static-text',
				id: `lamp_${l}_header`,
				label: `Lamp ${l + 1}`,
				value: '',
				width: 12,
			},
			{
				type: 'textinput',
				id: `lamp_${l}_name`,
				label: 'Name',
				width: 6,
				default: `Lamp ${l + 1}`,
			},
			{
				type: 'number',
				id: `lamp_${l}_channel_count`,
				label: 'Number of channels',
				width: 6,
				default: 0,
				min: 0,
				max: MAX_CHANNELS_PER_LAMP,
				step: 1,
			},
		)

		const channelCount = getChannelCount(config, l)
		for (let c = 0; c < channelCount; c++) {
			fields.push(
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_name`,
					label: `Channel ${c + 1} name`,
					width: 3,
					default: `Channel ${c + 1}`,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_dmx`,
					label: 'DMX address',
					width: 3,
					default: Math.min(getDefaultDmxAddress(l, c), MAX_CHANNEL),
					min: 1,
					max: MAX_CHANNEL,
					step: 1,
				},
				{
					type: 'number',
					id: `lamp_${l}_channel_${c}_default`,
					label: 'Default value',
					width: 3,
					default: 0,
					min: 0,
					max: MAX_VALUE,
					step: 1,
				},
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_range`,
					label: 'Range',
					width: 3,
					default: '',
					tooltip: 'Values at DMX 0 and 255 with the unit, eg 2700-6500 K, 0-100% or -10..10 °. Empty: DMX 0-255',
				},
			)
		}
	}

	return fields
}
