import type { SomeCompanionConfigField } from '@companion-module/base'
import { MAX_CHANNEL, MAX_VALUE } from '../constants.js'
import { DEFAULT_PRESETS_PER_LAMP, MAX_CHANNELS_PER_LAMP, MAX_LAMPS, MAX_PRESETS_PER_LAMP } from './constants.js'
import { getDefaultDmxAddress } from './model.js'

/**
 * Lamp config fields. Companion builds the form once, so fields exist for MAX_LAMPS x MAX_CHANNELS_PER_LAMP and are
 * shown or hidden with isVisibleExpression, depending on lamp_number and lamp_N_channel_count.
 * The field ids are the stored config keys and must not change.
 */
export function GetLampConfigFields(): SomeCompanionConfigField[] {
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

	for (let l = 0; l < MAX_LAMPS; l++) {
		const lampVisible = `$(options:lamp_number) > ${l}`

		fields.push(
			{
				type: 'static-text',
				id: `lamp_${l}_header`,
				label: `Lamp ${l + 1}`,
				value: '',
				width: 12,
				isVisibleExpression: lampVisible,
			},
			{
				type: 'textinput',
				id: `lamp_${l}_name`,
				label: 'Name',
				width: 6,
				default: `Lamp ${l + 1}`,
				isVisibleExpression: lampVisible,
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
				isVisibleExpression: lampVisible,
			},
			{
				// Preset store of the lamp (JSON), written by the preset actions. Kept in the config so that it is
				// included in exports and imports, but never shown.
				type: 'textinput',
				id: `lamp_${l}_presets`,
				label: 'Presets',
				width: 12,
				default: '{}',
				isVisibleExpression: 'false',
			},
		)

		for (let c = 0; c < MAX_CHANNELS_PER_LAMP; c++) {
			const channelVisible = `${lampVisible} && $(options:lamp_${l}_channel_count) > ${c}`

			fields.push(
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_name`,
					label: `Channel ${c + 1} name`,
					width: 3,
					default: `Channel ${c + 1}`,
					isVisibleExpression: channelVisible,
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
					isVisibleExpression: channelVisible,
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
					isVisibleExpression: channelVisible,
				},
				{
					type: 'textinput',
					id: `lamp_${l}_channel_${c}_range`,
					label: 'Range',
					width: 3,
					default: '',
					tooltip: 'Values at DMX 0 and 255 with the unit, eg 2700-6500 K, 0-100% or -10..10 °. Empty: DMX 0-255',
					isVisibleExpression: channelVisible,
				},
			)
		}
	}

	return fields
}
