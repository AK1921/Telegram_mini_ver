"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  PhoneCall,
  Circle,
  Square,
  Maximize2,
  ShieldCheck,
  PhoneIncoming,
  Volume2,
  ArrowLeft,
} from "lucide-react";
import { CallRecordingsHistory } from "@/components/calls/CallRecordingsHistory";
import { startDefaultRingtone, stopDefaultRingtone } from "@/lib/notifications/ringtone";

const STUN_URLS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

export default function PortalCallPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  const roomId = String(params.roomId || "room");
  const isVideo = searchParams.get("mode") === "VIDEO";
  const contactName = searchParams.get("name") || "Telegram Subscriber";
  const contactId = searchParams.get("contactId") || "";
  const isSubscriber = searchParams.get("role") === "subscriber";
  const isInboundCaller = searchParams.get("dir") === "inbound";
  const senderRole = isSubscriber ? "SUBSCRIBER" : "PORTAL";

  const [callState, setCallState] = useState<"INCOMING" | "RINGING" | "CONNECTING" | "CONNECTED" | "ENDED">(
    isSubscriber && !isInboundCaller ? "INCOMING" : "RINGING"
  );
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(isVideo);
  const [seconds, setSeconds] = useState(0);
  const [mediaError, setMediaError] = useState("");
  const [audioBlocked, setAudioBlocked] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [savingRec, setSavingRec] = useState(false);
  const [recStatus, setRecStatus] = useState("");
  const [discussionSummary, setDiscussionSummary] = useState("");
  const [refreshHistoryKey, setRefreshHistoryKey] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const seenSignalsRef = useRef<Set<string>>(new Set());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const recStartRef = useRef<number>(0);
  const autoRecStartedRef = useRef<boolean>(false);
  const connectedSecondsRef = useRef<number>(0);

  const sendSignal = async (signalType: string, payload: any = {}) => {
    await fetch("/api/calls/signal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId, senderRole, signalType, payload }),
    }).catch(() => {});
  };

  // Play default ringtone while waiting on INCOMING call screen
  useEffect(() => {
    if (callState === "INCOMING") {
      startDefaultRingtone();
    } else {
      stopDefaultRingtone();
    }
    return () => stopDefaultRingtone();
  }, [callState]);

  // Call duration timer runs ONLY when call is CONNECTED (accepted)
  useEffect(() => {
    if (callState !== "CONNECTED") return;
    const clock = setInterval(() => {
      setSeconds((p) => {
        const next = p + 1;
        connectedSecondsRef.current = next;
        return next;
      });
    }, 1000);
    return () => clearInterval(clock);
  }, [callState]);

  // WebRTC Peer Connection + Signaling (awaits getUserMedia BEFORE processing Offer/Answer)
  useEffect(() => {
    if (callState === "INCOMING" || callState === "ENDED") return;

    let active = true;
    let localMedia: MediaStream | null = null;
    let signalTimer: ReturnType<typeof setInterval> | null = null;
    const pendingIce: RTCIceCandidateInit[] = [];

    const pc = new RTCPeerConnection({ iceServers: STUN_URLS });
    pcRef.current = pc;

    const remote = new MediaStream();
    setRemoteStream(remote);

    pc.ontrack = (ev) => {
      const tracks = ev.streams[0]?.getTracks() || [ev.track];
      for (const t of tracks) {
        if (!remote.getTracks().some((existing) => existing.id === t.id)) {
          remote.addTrack(t);
        }
      }
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remote;
        remoteVideoRef.current.play().catch(() => {});
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remote;
        remoteAudioRef.current.play().catch(() => setAudioBlocked(true));
      }
      setCallState("CONNECTED");
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate) sendSignal("ICE", { candidate: ev.candidate.toJSON() });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "connected") {
        setCallState("CONNECTED");
      } else if (pc.connectionState === "failed") {
        setMediaError("Direct P2P connection failed (strict firewall/NAT without TURN).");
      }
    };

    const flushIce = async () => {
      while (pendingIce.length > 0 && pc.remoteDescription) {
        const cand = pendingIce.shift();
        if (cand) await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
      }
    };

    const pollSignals = async () => {
      if (!active) return;
      try {
        const res = await fetch(`/api/calls/signal?roomId=${encodeURIComponent(roomId)}`);
        if (!res.ok) return;
        const { signals = [] } = await res.json();
        for (const sig of signals) {
          if (seenSignalsRef.current.has(sig.id) || sig.senderRole === senderRole) continue;
          seenSignalsRef.current.add(sig.id);
          const payload = JSON.parse(sig.payloadJson || "{}");

          if (sig.signalType === "REJECT" || sig.signalType === "END") {
            stopRecording();
            setCallState("ENDED");
          } else if (sig.signalType === "ACCEPT") {
            setCallState((prev) => (prev === "CONNECTED" ? prev : "CONNECTING"));
          } else if (sig.signalType === "OFFER" && payload.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            await flushIce();
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await sendSignal("ANSWER", { sdp: answer });
            setCallState("CONNECTED");
          } else if (sig.signalType === "ANSWER" && payload.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
            await flushIce();
            setCallState("CONNECTED");
          } else if (sig.signalType === "ICE" && payload.candidate) {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
            } else {
              pendingIce.push(payload.candidate);
            }
          }
        }
      } catch {}
    };

    navigator.mediaDevices
      ?.getUserMedia({ audio: true, video: isVideo })
      .then(async (s) => {
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        localMedia = s;
        setStream(s);
        if (localVideoRef.current) localVideoRef.current.srcObject = s;
        // Add ALL local tracks BEFORE creating Offer or Answer so two-way audio/video works
        s.getTracks().forEach((track) => pc.addTrack(track, s));

        if (!isSubscriber) {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: isVideo,
          });
          await pc.setLocalDescription(offer);
          await sendSignal("OFFER", { sdp: offer });
        }

        await pollSignals();
        signalTimer = setInterval(pollSignals, 1200);
      })
      .catch((err) => {
        setMediaError(
          `${err.message || "Microphone/camera permission denied"}. On Android: close any floating bubbles/overlays or tap ⋮ → Open in Chrome, then tap Retry.`
        );
        signalTimer = setInterval(pollSignals, 1500);
      });

    return () => {
      active = false;
      if (signalTimer) clearInterval(signalTimer);
      pc.close();
      localMedia?.getTracks().forEach((t) => t.stop());
    };
  }, [callState === "INCOMING" || callState === "ENDED", isVideo, isSubscriber, roomId]);

  // Automatically start recording once the call is CONNECTED (accepted) on portal side
  useEffect(() => {
    if (callState === "CONNECTED" && stream && !isSubscriber && !autoRecStartedRef.current) {
      autoRecStartedRef.current = true;
      startRecording();
    }
  }, [callState, stream, isSubscriber]);

  useEffect(() => {
    if (!isRecording) return;
    const t = setInterval(() => {
      setRecSeconds(Math.floor((Date.now() - recStartRef.current) / 1000));
    }, 500);
    return () => clearInterval(t);
  }, [isRecording]);

  const startRecording = () => {
    if (!stream || isRecording) return;
    setRecStatus("");
    try {
      const audioCtx = new AudioContext();
      const dest = audioCtx.createMediaStreamDestination();
      if (stream.getAudioTracks().length > 0) {
        audioCtx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(dest);
      }
      if (remoteStream && remoteStream.getAudioTracks().length > 0) {
        audioCtx.createMediaStreamSource(new MediaStream(remoteStream.getAudioTracks())).connect(dest);
      }

      const mixedTracks = [...dest.stream.getAudioTracks()];
      if (isVideo) {
        const videoTrack = remoteStream?.getVideoTracks()[0] || stream.getVideoTracks()[0];
        if (videoTrack) mixedTracks.push(videoTrack);
      }
      const recordStream = new MediaStream(mixedTracks);

      const preferredMime = isVideo
        ? MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : "video/webm"
        : MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";

      const recorder = new MediaRecorder(recordStream, { mimeType: preferredMime });
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        audioCtx.close().catch(() => {});
        const blob = new Blob(chunksRef.current, { type: preferredMime });
        if (blob.size === 0) return;
        const duration = Math.max(
          connectedSecondsRef.current,
          Math.floor((Date.now() - recStartRef.current) / 1000),
          1
        );
        setSavingRec(true);
        try {
          const fd = new FormData();
          fd.append("file", blob, `call-${roomId}.webm`);
          fd.append("roomId", roomId);
          if (contactId) fd.append("contactId", contactId);
          fd.append("contactName", contactName);
          fd.append("mode", isVideo ? "VIDEO" : "AUDIO");
          fd.append("durationSeconds", String(duration));
          fd.append("discussionSummary", discussionSummary);
          const res = await fetch("/api/calls/recordings", { method: "POST", body: fd });
          if (res.ok) {
            setRecStatus(`Recording saved automatically (${duration}s).`);
            setRefreshHistoryKey((k) => k + 1);
          } else {
            setRecStatus("Failed to save recording.");
          }
        } catch {
          setRecStatus("Network error while saving recording.");
        } finally {
          setSavingRec(false);
          setRecSeconds(0);
        }
      };

      recStartRef.current = Date.now();
      recorder.start(1000);
      recorderRef.current = recorder;
      setIsRecording(true);
    } catch (err: any) {
      setRecStatus(err?.message || "Recording is not supported in this browser.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleRetryMedia = async () => {
    setMediaError("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: isVideo });
      setStream(s);
      if (localVideoRef.current) localVideoRef.current.srcObject = s;
      const pc = pcRef.current;
      if (pc) {
        s.getTracks().forEach((track) => pc.addTrack(track, s));
        const offer = await pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: isVideo });
        await pc.setLocalDescription(offer);
        await sendSignal("OFFER", { sdp: offer });
      }
    } catch (err: any) {
      setMediaError(
        `${err?.message || "Permission denied"}. Close any floating bubbles/overlays or tap ⋮ → Open in Chrome.`
      );
    }
  };

  const toggleMic = () => {
    if (!stream) return;
    stream.getAudioTracks().forEach((t) => (t.enabled = !micOn));
    setMicOn(!micOn);
  };

  const toggleCam = () => {
    if (!stream) return;
    stream.getVideoTracks().forEach((t) => (t.enabled = !camOn));
    setCamOn(!camOn);
  };

  const handleAcceptIncoming = async () => {
    await sendSignal("ACCEPT");
    setCallState("CONNECTING");
  };

  const handleRejectIncoming = async () => {
    await sendSignal("REJECT");
    setCallState("ENDED");
  };

  const endCall = async () => {
    stopRecording();
    await sendSignal("END");
    pcRef.current?.close();
    stream?.getTracks().forEach((t) => t.stop());
    setCallState("ENDED");
  };

  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-start py-8 px-4 sm:px-6 space-y-6">
      {/* Always mounted remote audio element so voice is heard in portal & subscriber browser */}
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

      <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 text-center">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
            {isVideo ? "WebRTC Video Call" : "WebRTC Voice Call"} • {callState}
          </span>
          <span className="font-mono text-sm font-bold text-white">
            {mins}:{secs}
          </span>
        </div>

        {callState === "INCOMING" ? (
          <div className="py-10 space-y-5">
            <div className="w-20 h-20 rounded-full bg-[#B26CFF] mx-auto flex items-center justify-center animate-bounce">
              <PhoneIncoming className="w-9 h-9 text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Incoming {isVideo ? "Video" : "Voice"} Call</h2>
              <p className="text-xs text-slate-400 mt-1">Session: {roomId}</p>
            </div>
            <div className="flex items-center justify-center gap-4">
              <button
                onClick={handleRejectIncoming}
                className="px-6 py-3 rounded-full bg-rose-600 hover:bg-rose-700 font-semibold text-sm"
              >
                Decline
              </button>
              <button
                onClick={handleAcceptIncoming}
                className="px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 font-semibold text-sm"
              >
                Accept Call
              </button>
            </div>
          </div>
        ) : callState === "ENDED" ? (
          <div className="py-10 space-y-4">
            <p className="text-lg font-bold text-slate-200">Call Ended</p>
            <p className="text-xs text-slate-400">
              Total Connected Duration: <span className="font-mono text-white">{mins}:{secs}</span>
            </p>
            {savingRec && <p className="text-xs text-amber-400">Saving call recording...</p>}
            {recStatus && <p className="text-xs text-emerald-400">{recStatus}</p>}
            {!isSubscriber && (
              <button
                type="button"
                onClick={() => router.push("/contacts")}
                className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Subscribers
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="relative aspect-video bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center border border-slate-800">
              {isVideo && !mediaError ? (
                <>
                  <video ref={remoteVideoRef} autoPlay playsInline className="w-full h-full object-cover" />
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-32 h-24 object-cover rounded-xl border border-slate-700 absolute bottom-3 right-3 bg-black"
                  />
                  <button
                    type="button"
                    onClick={() => remoteVideoRef.current?.requestFullscreen?.().catch(() => {})}
                    className="absolute top-3 right-3 p-2 rounded-lg bg-slate-900/70 hover:bg-slate-800 text-white"
                    title="Fullscreen"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="w-20 h-20 rounded-full bg-[#B26CFF] flex items-center justify-center text-2xl font-bold">
                    {contactName[0] || "T"}
                  </div>
                  <p className="font-semibold text-sm">{contactName}</p>
                  <p className="text-xs text-slate-400">
                    {callState === "CONNECTED" ? "Connected — Two-Way Audio Active" : `Calling (${callState})...`}
                  </p>
                </div>
              )}
            </div>

            {audioBlocked && (
              <button
                type="button"
                onClick={() => {
                  remoteAudioRef.current?.play().then(() => setAudioBlocked(false)).catch(() => {});
                }}
                className="mx-auto px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-xs font-bold flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" /> Click to Enable Remote Audio
              </button>
            )}

            {isRecording && (
              <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-800 text-xs text-rose-300 flex items-center justify-center gap-2">
                <ShieldCheck className="w-4 h-4 text-rose-400" />
                <span>
                  <strong>Auto-Recording Active ({recSeconds}s)</strong> — Call is being recorded with notice.
                </span>
              </div>
            )}

            {mediaError && (
              <div className="text-xs text-amber-300 bg-amber-950/50 border border-amber-800 rounded-xl p-3 space-y-2">
                <p>{mediaError}</p>
                <button
                  type="button"
                  onClick={handleRetryMedia}
                  className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                >
                  Retry Mic / Camera Permission
                </button>
              </div>
            )}

            {!isSubscriber && (
              <div className="text-left space-y-1.5">
                <label className="text-xs font-medium text-slate-400">
                  Brief Discussion / Matter (saved with recording)
                </label>
                <input
                  type="text"
                  value={discussionSummary}
                  onChange={(e) => setDiscussionSummary(e.target.value)}
                  placeholder="e.g. Discussed order #104, pricing, and delivery slot..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#B26CFF]"
                />
              </div>
            )}

            {recStatus && (
              <p className="text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800 rounded-xl px-3 py-2">
                {recStatus}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                onClick={toggleMic}
                className={`p-3.5 rounded-full transition-colors ${
                  micOn ? "bg-slate-800 hover:bg-slate-700" : "bg-rose-600 hover:bg-rose-700"
                }`}
                title={micOn ? "Mute" : "Unmute"}
              >
                {micOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
              </button>

              {isVideo && (
                <button
                  onClick={toggleCam}
                  className={`p-3.5 rounded-full transition-colors ${
                    camOn ? "bg-slate-800 hover:bg-slate-700" : "bg-rose-600 hover:bg-rose-700"
                  }`}
                  title={camOn ? "Turn camera off" : "Turn camera on"}
                >
                  {camOn ? <Video className="w-5 h-5" /> : <VideoOff className="w-5 h-5" />}
                </button>
              )}

              {!isSubscriber &&
                (!isRecording ? (
                  <button
                    onClick={startRecording}
                    disabled={!stream || savingRec}
                    className="px-5 py-3.5 rounded-full bg-slate-800 hover:bg-slate-700 disabled:opacity-50 font-semibold text-xs flex items-center gap-2 border border-slate-700"
                  >
                    <Circle className="w-4 h-4 fill-rose-500 text-rose-500" />
                    {savingRec ? "Saving..." : "Record Call"}
                  </button>
                ) : (
                  <button
                    onClick={stopRecording}
                    className="px-5 py-3.5 rounded-full bg-amber-600 hover:bg-amber-700 font-semibold text-xs flex items-center gap-2 animate-pulse"
                  >
                    <Square className="w-4 h-4 fill-white" />
                    Stop &amp; Save ({recSeconds}s)
                  </button>
                ))}

              <button
                onClick={endCall}
                className="px-6 py-3.5 rounded-full bg-rose-600 hover:bg-rose-700 font-semibold text-sm flex items-center gap-2"
              >
                <PhoneOff className="w-5 h-5" /> End Call
              </button>
            </div>
          </>
        )}
      </div>

      {!isSubscriber && (
        <div className="w-full max-w-2xl">
          <CallRecordingsHistory refreshKey={refreshHistoryKey} dark />
        </div>
      )}
    </div>
  );
}
