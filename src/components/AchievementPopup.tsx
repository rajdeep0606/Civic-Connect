import React, { useEffect } from "react";
import { useAuth } from "../contexts/AuthContext";
import { motion, AnimatePresence } from "motion/react";
import { Trophy, Star, Sparkles, X } from "lucide-react";

export default function AchievementPopup() {
  const { unlockedAchievement, setUnlockedAchievement } = useAuth();

  useEffect(() => {
    if (unlockedAchievement) {
      // Clear popup automatically after 6 seconds
      const timer = setTimeout(() => {
        setUnlockedAchievement(null);
      }, 6000);
      return () => clearTimeout(timer);
    }
  }, [unlockedAchievement, setUnlockedAchievement]);

  if (!unlockedAchievement) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm">
        <motion.div
          initial={{ scale: 0.7, opacity: 0, y: 50 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.8, opacity: 0, y: 30 }}
          transition={{ type: "spring", damping: 15 }}
          className="relative max-w-sm w-full bg-white rounded-3xl p-6 text-center border-4 border-amber-400 shadow-[0_0_40px_rgba(245,158,11,0.4)] overflow-hidden"
        >
          {/* Animated Glow Backdrop */}
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/10 via-yellow-500/5 to-transparent pointer-events-none" />
          
          <button 
            onClick={() => setUnlockedAchievement(null)}
            className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Trophy Header Icon */}
          <div className="relative flex justify-center mb-4">
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: [0, 1.2, 1] }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="w-20 h-20 bg-amber-100 rounded-full flex items-center justify-center border-2 border-amber-400 shadow-md"
            >
              <Trophy className="w-10 h-10 text-amber-500" />
            </motion.div>
            
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 8, ease: "linear" }}
              className="absolute -top-1 -right-1 w-6 h-6 bg-yellow-400 rounded-full flex items-center justify-center shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-white" />
            </motion.div>
          </div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-xs font-semibold text-amber-600 uppercase tracking-widest mb-1"
          >
            🏆 Achievement Unlocked!
          </motion.p>

          <motion.h3
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="text-2xl font-black text-slate-800 tracking-tight mb-2"
          >
            {unlockedAchievement.name}
          </motion.h3>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.6 }}
            className="text-sm text-slate-500 leading-relaxed mb-4 px-2"
          >
            {unlockedAchievement.description}
          </motion.p>

          {/* Points Awarded Badge */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.7, type: "spring" }}
            className="inline-flex items-center gap-2 bg-gradient-to-r from-amber-500 to-yellow-500 text-white font-extrabold text-sm px-4 py-2 rounded-2xl shadow-lg shadow-amber-500/20"
          >
            <Star className="w-4 h-4 fill-white" />
            <span>+{unlockedAchievement.points} Reward Points</span>
          </motion.div>

          {/* Close Action Button */}
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
            className="mt-6"
          >
            <button
              onClick={() => setUnlockedAchievement(null)}
              className="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-2xl transition-all shadow-md active:scale-95"
            >
              Excellent!
            </button>
          </motion.div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
