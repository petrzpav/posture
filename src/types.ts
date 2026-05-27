export interface SessionData {
  id: string;
  date: string;
  durationSeconds: number;
  goodPostureSeconds: number;
  badPostureSeconds: number;
}

export interface PostureMetrics {
  neckAngle: number;
}

export type AppView = 'camera' | 'dashboard';
