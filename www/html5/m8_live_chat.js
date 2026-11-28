/* 100% Zero-Storage, Zero-Polling WebSocket Live Chat client.
 * Uses the existing role=CHAT WebSocket channel:
 * - 0 bytes stored on server disk or server RAM.
 * - 0 background polling timers (idle bandwidth = 0 B/s).
 */
import {encodeFrame} from './sixcube.js';

export const LIVE_CHAT_SEND_ID = 60020;
export const LIVE_CHAT_PUSH_ID = 60021;
const MAX_UI_LINES = 35;

export function encodeLiveChatSend(channel, text) {
  const bytes = new TextEncoder().encode(JSON.stringify({channel, text}));
  return encodeFrame(LIVE_CHAT_SEND_ID, bytes);
}

export function decodeLiveChatPacket(frame) {
  if (frame?.msgId !== LIVE_CHAT_PUSH_ID) return null;
  try {
    const raw = new TextDecoder().decode(frame.payload);
    const message = JSON.parse(raw);
    if (!message || typeof message !== 'object') return null;
    return {msgId: LIVE_CHAT_PUSH_ID, type: 'liveChatPush', message};
  } catch {
    return null;
  }
}

export class LiveChatClient {
  constructor() {
    this.messages = [];
    this.seq = 0;
    this.clearedSeq = {world: 0, room: 0, battle: 0};
    this.listeners = new Set();
    this.getContext = () => null;
    this.wsSender = null;
    this.serverSupported = null;
    this.localFallbackNotified = false;
    this.localSeq = 900000;
  }

  bindContext(fn) {
    this.getContext = fn;
  }

  bindTransport({sendFrame = null, supported = null} = {}) {
    this.wsSender = sendFrame;
    if (supported !== null) this.serverSupported = Boolean(supported);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  notify(newMessages = []) {
    for (const listener of this.listeners) {
      try {
        listener(this.messages, newMessages);
      } catch {
        // Keep other listeners healthy.
      }
    }
  }

  currentChannels(ctx) {
    if (!ctx?.ready) return {room: '', team: '', battle: ''};
    const camp = ctx.camp || 1;
    const room = ctx.roomId ? `room:${ctx.roomId}` : '';
    const team = ctx.roomId ? `room:${ctx.roomId}:team:${camp}` : `team:camp:${camp}`;
    const battle = ctx.sceneId ? `battle:${ctx.sceneId}:${camp}` : '';
    return {room, team, battle};
  }

  receivePush(msg) {
    if (!msg || typeof msg.channel !== 'string') return;
    const ctx = this.getContext?.() || {};
    const {room, team, battle} = this.currentChannels(ctx);
    // Discard messages meant for other rooms or other battle camps immediately
    if (msg.channel !== 'world' && msg.channel !== room && msg.channel !== team && msg.channel !== battle) {
      return;
    }
    this.ingest([msg]);
  }

  ingest(list) {
    if (!Array.isArray(list) || !list.length) return [];
    const seen = new Set(this.messages.map(m => m.id));
    const added = [];
    for (const item of list) {
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      this.messages.push(item);
      added.push(item);
      if (typeof item.id === 'number' && item.id < 900000 && item.id > this.seq) {
        this.seq = item.id;
      }
    }
    if (this.messages.length > MAX_UI_LINES) {
      this.messages.splice(0, this.messages.length - MAX_UI_LINES);
    }
    if (added.length) this.notify(added);
    return added;
  }

  messagesFor(tab = 'all') {
    const ctx = this.getContext?.() || {};
    const {room, team, battle} = this.currentChannels(ctx);
    return this.messages.filter(m => {
      const isWorld = m.channel === 'world';
      const isRoom = Boolean(room && m.channel === room);
      const isTeam = Boolean((team && m.channel === team) || (battle && m.channel === battle) || String(m.channel).includes(':team:') || String(m.channel).startsWith('team:'));
      if (tab === 'all') {
        if (isWorld) return m.id > (this.clearedSeq.world || 0);
        if (isRoom) return m.id > (this.clearedSeq.room || 0);
        if (isTeam) return m.id > (this.clearedSeq.team || 0);
        return false;
      }
      if (tab === 'team') return isTeam && m.id > (this.clearedSeq.team || 0);
      if (tab === 'room') return isRoom && m.id > (this.clearedSeq.room || 0);
      if (tab === 'battle') return isTeam && m.id > (this.clearedSeq.battle || 0);
      if (tab === 'world') return isWorld && m.id > (this.clearedSeq.world || 0);
      return false;
    });
  }

  clearScope(scope = 'world') {
    const top = this.messages.reduce((mx, m) => Math.max(mx, Number(m.id) || 0), this.seq);
    if (scope === 'all') {
      this.clearedSeq.world = top;
      this.clearedSeq.room = top;
      this.clearedSeq.team = top;
    } else {
      this.clearedSeq[scope] = top;
    }
    this.notify([]);
  }

  pushLocalEcho(channel, scope, text, ctx) {
    const msg = {
      id: ++this.localSeq,
      channel,
      scope,
      accountId: ctx?.accountId || 0,
      sender: ctx?.name || 'Bạn',
      vipLevel: ctx?.vipLevel || 0,
      text,
      localOnly: true,
    };
    const batch = [msg];
    if (!this.localFallbackNotified) {
      this.localFallbackNotified = true;
      batch.push({
        id: ++this.localSeq,
        channel,
        scope,
        accountId: 0,
        sender: 'Hệ thống',
        vipLevel: 0,
        text: 'Khởi động lại Choi_Online.bat khi tiện để truyền chat trực tiếp qua WebSocket (0B lưu trữ).',
        system: true,
      });
    }
    this.ingest(batch);
    return {ok: true, message: msg};
  }

  async send(scope = 'world', rawText = '') {
    const text = String(rawText || '').trim().slice(0, 120);
    if (!text) return {ok: false, message: 'Tin nhắn trống.'};
    const ctx = this.getContext?.() || {};
    const {room, team, battle} = this.currentChannels(ctx);
    const channel = scope === 'team' ? (battle || team || `team:camp:${ctx?.camp || 1}`)
      : scope === 'room' ? (room || 'world')
      : scope === 'battle' ? (battle || team || 'world')
      : 'world';
    const actualScope = channel === 'world' ? 'world' : (channel.includes(':team:') || channel.startsWith('team:') || channel.startsWith('battle:')) ? 'team' : channel.startsWith('room:') ? 'room' : 'battle';

    if (this.serverSupported === true && typeof this.wsSender === 'function') {
      try {
        const sent = this.wsSender(encodeLiveChatSend(channel, text));
        if (sent !== false) return {ok: true};
      } catch {
        // Fallback below if socket unavailable
      }
    }

    if (this.serverSupported === false || typeof fetch !== 'function') {
      return this.pushLocalEcho(channel, actualScope, text, ctx);
    }

    try {
      const res = await fetch('/api/chat/send', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({channel, text}),
      });
      if (res.status === 404) {
        this.serverSupported = false;
        return this.pushLocalEcho(channel, actualScope, text, ctx);
      }
      const data = await res.json();
      if (!data?.ok) return {ok: false, message: data?.message || 'Chưa gửi được tin nhắn.'};
      if (data.message) this.ingest([data.message]);
      return {ok: true, message: data.message};
    } catch {
      return this.pushLocalEcho(channel, actualScope, text, ctx);
    }
  }
}

export const liveChat = new LiveChatClient();
