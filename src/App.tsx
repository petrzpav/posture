import React, { useState } from 'react';
import { CameraView } from './components/CameraView';
import { Dashboard } from './components/Dashboard';
import { Video, LineChart } from 'lucide-react';
import { cn } from './lib/utils';
import { AppView } from './types';

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('camera');

  return (
    <div className="min-h-screen bg-[#F8F9FA] font-sans text-slate-800 flex flex-col">
      {/* Header */}
      <header className="h-16 px-8 border-b border-slate-200 bg-white flex items-center justify-between shrink-0 sticky top-0 z-10 w-full">
        <div className="max-w-5xl mx-auto w-full flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center relative overflow-hidden">
              <div className="w-1 h-4 bg-white rounded-full rotate-12 absolute"></div>
              <div className="w-1 h-4 bg-white rounded-full -rotate-12 absolute"></div>
            </div>
            <h1 className="font-bold text-xl tracking-tight">ZenPost</h1>
          </div>
          
          <nav className="flex items-center gap-8 text-sm font-medium text-slate-500 h-full">
            <button
              onClick={() => setCurrentView('camera')}
              className={cn(
                "h-16 border-b-2 transition-colors flex items-center gap-2",
                currentView === 'camera' 
                  ? "text-blue-600 border-blue-600" 
                  : "border-transparent hover:text-slate-800"
              )}
            >
              <Video className="w-4 h-4" />
              <span className="hidden sm:inline">Live Monitor</span>
            </button>
            <button
              onClick={() => setCurrentView('dashboard')}
              className={cn(
                "h-16 border-b-2 transition-colors flex items-center gap-2",
                currentView === 'dashboard' 
                  ? "text-blue-600 border-blue-600" 
                  : "border-transparent hover:text-slate-800"
              )}
            >
              <LineChart className="w-4 h-4" />
              <span className="hidden sm:inline">Analytics</span>
            </button>
          </nav>

          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-slate-200 border border-white"></div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 sm:p-8 flex flex-col gap-6">
        {currentView === 'camera' ? <CameraView /> : <Dashboard />}
      </main>
    </div>
  );
}
