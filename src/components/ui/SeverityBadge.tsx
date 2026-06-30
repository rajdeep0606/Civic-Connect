import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Badge } from './badge';

export interface SeverityBadgeProps {
  severity: number | string | undefined;
  showScore?: boolean;
}

export const getSeverityInfo = (severity: number | string | undefined) => {
  const numSev = typeof severity === 'string' ? 5 : (severity || 5);
  
  if (numSev >= 9) return { label: 'CRITICAL', color: 'bg-red-500', textColor: 'text-white', icon: AlertTriangle };
  if (numSev >= 7) return { label: 'HIGH', color: 'bg-orange-500', textColor: 'text-white', icon: AlertTriangle };
  if (numSev >= 4) return { label: 'MEDIUM', color: 'bg-amber-400', textColor: 'text-slate-900', icon: AlertTriangle };
  return { label: 'LOW', color: 'bg-emerald-500', textColor: 'text-white', icon: AlertTriangle };
};

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, showScore = true }) => {
  const info = getSeverityInfo(severity);
  const numSev = typeof severity === 'string' ? 5 : (severity || 5);

  return (
    <Badge 
      variant="outline" 
      className={`font-black border-none shadow-md text-[9px] uppercase tracking-wider rounded-lg px-2.5 py-1 ${info.color} ${info.textColor} flex items-center gap-1`}
    >
      <info.icon className="w-3 h-3" />
      <span>{info.label}</span>
      {showScore && <span className="font-normal opacity-80">{numSev}/10</span>}
    </Badge>
  );
};
