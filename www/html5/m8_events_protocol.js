/* Client transport for server-authoritative events/quests/wheel/giftcodes (60012/60013). */
import {Reader, Writer} from './protocol.js';
import {encodeFrame} from './sixcube.js';

export const EVENTS_REQUEST = 60012;
export const EVENTS_REPLY = 60013;

export function encodeEventsRequest(action, request_id, values = {}) {
  const payload = {v: 1, request_id, action, ...values};
  return encodeFrame(EVENTS_REQUEST, new Writer().string(JSON.stringify(payload)).finish());
}

export function decodeEventsPacket({msgId, payload}) {
  if (msgId !== EVENTS_REPLY) return null;
  const reader = new Reader(payload, msgId);
  const value = JSON.parse(reader.string());
  return {msgId, type: 'playerEvents', playerEvents: value};
}
