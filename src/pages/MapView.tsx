import React, { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { collection, query, onSnapshot } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { useNavigate } from "react-router-dom";
import { Badge } from "../components/ui/badge";
import { SeverityBadge } from "../components/ui/SeverityBadge";
import { Button } from "../components/ui/button";
import { Map as MapIcon, X, Check, Users, Sparkles, AlertCircle, Eye, MapPin } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { useAuth } from "../contexts/AuthContext";

// Fix standard Leaflet icon paths
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png",
  iconUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png",
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
});

// Helper for dynamic category marker colored icons
const createIcon = (color: string) => new L.Icon({
  iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-${color}.png`,
  shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Map severity to leaflet colored markers
const getMarkerColor = (severity: number): string => {
  const sev = Number(severity || 5);
  if (sev >= 8) return "red";       // Critical
  if (sev >= 5) return "orange";    // Moderate
  if (sev >= 3) return "yellow";    // Low
  return "green";                  // Minor
};

// Component to dynamically adjust map view when center changes
function MapController({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    if (center) {
      map.setView(center, 13, { animate: true, duration: 1.2 });
    }
  }, [center, map]);
  return null;
}

export default function MapView() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [mapCenter, setMapCenter] = useState<[number, number]>([40.7128, -74.0060]); // Default NYC
  const [hasCentered, setHasCentered] = useState(false);

  // Real-time Firestore database sync listener
  useEffect(() => {
    const q = query(collection(db, "reports"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const reports: any[] = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })).filter((issue: any) => issue.latitude && issue.longitude);
      setIssues(reports);
      setLoading(false);

      if (!hasCentered) {
        setHasCentered(true);
        // Try user's last reported location
        if (user) {
          const myReports = reports.filter((r: any) => r.reporterId === user.uid);
          if (myReports.length > 0) {
            myReports.sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
            setMapCenter([myReports[0].latitude, myReports[0].longitude]);
            return;
          }
        }

        // Try geolocation
        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setMapCenter([pos.coords.latitude, pos.coords.longitude]);
            },
            () => {
              // Fallback to first report in DB
              if (reports.length > 0) {
                setMapCenter([reports[0].latitude, reports[0].longitude]);
              }
            }
          );
        } else if (reports.length > 0) {
          setMapCenter([reports[0].latitude, reports[0].longitude]);
        }
      }
    }, (error) => {
      console.error("Firestore sync error in MapView:", error);
      setLoading(false);
      handleFirestoreError(error, OperationType.GET, "reports");
    });

    return () => unsubscribe();
  }, [user, hasCentered]);

  const handleMarkerClick = (report: any) => {
    setSelectedReport(report);
    setMapCenter([report.latitude, report.longitude]);
  };

  return (
    <div className="flex flex-col h-full w-full relative overflow-hidden font-sans bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Inline animations styling */}
      <style>{`
        @keyframes dropBounce {
          0% { transform: translateY(-70px); opacity: 0; }
          50% { transform: translateY(8px); opacity: 1; }
          75% { transform: translateY(-4px); }
          100% { transform: translateY(0); }
        }
        .animate-marker {
          animation: dropBounce 0.75s cubic-bezier(0.175, 0.885, 0.32, 1.275) both;
        }
        .custom-tile-pane {
          filter: grayscale(10%) contrast(105%) brightness(98%);
        }
      `}</style>

      {/* Header bar */}
      <div className="p-4 md:px-8 md:py-5 bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 z-10 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <MapIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400 animate-pulse" />
            Interactive Community Map
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Real-time localized hazards and public works statuses.</p>
        </div>
        
        {/* Severity Legend */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs bg-slate-50 dark:bg-slate-800 p-2.5 rounded-xl border border-slate-100 dark:border-slate-700 shadow-inner">
          <span className="font-extrabold text-slate-400 dark:text-slate-300 mr-1 text-[10px] uppercase tracking-wider">Severity Legend:</span>
          <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-rose-500"></div> Critical (8-10)</div>
          <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-amber-500"></div> Moderate (5-7)</div>
          <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-yellow-500"></div> Low (3-4)</div>
          <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full bg-emerald-500"></div> Minor (1-2)</div>
        </div>
      </div>
      
      {/* Map Stage */}
      <div className="flex-1 relative z-0 w-full h-full">
        <MapContainer center={mapCenter} zoom={13} className="w-full h-full custom-tile-pane">
          <MapController center={mapCenter} />
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          />
          
          {!loading && issues.map((issue) => {
            const color = getMarkerColor(issue.severity);
            const icon = createIcon(color);
            
            return (
              <Marker 
                key={issue.id} 
                position={[issue.latitude, issue.longitude]}
                icon={icon}
                eventHandlers={{
                  click: () => handleMarkerClick(issue)
                }}
              >
              </Marker>
            );
          })}
        </MapContainer>
        
        {/* Loading Spinner overlay */}
        {loading && (
          <div className="absolute inset-0 z-[400] bg-white/60 flex items-center justify-center backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-600 border-t-transparent"></div>
              <p className="text-sm font-black text-indigo-900 uppercase tracking-widest">Loading Map Assets...</p>
            </div>
          </div>
        )}

        {/* Material 3 Sliding Bottom Sheet */}
        <AnimatePresence>
          {selectedReport && (
            <motion.div
              initial={{ y: "100%", opacity: 0.8 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: "100%", opacity: 0.8 }}
              transition={{ type: "spring", damping: 25, stiffness: 220 }}
              className="absolute bottom-0 left-0 right-0 z-[1000] bg-white dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 shadow-[0_-12px_30px_rgba(15,23,42,0.15)] dark:shadow-[0_-12px_30px_rgba(0,0,0,0.5)] rounded-t-[2.5rem] md:max-w-xl md:mx-auto pb-6"
            >
              {/* Drag bar indicator */}
              <div className="w-12 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto my-3.5" />

              <button 
                onClick={() => setSelectedReport(null)}
                className="absolute top-4 right-4 p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white rounded-full transition-colors"
                id="btn-close-bottomsheet"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="px-6 md:px-8 space-y-4">
                <div className="flex gap-4 items-start">
                  {/* Photo Preview */}
                  {selectedReport.imageUrl ? (
                    <img 
                      src={selectedReport.imageUrl} 
                      alt={selectedReport.title} 
                      className="w-24 h-24 object-cover rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm shrink-0 animate-pulse-slow" 
                    />
                  ) : (
                    <div className="w-24 h-24 bg-slate-100 dark:bg-slate-800 border dark:border-slate-700 rounded-2xl flex items-center justify-center shrink-0">
                      <MapIcon className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                    </div>
                  )}

                  {/* Identity & Status */}
                  <div className="space-y-1 overflow-hidden">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <Badge variant="secondary" className="bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-extrabold border border-indigo-100 dark:border-indigo-900/30 text-[10px] rounded-lg">
                        {selectedReport.category}
                      </Badge>
                      <Badge className={`text-[10px] font-extrabold rounded-lg ${
                        selectedReport.status === 'Resolved' ? 'bg-emerald-600' : 'bg-amber-500'
                      }`}>
                        {selectedReport.status || 'Reported'}
                      </Badge>
                    </div>
                    <h3 className="font-black text-lg text-slate-800 dark:text-white tracking-tight leading-snug truncate">{selectedReport.title}</h3>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                      <Users className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500" />
                      <span>Reported by: <span className="text-slate-700 dark:text-slate-250 font-bold">{selectedReport.reporterName || 'Citizen'}</span></span>
                    </div>
                  </div>
                </div>

                {/* AI Summary Block */}
                {selectedReport.summary && (
                  <div className="bg-indigo-50/40 dark:bg-indigo-950/20 p-3.5 rounded-2xl border border-indigo-100/30 dark:border-indigo-900/30 flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-indigo-500 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-semibold italic">
                      &ldquo;{selectedReport.summary}&rdquo;
                    </p>
                  </div>
                )}

                {/* Detail Metrics Grid */}
                <div className="grid grid-cols-2 gap-4 bg-slate-50/50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-800 text-xs">
                  <div className="space-y-0.5">
                    <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[9px]">Severity Rating</span>
                    <SeverityBadge severity={selectedReport.severity} />
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider text-[9px]">Community Validations</span>
                    <p className="font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      {selectedReport.validationCount || 0} Votes
                    </p>
                  </div>
                </div>

                {/* Navigation Button */}
                <div className="pt-2">
                  <Button 
                    onClick={() => navigate(`/issue/${selectedReport.id}`)}
                    className="w-full bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white font-black rounded-2xl py-3.5 flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all"
                  >
                    <Eye className="w-4 h-4" />
                    View Full Community Report
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
