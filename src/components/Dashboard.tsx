import React, { useMemo } from 'react';
import { getSessions } from '../lib/storage';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from 'recharts';
import { Clock, Activity, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';

export function Dashboard() {
  const sessions = getSessions();

  const data = useMemo(() => {
    return sessions.map((session, index) => {
      const goodPercent = session.durationSeconds > 0 
        ? Math.round((session.goodPostureSeconds / session.durationSeconds) * 100)
        : 0;
      return {
        name: format(new Date(session.date), 'MMM d, h:mm a'),
        Good: parseFloat((session.goodPostureSeconds / 60).toFixed(1)),
        Slouching: parseFloat((session.badPostureSeconds / 60).toFixed(1)),
        goodPercent
      };
    });
  }, [sessions]);

  const totalTimeSeconds = sessions.reduce((acc, curr) => acc + curr.durationSeconds, 0);
  const totalGoodSeconds = sessions.reduce((acc, curr) => acc + curr.goodPostureSeconds, 0);
  const averageGoodPercent = totalTimeSeconds > 0 ? Math.round((totalGoodSeconds / totalTimeSeconds) * 100) : 0;

  if (sessions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-slate-500">
        <Activity className="w-16 h-16 mb-4 text-slate-300" />
        <h2 className="text-xl font-medium mb-2">No data yet</h2>
        <p className="max-w-md text-center">Complete a posture tracking session to see your progress dashboard.</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-3xl border border-slate-100 flex items-center space-x-4">
          <div className="p-4 bg-blue-50 text-blue-600 rounded-2xl">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Total Tracked Time</h3>
            <p className="text-4xl font-black text-slate-800">{(totalTimeSeconds / 60).toFixed(1)} <span className="text-lg font-normal text-slate-500">min</span></p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 flex items-center space-x-4">
          <div className="p-4 bg-emerald-50 text-emerald-600 rounded-2xl">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Avg Good Posture</h3>
            <p className="text-4xl font-black text-slate-800">{averageGoodPercent}<span className="text-lg font-normal text-slate-500">%</span></p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-slate-100 flex items-center space-x-4">
          <div className="p-4 bg-violet-50 text-violet-600 rounded-2xl">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-1">Total Sessions</h3>
            <p className="text-4xl font-black text-slate-800">{sessions.length}</p>
          </div>
        </div>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-slate-100 flex-1 flex flex-col">
        <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-6">Posture History (Minutes)</h3>
        <div className="flex-1 w-full min-h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }} dy={10} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: '#94a3b8', fontSize: 12, fontWeight: 500 }} dx={-10} />
              <Tooltip 
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{ borderRadius: '16px', border: '1px solid #f1f5f9', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)', fontWeight: 500 }}
              />
              <Legend wrapperStyle={{ paddingTop: '20px', fontWeight: 500, fontSize: '13px' }} iconType="circle" />
              <Bar dataKey="Good" stackId="a" fill="#2563eb" radius={[0, 0, 4, 4]} maxBarSize={48} />
              <Bar dataKey="Slouching" stackId="a" fill="#cbd5e1" radius={[4, 4, 0, 0]} maxBarSize={48} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
