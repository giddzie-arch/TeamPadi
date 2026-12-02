import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video as VideoIcon,
  VideoOff,
  Users,
  X,
} from 'lucide-react';
import api from '../api/client';
import type { CallSession, CallType, CallParticipant } from '../types';

interface CallCenterProps {
  currentUserId?: number | null;
}

interface StartCallDetail {
  projectId: number;
  type: CallType;
  scope: 'group' | 'direct';
  targetUserId?: number;
}

interface IncomingSignal {
  id: number;
  from_user_id: number;
  type: 'offer' | 'answer' | 'ice';
  payload: unknown;
}

const iceServers: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:global.stun.twilio.com:3478'] },
];

const turnUrl = import.meta.env.VITE_TURN_URL;
if (turnUrl) {
  iceServers.push({
    urls: turnUrl,
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  });
}

const initialsOf = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

const formatElapsed = (seconds: number) => {
  const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
  const secs = (seconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
};

const LocalVideo: React.FC<{ stream: MediaStream | null }> = ({ stream }) => {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);

  return <video ref={ref} autoPlay muted playsInline className="h-full w-full object-cover" />;
};

const RemoteVideo: React.FC<{ stream: MediaStream }> = ({ stream }) => {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);

  return <video ref={ref} autoPlay playsInline className="h-full w-full object-cover" />;
};

const AvatarTile: React.FC<{ name: string; label?: string; size?: 'sm' | 'lg' }> = ({
  name,
  label,
  size = 'lg',
}) => (
  <div className="h-full w-full flex flex-col items-center justify-center gap-2 bg-slate-800">
    <div
      className={`rounded-full bg-blue-600 text-white font-bold flex items-center justify-center ${
        size === 'lg' ? 'h-16 w-16 text-lg' : 'h-10 w-10 text-xs'
      }`}
    >
      {initialsOf(name)}
    </div>
    <p className={`text-slate-300 ${size === 'lg' ? 'text-xs' : 'text-[10px]'}`}>
      {label ?? name}
    </p>
  </div>
);

