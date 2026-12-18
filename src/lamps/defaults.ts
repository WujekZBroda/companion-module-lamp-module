import type { Lamp } from './model.js'

/**
 * Write the configured default value of every lamp channel into the DMX buffer.
 * Channels with an invalid address are skipped. Other channels of the buffer are left unchanged.
 */
export function applyLampDefaults(data: number[], lamps: readonly Lamp[]): void {
	for (const lamp of lamps) {
		for (const channel of lamp.channels) {
			if (channel.dmx !== null) data[channel.dmx - 1] = channel.defaultValue
		}
	}
}
