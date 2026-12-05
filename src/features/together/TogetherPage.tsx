import { useEffect, useRef, useState } from 'react';
import { Copy, Radio, Send, Users } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { Track } from '../../types/music';

interface ChatMsg {
  sender: string;
  text: string;
  ts: number;
}

interface SyncPayload {
  type: 'sync' | 'chat';
  track?: Track;
  position?: number;
  isPlaying?: boolean;
  sender?: string;
  text?: string;
}

const NOSTR_RELAYS = ['wss://relay.damus.io', 'wss://nos.lol'];

async function deriveAesKey(roomCode: string): Promise<CryptoKey> {
  const raw = new TextEncoder().encode(`blackwhole-together:${roomCode}`);
  const hash = await crypto.subtle.digest('SHA-256', raw);
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function encryptSignal(roomCode: string, payload: unknown): Promise<string> {
  const key = await deriveAesKey(roomCode);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return btoa(String.fromCharCode(...combined));
}

async function decryptSignal<T>(roomCode: string, b64: string): Promise<T | null> {
  try {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const iv = bin.slice(0, 12);
    const data = bin.slice(12);
    const key = await deriveAesKey(roomCode);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return JSON.parse(new TextDecoder().decode(plain)) as T;
  } catch {
    return null;
  }
}

export default function TogetherPage() {
  const { code: routeCode } = useParams();
  const navigate = useNavigate();

  const [roomCode, setRoomCode] = useState(
    routeCode || Math.random().toString(36).slice(2, 8).toUpperCase(),
  );
  const [role, setRole] = useState<'host' | 'guest'>(routeCode ? 'guest' : 'host');
  const [hostControlsOnly, setHostControlsOnly] = useState(true);
  const [status, setStatus] = useState('Not connected');
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [lastHostSync, setLastHostSync] = useState<{ track: Track; position: number } | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const socketsRef = useRef<WebSocket[]>([]);
  const peerIdRef = useRef(Math.random().toString(36).slice(2, 10));

  const userName = useSettingsStore((s) => s.settings.appearance.userName);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const seek = usePlayerStore((s) => s.seek);
  const showToast = usePlayerStore((s) => s.showToast);

  const cleanup = () => {
    dcRef.current?.close();
    pcRef.current?.close();
    socketsRef.current.forEach((ws) => ws.close());
    socketsRef.current = [];
  };

  useEffect(() => () => cleanup(), []);

  const shareUrl = `${location.origin}${location.pathname}#/together/${roomCode}`;

  const sendDataChannel = (payload: SyncPayload) => {
    if (dcRef.current?.readyState === 'open') {
      dcRef.current.send(JSON.stringify(payload));
    }
  };

  const handleIncomingDc = (raw: string) => {
    try {
      const msg = JSON.parse(raw) as SyncPayload;
      if (msg.type === 'chat' && msg.text) {
        setMessages((prev) => [
          ...prev,
          { sender: msg.sender ?? 'Peer', text: msg.text!, ts: Date.now() },
        ]);
      } else if (msg.type === 'sync' && msg.track) {
        setLastHostSync({ track: msg.track, position: msg.position ?? 0 });
        if (role === 'guest' || !hostControlsOnly) {
          void playTrack(msg.track, [msg.track], 0, msg.isPlaying ?? true, msg.position ?? 0);
        }
      }
    } catch {
      // ignore malformed
    }
  };

  const connectRoom = async (asRole: 'host' | 'guest') => {
    cleanup();
    setRole(asRole);
    setStatus(`Connecting via encrypted Nostr signaling for room ${roomCode}…`);
    navigate(`/together/${roomCode}`, { replace: true });

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    pcRef.current = pc;

    const bindChannel = (dc: RTCDataChannel) => {
      dcRef.current = dc;
      dc.onopen = () => {
        setStatus(`Connected in room ${roomCode} (WebRTC P2P encrypted)`);
      };
      dc.onmessage = (ev) => handleIncomingDc(String(ev.data));
      dc.onclose = () => setStatus('Peer disconnected');
    };

    if (asRole === 'host') {
      bindChannel(pc.createDataChannel('blackwhole-sync'));
    } else {
      pc.ondatachannel = (ev) => bindChannel(ev.channel);
    }

    const gatherComplete = () =>
      new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve();
        const check = () => {
          if (pc.iceGatheringState === 'complete') {
            pc.removeEventListener('icegatheringstatechange', check);
            resolve();
          }
        };
        pc.addEventListener('icegatheringstatechange', check);
        setTimeout(resolve, 2500);
      });

    // Subscribe to Nostr kind-20000 ephemeral signaling tag for this room
    const tag = `bw-room-${roomCode}`;
    const publishSignal = async (signalBody: unknown) => {
      const cipher = await encryptSignal(roomCode, {
        from: peerIdRef.current,
        body: signalBody,
      });
      // Lightweight unsigned relay broadcast envelope using public WebSocket relay where accepted,
      // or direct REQ/EVENT pairing
      for (const ws of socketsRef.current) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify([
              'EVENT',
              {
                id: peerIdRef.current.padEnd(64, '0').slice(0, 64),
                pubkey: peerIdRef.current.padEnd(64, 'a').slice(0, 64),
                created_at: Math.floor(Date.now() / 1000),
                kind: 20000,
                tags: [['t', tag]],
                content: cipher,
                sig: ''.padEnd(128, '0'),
              },
            ]),
          );
        }
      }
    };

    NOSTR_RELAYS.forEach((relayUrl) => {
      try {
        const ws = new WebSocket(relayUrl);
        socketsRef.current.push(ws);
        ws.onopen = async () => {
          ws.send(JSON.stringify(['REQ', tag, { kinds: [20000], '#t': [tag], limit: 10 }]));
          if (asRole === 'host') {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            await gatherComplete();
            await publishSignal({ kind: 'offer', sdp: pc.localDescription });
            setStatus(`Waiting for guest in room ${roomCode}…`);
          }
        };
        ws.onmessage = async (ev) => {
          try {
            const arr = JSON.parse(String(ev.data)) as unknown[];
            if (arr[0] !== 'EVENT') return;
            const event = arr[2] as { content?: string };
            if (!event?.content) return;
            const decrypted = await decryptSignal<{
              from: string;
              body: { kind: 'offer' | 'answer'; sdp: RTCSessionDescriptionInit };
            }>(roomCode, event.content);
            if (!decrypted || decrypted.from === peerIdRef.current) return;

            if (decrypted.body.kind === 'offer' && asRole === 'guest') {
              await pc.setRemoteDescription(decrypted.body.sdp);
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              await gatherComplete();
              await publishSignal({ kind: 'answer', sdp: pc.localDescription });
            } else if (decrypted.body.kind === 'answer' && asRole === 'host') {
              if (!pc.currentRemoteDescription) {
                await pc.setRemoteDescription(decrypted.body.sdp);
              }
            }
          } catch {
            // ignore non-matching messages
          }
        };
      } catch {
        // relay blocked
      }
    });
  };

  const broadcastSync = () => {
    if (!currentTrack) {
      showToast('Play a track first to sync');
      return;
    }
    sendDataChannel({
      type: 'sync',
      track: currentTrack,
      position: currentTime,
      isPlaying,
    });
    showToast('Sent sync pulse to room');
  };

  const handleCatchUp = () => {
    if (!lastHostSync) return;
    void playTrack(lastHostSync.track, [lastHostSync.track], 0, true, lastHostSync.position);
    seek(lastHostSync.position);
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    const msg: ChatMsg = { sender: userName || 'Listener', text: chatInput.trim(), ts: Date.now() };
    setMessages((prev) => [...prev, msg]);
    sendDataChannel({ type: 'chat', sender: msg.sender, text: msg.text });
    setChatInput('');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-36 lg:pb-24">
      <header className="flex items-center gap-3">
        <Users className="h-6 w-6" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Listen Together</h1>
          <p className="text-xs text-[var(--bw-text-secondary)]">
            Peer-to-peer WebRTC DataChannel rooms with encrypted Nostr relay signaling
          </p>
        </div>
      </header>

      <div className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            aria-label="Room code"
            className="w-36 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-4 py-2 text-center text-sm font-bold tracking-widest"
          />
          <button
            type="button"
            onClick={() => void connectRoom('host')}
            className="rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
          >
            Host Room
          </button>
          <button
            type="button"
            onClick={() => void connectRoom('guest')}
            className="rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bw-bg-hover)]"
          >
            Join Room
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(shareUrl);
              showToast('Copied room invite link');
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-2 text-xs"
          >
            <Copy className="h-3.5 w-3.5" /> Share Link
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--bw-text-secondary)]">Status: {status}</span>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={hostControlsOnly}
              onChange={(e) => setHostControlsOnly(e.target.checked)}
            />
            Host-only playback control
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={broadcastSync}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border-strong)] px-4 py-1.5 text-xs font-medium"
          >
            <Radio className="h-3.5 w-3.5" /> Sync Current Track
          </button>
          {lastHostSync && (
            <button
              type="button"
              onClick={handleCatchUp}
              className="rounded-full bg-[var(--bw-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--bw-accent-fg)]"
            >
              Catch Up ({lastHostSync.track.title})
            </button>
          )}
        </div>
      </div>

      {/* Room Chat */}
      <section className="space-y-3 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--bw-text-muted)]">
          Room Chat
        </h2>
        <div className="h-48 space-y-2 overflow-y-auto rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg)] p-3 text-xs">
          {messages.length === 0 ? (
            <p className="text-[var(--bw-text-muted)]">No messages yet.</p>
          ) : (
            messages.map((m, i) => (
              <div key={i}>
                <strong>{m.sender}:</strong> {m.text}
              </div>
            ))
          )}
        </div>
        <form onSubmit={sendChat} className="flex gap-2">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            placeholder="Say something to the room…"
            className="flex-1 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-4 py-2 text-xs"
          />
          <button
            type="submit"
            aria-label="Send message"
            className="rounded-full bg-[var(--bw-accent)] p-2.5 text-[var(--bw-accent-fg)]"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      </section>
    </div>
  );
}
