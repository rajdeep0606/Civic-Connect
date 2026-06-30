import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth, getLevelInfo } from '../../contexts/AuthContext';
import logo from '../../../assets/logo.png';
import { Home, Map, PlusCircle, Trophy, User, LogOut, BarChart3, AlertTriangle } from 'lucide-react';
import { Button } from '../ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { Toaster } from '../ui/sonner';
import ThemeToggle from '../ThemeToggle';

export default function AppLayout() {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navItems = [
    { icon: Home, label: 'Dashboard', path: '/' },
    { icon: Map, label: 'Map View', path: '/map' },
    { icon: PlusCircle, label: 'Report Issue', path: '/report' },
    { icon: BarChart3, label: 'Insights', path: '/insights' },
    { icon: Trophy, label: 'Leaderboard', path: '/leaderboard' },
    { icon: User, label: 'Profile', path: '/profile' },
  ];

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900 overflow-hidden font-sans text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-emerald-700 dark:bg-gradient-to-b dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 p-6 text-white shrink-0 border-r dark:border-slate-850/30 shadow-xl transition-all duration-300">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-10 h-10 bg-white dark:bg-slate-850 rounded-xl flex items-center justify-center text-emerald-700 dark:text-indigo-400 shadow-lg">
            <img src={logo} alt="Logo" className="w-8 h-8 object-contain" />
          </div>
          <span className="text-xl font-bold tracking-tight">CivicConnect</span>
        </div>
        
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 p-3 rounded-xl transition-all hover:scale-[1.02] duration-200 ${
                  isActive
                    ? 'bg-emerald-800/50 dark:bg-indigo-600/20 font-medium border border-emerald-600/30 dark:border-indigo-500/30 text-white dark:text-indigo-300 shadow-sm'
                    : 'hover:bg-emerald-600/50 dark:hover:bg-slate-800/40 opacity-80 hover:opacity-100 text-white dark:text-slate-300'
                }`
              }
            >
              <item.icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {user && (
          <div className="mt-auto bg-emerald-800/40 dark:bg-slate-850/50 p-4 rounded-2xl border border-emerald-600/20 dark:border-slate-800/40">
            <div className="flex items-center gap-3 mb-3">
              <Avatar className="w-10 h-10 border-2 border-white dark:border-indigo-500/30 shadow-sm bg-blue-100 text-blue-600 flex items-center justify-center font-bold">
                <AvatarImage src={profile?.photoUrl || user.photoURL || ''} className="object-cover" />
                <AvatarFallback className="bg-transparent text-white">{(profile?.name || user.displayName || 'U').charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="overflow-hidden">
                <p className="text-sm font-bold truncate">{profile?.name || user.displayName || 'Guest'}</p>
                <p className="text-[10px] uppercase tracking-wider text-emerald-200 dark:text-indigo-300 font-black truncate">
                  Lv. {profile?.level || 1} - {getLevelInfo(profile?.points || 0).name}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs mb-3">
              <span className="text-emerald-100 dark:text-slate-450">Current Points</span>
              <span className="bg-white dark:bg-slate-800 text-emerald-700 dark:text-indigo-400 px-2 py-0.5 rounded-lg font-bold">{profile?.points || 0} pts</span>
            </div>
            <Button variant="ghost" className="w-full justify-start text-emerald-100 dark:text-slate-400 hover:text-white dark:hover:text-slate-200 hover:bg-emerald-700/50 dark:hover:bg-slate-800/40 h-8 text-xs p-2" onClick={handleLogout}>
              <LogOut className="w-3.5 h-3.5 mr-2" />
              Log out
            </Button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        {/* Absolute floating Theme Toggle in top-right */}
        <div className="absolute top-4 right-4 z-50">
          <ThemeToggle />
        </div>
        <div className="flex-1 overflow-y-auto pb-16 md:pb-0">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 w-full bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-around items-center h-16 px-2 z-50">
        {navItems.slice(0, 5).map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center w-full h-full space-y-1 ${
                isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`
            }
          >
            <item.icon className="w-5 h-5" />
            <span className="text-[10px] font-medium">{item.label}</span>
          </NavLink>
        ))}
        <NavLink
            to="/profile"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center w-full h-full space-y-1 ${
                isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 hover:text-slate-800 dark:hover:text-slate-100'
              }`
            }
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] font-medium">Profile</span>
          </NavLink>
      </nav>
      
      <Toaster position="top-center" richColors />
    </div>
  );
}
