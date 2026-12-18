import { afterEach, describe, expect, it } from 'vitest'
import { ArtNetClient, toDmxValue } from '../artnet.js'

describe('toDmxValue', () => {
	it('rounds and clamps to 0-255', () => {
		expect(toDmxValue(127.6)).toBe(128)
		expect(toDmxValue(300)).toBe(255)
		expect(toDmxValue(-5)).toBe(0)
	})

	it('treats invalid input as 0', () => {
		expect(toDmxValue('abc')).toBe(0)
		expect(toDmxValue(undefined)).toBe(0)
	})
})

describe('ArtNetClient.buildDmxPacket', () => {
	let client: ArtNetClient | undefined

	afterEach(() => {
		client?.close()
		client = undefined
	})

	function lengthOf(packet: Buffer): number {
		return packet.readUInt16BE(16)
	}

	it('sends a full universe as 512 channels', () => {
		client = new ArtNetClient('127.0.0.1', 1)
		const packet = client.buildDmxPacket(new Array<number>(512).fill(0))
		expect(lengthOf(packet)).toBe(512)
		expect(packet.length).toBe(18 + 512)
	})

	it('pads a partial frame to an even length of at least 2', () => {
		client = new ArtNetClient('127.0.0.1', 1)
		expect(lengthOf(client.buildDmxPacket([10, 20, 30]))).toBe(4)
		expect(lengthOf(client.buildDmxPacket([]))).toBe(2)
	})

	it('writes channel values from channel 1 and clamps them', () => {
		client = new ArtNetClient('127.0.0.1', 1)
		const packet = client.buildDmxPacket([1, 300, -4])
		expect([...packet.subarray(18, 22)]).toEqual([1, 255, 0, 0])
	})

	it('cycles the sequence number through 1-255', () => {
		client = new ArtNetClient('127.0.0.1', 1)
		const sequences: number[] = []
		for (let i = 0; i < 256; i++) sequences.push(client.buildDmxPacket([0, 0]).readUInt8(12))
		expect(sequences[0]).toBe(1)
		expect(sequences[254]).toBe(255)
		expect(sequences[255]).toBe(1)
	})
})
