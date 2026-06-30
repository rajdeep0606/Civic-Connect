import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { X, ZoomIn, ZoomOut, RotateCcw } from "lucide-react";

interface FullscreenAvatarViewerProps {
  src: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function FullscreenAvatarViewer({ src, isOpen, onClose }: FullscreenAvatarViewerProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  if (!isOpen) return null;

  const handleZoomIn = () => setScale(prev => Math.min(prev + 0.5, 3));
  const handleZoomOut = () => setScale(prev => Math.max(prev - 0.5, 1));
  const handleReset = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] bg-slate-950/95 backdrop-blur-md flex flex-col items-center justify-center p-4">
        {/* Controls Overlay */}
        <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10 text-white">
          <div className="flex gap-2">
            <button 
              onClick={handleZoomIn}
              className="p-2.5 bg-slate-900/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all"
              title="Zoom In"
            >
              <ZoomIn className="w-5 h-5" />
            </button>
            <button 
              onClick={handleZoomOut}
              className="p-2.5 bg-slate-900/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all"
              title="Zoom Out"
            >
              <ZoomOut className="w-5 h-5" />
            </button>
            <button 
              onClick={handleReset}
              className="p-2.5 bg-slate-900/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all"
              title="Reset Zoom & Pan"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
          </div>

          <button 
            onClick={onClose}
            className="p-2.5 bg-slate-900/50 hover:bg-slate-800 border border-slate-700/50 rounded-xl transition-all"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Zoomed Container */}
        <div className="w-full h-full flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing">
          <motion.div
            drag
            dragConstraints={{ left: -150, right: 150, top: -150, bottom: 150 }}
            dragElastic={0.2}
            onDragStart={() => setIsDragging(true)}
            onDragEnd={() => setIsDragging(false)}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale, opacity: 1 }}
            exit={{ scale: 0.8, opacity: 0 }}
            transition={{ type: "spring", damping: 25 }}
            style={{ x: offset.x, y: offset.y }}
            className="max-w-md w-full aspect-square relative"
          >
            <img 
              src={src} 
              alt="Profile Full Size" 
              className="w-full h-full object-cover rounded-3xl border-4 border-white/10 shadow-2xl select-none pointer-events-none"
            />
          </motion.div>
        </div>

        <div className="absolute bottom-4 text-xs font-semibold tracking-wider text-slate-500 uppercase select-none pointer-events-none">
          Drag to Pan • Click Controls to Zoom
        </div>
      </div>
    </AnimatePresence>
  );
}
