import { MAX_CHANNEL } from '../constants.js'
import type { Lamp } from './model.js'

export type SendChannelsMode = 'full' | 'lamps'

export const SEND_CHANNELS_DEFAULT: SendChannelsMode = 'full'

/** Highest DMX channel (1-based) used by any lamp channel, or 0 when there is none */
export function getHighestLampChannel(lamps: readonly Lamp[]): number {
	let highest = 0
	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			if (channel.dmx !== null && channel.dmx > highest) highest = channel.dmx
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
export function getFrameLength(mode: SendChannelsMode | undefined, lamps: readonly Lamp[]): number {
	if (mode !== 'lamps') return MAX_CHANNEL
	return getHighestLampChannel(lamps) || MAX_CHANNEL
}
