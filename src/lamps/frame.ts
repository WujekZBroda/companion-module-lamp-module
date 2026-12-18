import { MAX_CHANNEL } from '../constants.js'

export type SendChannelsMode = 'full' | 'lamps'

export const SEND_CHANNELS_DEFAULT: SendChannelsMode = 'full'

/**
 * Highest DMX channel (1-based) used by any configured lamp channel, or 0 when there is none.
 *
 * Reads the stored lamp config keys directly (`lamp_number`, `lamp_N_channel_count`, `lamp_N_channel_C_dmx`).
 */
export function getHighestLampChannel(config: Readonly<Record<string, unknown>>): number {
	let highest = 0
	const lampCount = Number(config.lamp_number) || 0
	for (let l = 0; l < lampCount; l++) {
		const channelCount = Number(config[`lamp_${l}_channel_count`]) || 0
		for (let c = 0; c < channelCount; c++) {
			const dmx = Math.floor(Number(config[`lamp_${l}_channel_${c}_dmx`]))
			if (dmx >= 1 && dmx <= MAX_CHANNEL && dmx > highest) highest = dmx
		}
	}
	return highest
}

/**
 * Number of channels to put in each ArtDmx frame.
 *
 * Art-Net always starts at channel 1, so the only way to send less than a full universe is to stop after the
 * highest channel in use. With no lamp channels configured, the full universe is sent.
 */
export function getFrameLength(mode: SendChannelsMode | undefined, config: Readonly<Record<string, unknown>>): number {
	if (mode !== 'lamps') return MAX_CHANNEL
	return getHighestLampChannel(config) || MAX_CHANNEL
}
