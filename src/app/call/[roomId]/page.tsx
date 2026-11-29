"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Mic, MicOff, Video, VideoOff, PhoneOff, PhoneCall } from "lucide-react";

export default function PortalCallPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);

  const roomId = String(params.roomId || "room");
  const isVideo = searchParams.get("mode") === "VIDEO";
  const contactName = searchParams.get("name") || "Telegram Subscriber";

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(isVideo);
  const [seconds, setSeconds] = useState(0);
  const [mediaError, setMediaError] = useState("");

  useEffect(() => {
    let activeStream: MediaStream | null = null;
    navigator.mediaDevices
      ?.getUserMedia({ audio: true, video: isVideo })
      .then((s) => {
        activeStream = s;
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
        }
      })
      .catch((err) => {
        setMediaError(err.message || "Microphone/camera permission denied");
      });

    const timer = setInterval(() => setSeconds((p) => p + 1), 1000);
    return () => {
      clearInterval(timer);
      activeStream?.getTracks().forEach((t) => t.stop());
    };
  }, [isVideo]);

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

  const endCall = () => {
    stream?.getTracks().forEach((t) => t.stop());
    router.push("/contacts");
  };

  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-6 text-center">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <PhoneCall className="w-3.5 h-3.5 animate-pulse" />
            {isVideo ? "In-Portal Video Call" : "In-Portal Voice Call"}
          </span>
          <span className="font-mono">
            {mins}:{secs}
          </span>
        </div>

        <div className="relative aspect-video bg-slate-950 rounded-2xl overflow-hidden flex items-center justify-center border border-slate-800">
          {isVideo && camOn && !mediaError ? (
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-20 h-20 rounded-full bg-[#B26CFF] flex items-center justify-center text-2xl font-bold">
                {contactName[0] || "T"}
              </div>
              <p className="font-semibold text-sm">{contactName}</p>
              <p className="text-xs text-slate-400">Session: {roomId}</p>
            </div>
          )}
        </div>

        {mediaError && (
          <p className="text-xs text-amber-400 bg-amber-950/50 border border-amber-800 rounded-xl p-2.5">
            {mediaError}
          </p>
        )}

        <div className="flex items-center justify-center gap-4">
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

          <button
            onClick={endCall}
            className="px-6 py-3.5 rounded-full bg-rose-600 hover:bg-rose-700 font-semibold text-sm flex items-center gap-2"
          >
            <PhoneOff className="w-5 h-5" /> End Call
          </button>
        </div>
      </div>
    </div>
  );
}

