import React, { useEffect, useRef, useState, useCallback } from 'react';
import { loadModel, extractMetrics } from '../lib/posture';
import { saveSession } from '../lib/storage';
import * as poseDetection from '@tensorflow-models/pose-detection';
import { Camera, AlertTriangle, Check, ShieldAlert, Play, Square, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { SessionData, PostureMetrics } from '../types';
import { v4 as uuidv4 } from 'uuid'; // need to add this or use crypto.randomUUID

type AppState = 'initializing' | 'ready' | 'calibrating' | 'tracking';
type PostureStatus = 'good' | 'bad' | 'unknown';

const SLOUCH_THRESHOLD_DEGREES = 15; 

export function CameraView() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const detectorRef = useRef<poseDetection.PoseDetector | null>(null);
  const loopRef = useRef<number | null>(null);

  const [state, setState] = useState<AppState>('initializing');
  const [status, setStatus] = useState<PostureStatus>('unknown');
  
  const [baseline, setBaseline] = useState<PostureMetrics | null>(null);
  
  // Tracking
  const timeMetricsRef = useRef({
    startMs: Date.now(),
    goodMs: 0,
    badMs: 0,
    lastTickMs: Date.now(),
    consecutiveBadMs: 0,
    lastNotificationMs: 0
  });

  const [sessionDisplay, setSessionDisplay] = useState({ goodSecs: 0, badSecs: 0 });

  const notifyUser = useCallback((title: string, body: string) => {
    // Attempt standard notification
    if (typeof Notification !== 'undefined') {
      if (Notification.permission === 'granted') {
        new Notification(title, { body });
      } else if (Notification.permission !== 'denied') {
        Notification.requestPermission().then(permission => {
          if (permission === 'granted') {
            new Notification(title, { body });
          }
        });
      }
    }
    
    // Fallback audio beep
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, ctx.currentTime);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      osc.start();
      osc.stop(ctx.currentTime + 0.3);
    } catch (e) {
      // Audio context might be restricted, ignore silently.
    }
  }, []);

  const initCamera = async () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play();
            // Start the initialization sequence
            startEngine();
          };
        }
      } catch (err) {
        console.error("Error accessing the camera: ", err);
      }
    }
  };

  const startEngine = async () => {
    try {
      const detector = await loadModel();
      detectorRef.current = detector;
      
      // Attempt notification permission eagerly
      if (typeof Notification !== 'undefined' && Notification.permission !== 'granted' && Notification.permission !== 'denied') {
        Notification.requestPermission();
      }

      setState('ready');
    } catch (e: any) {
      console.error(e);
      alert(`Failed to load AI model: ${e.message}. Please check your network or disable adblockers.`);
      setState('initializing');
    }
  };

  useEffect(() => {
    initCamera();
    return () => {
      // Cleanup video stream
      if (videoRef.current?.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach(track => track.stop());
      }
      if (loopRef.current) {
        cancelAnimationFrame(loopRef.current);
      }
    };
  }, []);

  const detectFrame = async () => {
    if (!detectorRef.current || !videoRef.current || state !== 'tracking') return;

    if (videoRef.current.readyState < 2) {
      loopRef.current = requestAnimationFrame(detectFrame);
      return;
    }

    try {
      const poses = await detectorRef.current.estimatePoses(videoRef.current);
      const now = Date.now();
      const dt = now - timeMetricsRef.current.lastTickMs;
      timeMetricsRef.current.lastTickMs = now;

      if (poses.length > 0) {
        const metrics = extractMetrics(poses[0]);
        if (metrics && baseline) {
          // Eval heuristics
          // Forward head posture means the neck angle increases further from vertical
          const isSlouching = metrics.neckAngle > (baseline.neckAngle + SLOUCH_THRESHOLD_DEGREES);
          
          if (isSlouching) {
            setStatus('bad');
            timeMetricsRef.current.badMs += dt;
            timeMetricsRef.current.consecutiveBadMs += dt;
          } else {
            setStatus('good');
            timeMetricsRef.current.goodMs += dt;
            timeMetricsRef.current.consecutiveBadMs = 0;
          }

          // Trigger notification if bad > 3 seconds, max 1 every 15 seconds
          if (
            timeMetricsRef.current.consecutiveBadMs > 3000 &&
            (now - timeMetricsRef.current.lastNotificationMs > 15000)
          ) {
            notifyUser("Posture Alert", "Please sit up straight! You've been slouching.");
            timeMetricsRef.current.lastNotificationMs = now;
          }
        } else {
          setStatus('unknown');
        }
      } else {
        setStatus('unknown');
      }

      // Update UI state occasionally
      setSessionDisplay({
        goodSecs: Math.floor(timeMetricsRef.current.goodMs / 1000),
        badSecs: Math.floor(timeMetricsRef.current.badMs / 1000),
      });

    } catch (e) {
      console.error(e);
    }

    loopRef.current = requestAnimationFrame(detectFrame);
  };

  useEffect(() => {
    if (state === 'tracking') {
      timeMetricsRef.current.lastTickMs = Date.now();
      detectFrame();
    } else {
      if (loopRef.current) cancelAnimationFrame(loopRef.current);
    }
  }, [state, baseline]);

  const handleCalibrate = async () => {
    if (!detectorRef.current || !videoRef.current) return;
    setState('calibrating');
    
    // Average 5 frames for a stable baseline
    let frames = 0;
    let sumAngle = 0;
    let successfulFrames = 0;

    const capture = async () => {
      if (frames >= 10 || successfulFrames >= 5) {
        if (successfulFrames === 0) {
          // Fallback or retry
          alert("Couldn't detect posture. Show your side profile clearly.");
          setState('ready');
          return;
        }
        setBaseline({
          neckAngle: sumAngle / successfulFrames
        });
        setState('tracking');
        timeMetricsRef.current = {
          startMs: Date.now(),
          goodMs: 0,
          badMs: 0,
          lastTickMs: Date.now(),
          consecutiveBadMs: 0,
          lastNotificationMs: 0
        };
        return;
      }
      
      const poses = await detectorRef.current!.estimatePoses(videoRef.current!);
      if (poses.length > 0) {
        const metrics = extractMetrics(poses[0]);
        if (metrics) {
          sumAngle += metrics.neckAngle;
          successfulFrames++;
        }
      }
      frames++;
      requestAnimationFrame(capture);
    };
    
    capture();
  };

  const handleStop = () => {
    setState('ready');
    setStatus('unknown');
    
    // Save session
    const totalMs = timeMetricsRef.current.goodMs + timeMetricsRef.current.badMs;
    if (totalMs > 1000) {
       const session: SessionData = {
          id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(),
          date: new Date().toISOString(),
          durationSeconds: Math.floor(totalMs / 1000),
          goodPostureSeconds: Math.floor(timeMetricsRef.current.goodMs / 1000),
          badPostureSeconds: Math.floor(timeMetricsRef.current.badMs / 1000)
       };
       saveSession(session);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto flex flex-col items-center gap-6">
      
      <div className="relative w-full max-w-3xl bg-slate-900 rounded-3xl overflow-hidden aspect-video shadow-2xl border-4 border-white">
        <video 
          ref={videoRef} 
          className="w-full h-full object-cover transform -scale-x-100"
          playsInline
          muted
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent pointer-events-none"></div>

        {/* Alignment Grid Details from Theme */}
        <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none">
          <svg width="400" height="400" viewBox="0 0 100 100" className="text-white">
            <path d="M50,20 L50,80 M30,40 L70,40 M35,60 L65,60" stroke="currentColor" strokeWidth="0.5" fill="none" />
            <circle cx="50" cy="15" r="5" fill="currentColor" />
          </svg>
        </div>
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-[80%] h-[70%] border border-blue-400/30 rounded-lg flex relative">
            <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-1 h-1/2 bg-blue-400/40"></div>
            <div className="absolute top-1/2 left-1/4 w-1/2 h-1 bg-blue-400/40"></div>
          </div>
        </div>
        
        {/* Overlays */}
        {state === 'initializing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900/80 backdrop-blur-sm text-white z-10">
            <Loader2 className="w-10 h-10 animate-spin mb-4 text-blue-400" />
            <p className="font-bold text-lg">Loading AI Models & Camera...</p>
            <p className="text-sm text-slate-400 mt-2 font-medium">Please ensure camera permissions are granted.</p>
          </div>
        )}

        {state === 'calibrating' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-blue-900/60 backdrop-blur-sm text-white z-10">
            <Loader2 className="w-10 h-10 animate-spin mb-4" />
            <p className="font-bold text-lg">Calibrating... Sit up straight!</p>
          </div>
        )}

        {state === 'tracking' && (
          <div className="absolute top-6 left-6 right-6 flex justify-between items-start pointer-events-none z-10">
            <div className="flex flex-col gap-2">
              <span className="px-3 py-1 bg-black/40 backdrop-blur-md text-white text-[10px] uppercase tracking-widest font-bold rounded-md border border-white/10 w-max">
                Webcam Feed
              </span>
              <div className={cn(
                "px-3 py-1 backdrop-blur-md text-[10px] uppercase tracking-widest font-bold rounded-md border w-max flex items-center gap-2",
                status === 'good' ? 'bg-emerald-500/80 text-white border-transparent' :
                status === 'bad' ? 'bg-red-500/80 text-white border-transparent' :
                'bg-blue-500/80 text-white border-transparent'
              )}>
                {status === 'good' && <><Check className="w-3 h-3" /> <span>Perfect Posture</span></>}
                {status === 'bad' && <><AlertTriangle className="w-3 h-3" /> <span>Slouching Detected!</span></>}
                {status === 'unknown' && <><Camera className="w-3 h-3" /> <span>Detecting...</span></>}
              </div>
            </div>

            <div className="flex gap-6 text-white text-right">
               <div>
                  <p className="text-xs opacity-60 uppercase font-bold tracking-tighter">Good</p>
                  <p className="font-mono text-3xl">{sessionDisplay.goodSecs}s</p>
               </div>
               <div>
                  <p className="text-xs opacity-60 uppercase font-bold tracking-tighter">Slouch</p>
                  <p className="font-mono text-3xl tracking-tighter">{sessionDisplay.badSecs}s</p>
               </div>
            </div>
          </div>
        )}
      </div>

      <div className="bg-white p-8 rounded-3xl border border-slate-100 flex flex-col items-center justify-center w-full max-w-3xl text-center">
        {state === 'ready' && (
          <div className="space-y-6 w-full flex flex-col items-center">
            <ShieldAlert className="w-12 h-12 text-blue-600 mx-auto" />
            <div>
              <h2 className="text-xl font-bold text-slate-800">Ready to track</h2>
              <p className="text-slate-500 mt-1 max-w-sm mx-auto text-sm">Sit in your ideal upright posture, face your side to the camera, and calibrate to start tracking.</p>
            </div>
            <button 
              onClick={handleCalibrate}
              className="w-full max-w-sm py-4 bg-slate-900 text-white rounded-2xl font-bold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all flex items-center justify-center space-x-2"
            >
              <Camera className="w-5 h-5" />
              <span>Calibrate & Start</span>
            </button>
          </div>
        )}

        {state === 'tracking' && (
          <div className="space-y-6 w-full flex flex-col items-center">
             <div className="flex items-center justify-center space-x-2 px-3 py-1 bg-green-50 text-green-700 rounded-full text-xs font-semibold border border-green-100 mb-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div> 
                Monitoring Active
             </div>
             <button 
              onClick={handleStop}
              className="w-full max-w-sm py-4 bg-slate-100 text-slate-800 rounded-2xl font-bold text-sm hover:bg-slate-200 active:scale-[0.98] transition-all flex items-center justify-center space-x-2"
            >
              <Square className="w-4 h-4" />
              <span>End Session</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