export const CallCenter: React.FC<CallCenterProps> = ({ currentUserId }) => {
  const [incoming, setIncoming] = useState<CallSession | null>(null);
  const [call, setCall] = useState<CallSession | null>(null);
  const [participants, setParticipants] = useState<CallParticipant[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<number, MediaStream>>({});
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const callRef = useRef<CallSession | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<number, RTCPeerConnection>>(new Map());
  const initiatingRef = useRef<Set<number>>(new Set());
  const pendingIceRef = useRef<Map<number, RTCIceCandidateInit[]>>(new Map());
  const dismissedRef = useRef<Set<number>>(new Set());
  const signalBusyRef = useRef(false);
  const currentUserIdRef = useRef<number | null>(currentUserId ?? null);

  useEffect(() => {
    currentUserIdRef.current = currentUserId ?? null;
  }, [currentUserId]);

  const adoptCall = useCallback((data: CallSession) => {
    callRef.current = data;
    setCall(data);
    setParticipants(data.participants.filter((p) => p.status === 'joined'));
  }, []);

  const sendSignal = useCallback(
    async (toUserId: number, type: 'offer' | 'answer' | 'ice', payload: unknown) => {
      const active = callRef.current;
      if (!active) return;
      try {
        await api.post(`/calls/${active.id}/signals`, {
          to_user_id: toUserId,
          type,
          payload,
        });
      } catch {
        // Transient signaling failures are retried by the connection itself.
      }
    },
    [],
  );

  const closePeer = useCallback((peerUserId: number) => {
    const pc = peersRef.current.get(peerUserId);
    if (pc) {
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.close();
      peersRef.current.delete(peerUserId);
    }
    initiatingRef.current.delete(peerUserId);
    pendingIceRef.current.delete(peerUserId);
    setRemoteStreams((prev) => {
      if (!(peerUserId in prev)) return prev;
      const next = { ...prev };
      delete next[peerUserId];
      return next;
    });
  }, []);

  const createPeer = useCallback(
    (peerUserId: number): RTCPeerConnection => {
      const existing = peersRef.current.get(peerUserId);
      if (existing) return existing;

      const pc = new RTCPeerConnection({ iceServers });
      const stream = localStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(peerUserId, 'ice', event.candidate.toJSON());
        }
      };

      pc.ontrack = (event) => {
        const [remote] = event.streams;
        if (!remote) return;
        setRemoteStreams((prev) => ({ ...prev, [peerUserId]: remote }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          try {
            pc.restartIce();
          } catch {
            // Older browsers may not support restartIce; ignore.
          }
        }
      };

      peersRef.current.set(peerUserId, pc);
      return pc;
    },
    [sendSignal],
  );

  const initiateOffer = useCallback(
    async (peerUserId: number) => {
      if (initiatingRef.current.has(peerUserId)) return;
      initiatingRef.current.add(peerUserId);
      try {
        const pc = createPeer(peerUserId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await sendSignal(peerUserId, 'offer', { type: offer.type, sdp: offer.sdp });
      } catch {
        initiatingRef.current.delete(peerUserId);
        closePeer(peerUserId);
      }
    },
    [createPeer, sendSignal, closePeer],
  );

  const handleSignal = useCallback(
    async (signal: IncomingSignal) => {
      const from = signal.from_user_id;

      if (signal.type === 'offer') {
        const pc = createPeer(from);
        await pc.setRemoteDescription(
          new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit),
        );

        const queued = pendingIceRef.current.get(from) ?? [];
        for (const candidate of queued) {
          try {
            await pc.addIceCandidate(candidate);
          } catch {
            // Late candidates can be safely ignored.
          }
        }
        pendingIceRef.current.delete(from);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendSignal(from, 'answer', { type: answer.type, sdp: answer.sdp });
        return;
      }

      if (signal.type === 'answer') {
        const pc = peersRef.current.get(from);
        if (pc) {
          await pc.setRemoteDescription(
            new RTCSessionDescription(signal.payload as RTCSessionDescriptionInit),
          );

          const queued = pendingIceRef.current.get(from) ?? [];
          for (const candidate of queued) {
            try {
              await pc.addIceCandidate(candidate);
            } catch {
              // Late candidates can be safely ignored.
            }
          }
          pendingIceRef.current.delete(from);
        }
        return;
      }

      const candidate = signal.payload as RTCIceCandidateInit;
      const pc = peersRef.current.get(from);
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(candidate);
        } catch {
          // Ignore stale ICE candidates.
        }
      } else {
        const queued = pendingIceRef.current.get(from) ?? [];
        queued.push(candidate);
        pendingIceRef.current.set(from, queued);
      }
    },
    [createPeer, sendSignal],
  );

  const syncPeers = useCallback(
    (data: CallSession) => {
      const selfUserId = currentUserIdRef.current;
      if (selfUserId == null) return;

      const joined = data.participants.filter((p) => p.status === 'joined');
      setParticipants(joined);

      // Never negotiate before local media is ready.
      if (!localStreamRef.current) return;

      const self = joined.find((p) => p.user_id === selfUserId);
      if (!self) return;

      joined.forEach((peer) => {
        if (peer.user_id === selfUserId) return;
        if (peersRef.current.has(peer.user_id)) return;
        // The participant who joined later (higher participant id) makes the offer.
        if (self.id > peer.id) {
          void initiateOffer(peer.user_id);
        }
      });

      Array.from(peersRef.current.keys()).forEach((peerUserId) => {
        if (!joined.some((p) => p.user_id === peerUserId)) {
          closePeer(peerUserId);
        }
      });
    },
    [initiateOffer, closePeer],
  );

  const cleanupMedia = useCallback(() => {
    Array.from(peersRef.current.keys()).forEach(closePeer);
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;
    setLocalStream(null);
    setRemoteStreams({});
    setStatus('idle');
  }, [closePeer]);

  const ensureMedia = useCallback(async (type: CallType) => {
    if (localStreamRef.current) return localStreamRef.current;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Audio and video need a secure connection (HTTPS or localhost).');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: type === 'video' ? { width: { ideal: 640 }, height: { ideal: 480 } } : false,
    });

    localStreamRef.current = stream;
    setLocalStream(stream);
    return stream;
  }, []);

  const openCall = useCallback(
    async (data: CallSession) => {
      setError('');
      setNotice('');
      setStatus('connecting');

      try {
        await ensureMedia(data.type);
        adoptCall(data);
        setCamOn(data.type === 'video');
        setMicOn(true);
        setStatus('connected');
        syncPeers(data);
      } catch (err: any) {
        setError(err?.message || 'Camera or microphone permission was denied.');
        cleanupMedia();
        callRef.current = null;
        setCall(null);
        try {
          await api.post(`/calls/${data.id}/leave`);
        } catch {
          // The call may already be gone.
        }
      }
    },
    [adoptCall, ensureMedia, syncPeers, cleanupMedia],
  );

  const startCall = useCallback(
    async (detail: StartCallDetail) => {
      if (callRef.current) return;
      setError('');
      try {
        const { data } = await api.post<CallSession>(`/projects/${detail.projectId}/calls`, {
          type: detail.type,
          scope: detail.scope,
          target_user_id: detail.targetUserId ?? null,
        });
        await openCall(data);
      } catch (err: any) {
        setError(err.response?.data?.message || 'Could not start the call.');
      }
    },
    [openCall],
  );

  const joinCall = useCallback(
    async (callId: number) => {
      if (callRef.current) return;
      setError('');
      try {
        const { data } = await api.post<CallSession>(`/calls/${callId}/join`);
        await openCall(data);
      } catch (err: any) {
        setError(err.response?.data?.message || 'Could not join the call.');
      }
    },
    [openCall],
  );

  const acceptIncoming = useCallback(async () => {
    if (!incoming) return;
    const callId = incoming.id;
    setIncoming(null);
    await joinCall(callId);
  }, [incoming, joinCall]);

  const declineIncoming = useCallback(async () => {
    if (!incoming) return;
    const callId = incoming.id;
    dismissedRef.current.add(callId);
    setIncoming(null);
    try {
      await api.post(`/calls/${callId}/decline`);
    } catch {
      // It may have already been cancelled.
    }
  }, [incoming]);

  const hangUp = useCallback(async () => {
    const active = callRef.current;
    if (active) {
      const isInitiator = active.initiated_by === currentUserIdRef.current;
      const action = active.scope === 'group' && isInitiator ? 'end' : 'leave';
      try {
        await api.post(`/calls/${active.id}/${action}`);
      } catch {
        // Leaving locally still works if the call already ended.
      }
    }
    cleanupMedia();
    callRef.current = null;
    setCall(null);
    setIncoming(null);
  }, [cleanupMedia]);

  useEffect(() => {
    const onStart = (event: Event) => {
      const detail = (event as CustomEvent<StartCallDetail>).detail;
      void startCall(detail);
    };
    const onJoin = (event: Event) => {
      const detail = (event as CustomEvent<{ callId: number }>).detail;
      void joinCall(detail.callId);
    };

    window.addEventListener('call:start', onStart);
    window.addEventListener('call:join', onJoin);
    return () => {
      window.removeEventListener('call:start', onStart);
      window.removeEventListener('call:join', onJoin);
    };
  }, [startCall, joinCall]);

  // Watch for an incoming direct call.
  useEffect(() => {
    if (currentUserId == null) return;

    let alive = true;
    const tick = async () => {
      if (callRef.current) return;
      try {
        const { data } = await api.get<CallSession[]>('/calls/active');
        if (!alive) return;
        const ring = data.find(
          (item) =>
            item.scope === 'direct' &&
            item.status === 'ringing' &&
            item.target_user_id === currentUserId &&
            !dismissedRef.current.has(item.id),
        );
        setIncoming(ring ?? null);
      } catch {
        // Ignore polling errors.
      }
    };

    tick();
    const timer = window.setInterval(tick, 4000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [currentUserId, call?.id]);

  // Keep call state and participant list fresh.
  useEffect(() => {
    const activeId = call?.id;
    if (!activeId) return;

    let alive = true;
    const poll = async () => {
      try {
        const { data } = await api.get<CallSession>(`/calls/${activeId}`);
        if (!alive) return;
        if (data.status === 'ended') {
          cleanupMedia();
          callRef.current = null;
          setCall(null);
          setNotice('Call ended.');
          window.setTimeout(() => setNotice(''), 3000);
          return;
        }
        callRef.current = data;
        setCall(data);
        syncPeers(data);
      } catch {
        // Ignore transient polling failures.
      }
    };

    poll();
    const timer = window.setInterval(poll, 3000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [call?.id, cleanupMedia, syncPeers]);

  // Exchange WebRTC offers/answers/ICE candidates.
  useEffect(() => {
    const activeId = call?.id;
    if (!activeId) return;

    let alive = true;
    const tick = async () => {
      if (signalBusyRef.current) return;
      signalBusyRef.current = true;
      try {
        const { data } = await api.get<IncomingSignal[]>(`/calls/${activeId}/signals`);
        if (!alive) return;
        for (const signal of data) {
          await handleSignal(signal);
        }
      } catch {
        // Ignore transient signal polling failures.
      } finally {
        signalBusyRef.current = false;
      }
    };

    tick();
    const timer = window.setInterval(tick, 1200);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [call?.id, handleSignal]);

  // Elapsed timer
  useEffect(() => {
    if (!call) {
      setElapsed(0);
      return;
    }
    const start = call.started_at ? new Date(call.started_at).getTime() : Date.now();
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [call?.id, call?.started_at]);

  // Release hardware if the dashboard unmounts.
  useEffect(
    () => () => {
      Array.from(peersRef.current.keys()).forEach(closePeer);
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [closePeer],
  );

  const toggleMic = () => {
    const next = !micOn;
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = next;
    });
    setMicOn(next);
  };

  const toggleCam = () => {
    const next = !camOn;
    localStreamRef.current?.getVideoTracks().forEach((track) => {
      track.enabled = next;
    });
    setCamOn(next);
  };

  const remoteParticipants = call
    ? participants.filter((p) => p.user_id !== currentUserId)
    : [];

  return (
    <>
      {notice && (
        <div className="fixed top-5 right-5 z-[80] bg-slate-900 text-white text-xs px-4 py-2.5 rounded-lg shadow-lg">
          {notice}
        </div>
      )}

      {error && !call && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[80] bg-red-600 text-white text-xs px-4 py-2.5 rounded-lg shadow-lg">
          {error}
          <button onClick={() => setError('')} className="ml-2 font-bold">×</button>
        </div>
      )}

      {incoming && !call && (
        <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center">
            <div className="h-16 w-16 mx-auto rounded-full bg-blue-600 text-white font-bold text-xl flex items-center justify-center">
              {initialsOf(incoming.initiator?.name ?? 'Teammate')}
            </div>
            <h2 className="mt-3 text-base font-bold text-gray-900">
              {incoming.initiator?.name ?? 'A teammate'} is calling
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              {incoming.project?.name} · {incoming.type} call
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                onClick={declineIncoming}
                className="py-2.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-semibold hover:bg-gray-200 flex items-center justify-center gap-1.5"
              >
                <PhoneOff size={14} /> Decline
              </button>
              <button
                onClick={acceptIncoming}
                className="py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 flex items-center justify-center gap-1.5"
              >
                <Phone size={14} /> Accept
              </button>
            </div>
          </div>
        </div>
      )}

      {call && (
        <div className="fixed inset-0 z-[70] bg-slate-950/97 text-white flex flex-col">
          <header className="px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                {call.project?.name} · {call.scope === 'group' ? 'Group' : 'Direct'} {call.type} call
              </h2>
              <p className="text-[11px] text-slate-400 flex items-center gap-2">
                <Users size={11} /> {participants.length} connected
                {status === 'connecting' && ' · connecting…'}
                {status === 'connected' && ` · ${formatElapsed(elapsed)}`}
              </p>
            </div>
            <button
              onClick={hangUp}
              className="text-slate-400 hover:text-white"
              title="Close call"
            >
              <X size={18} />
            </button>
          </header>

          <main className="flex-1 min-h-0 p-4 overflow-y-auto">
            <div
              className={`grid gap-3 h-full auto-rows-fr ${
                remoteParticipants.length <= 1
                  ? 'grid-cols-1'
                  : remoteParticipants.length <= 4
                  ? 'grid-cols-2'
                  : 'grid-cols-2 md:grid-cols-3'
              }`}
            >
              {remoteParticipants.length === 0 ? (
                <div className="bg-slate-900 rounded-xl border border-slate-800 flex flex-col items-center justify-center min-h-[220px]">
                  <div className="h-5 w-5 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
                  <p className="text-xs text-slate-400 mt-3">
                    {call.scope === 'direct' ? 'Waiting for the other person…' : 'Waiting for teammates to join…'}
                  </p>
                </div>
              ) : (
                remoteParticipants.map((participant) => {
                  const stream = remoteStreams[participant.user_id];
                  const hasVideo = Boolean(
                    stream && stream.getVideoTracks().some((track) => track.readyState === 'live'),
                  );
                  return (
                    <div
                      key={participant.user_id}
                      className="relative bg-slate-900 rounded-xl border border-slate-800 overflow-hidden min-h-[160px]"
                    >
                      {stream ? <RemoteVideo stream={stream} /> : null}
                      {!hasVideo && (
                        <div className="absolute inset-0">
                          <AvatarTile name={participant.user?.name ?? 'Teammate'} />
                        </div>
                      )}
                      <span className="absolute bottom-2 left-2 text-[10px] bg-black/60 px-2 py-0.5 rounded-full">
                        {participant.user?.name ?? 'Teammate'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </main>

          <div className="px-4 pb-4 flex items-end justify-center gap-3">
            <div className="relative w-32 h-24 rounded-xl overflow-hidden bg-slate-800 border border-slate-700 shrink-0">
              {call.type === 'video' && camOn && localStream ? (
                <LocalVideo stream={localStream} />
              ) : (
                <AvatarTile name="You" label="You" size="sm" />
              )}
            </div>

            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-full px-3 py-2">
              <button
                onClick={toggleMic}
                className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                  micOn ? 'bg-slate-800 hover:bg-slate-700' : 'bg-red-600 hover:bg-red-700'
                }`}
                title={micOn ? 'Mute microphone' : 'Unmute microphone'}
              >
                {micOn ? <Mic size={17} /> : <MicOff size={17} />}
              </button>

              {call.type === 'video' && (
                <button
                  onClick={toggleCam}
                  className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                    camOn ? 'bg-slate-800 hover:bg-slate-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                  title={camOn ? 'Turn camera off' : 'Turn camera on'}
                >
                  {camOn ? <VideoIcon size={17} /> : <VideoOff size={17} />}
                </button>
              )}

              <button
                onClick={hangUp}
                className="h-10 w-10 rounded-full bg-red-600 hover:bg-red-700 flex items-center justify-center"
                title={call.scope === 'group' && call.initiated_by === currentUserId ? 'End call' : 'Leave call'}
              >
                <PhoneOff size={17} />
              </button>
            </div>

            <div className="w-32 shrink-0" />
          </div>

          {error && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 bg-red-600 text-white text-xs px-4 py-2 rounded-lg shadow-lg">
              {error}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default CallCenter;
