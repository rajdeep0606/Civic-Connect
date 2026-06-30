import React, { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { Badge } from "../components/ui/badge";
import { collection, query, orderBy, limit, getDocs } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { Trophy, Medal, Star, Sparkles, Award, Shield } from "lucide-react";
import { Skeleton } from "../components/ui/skeleton";
import { motion } from "motion/react";
import { getLevelInfo } from "../contexts/AuthContext";

export default function Leaderboard() {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchLeaderboard = async () => {
      try {
        const q = query(collection(db, "users"), orderBy("points", "desc"), limit(10));
        const snapshot = await getDocs(q);
        const usersData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setUsers(usersData);
      } catch (error) {
        console.error("Error fetching leaderboard:", error);
        handleFirestoreError(error, OperationType.GET, "users");
      } finally {
        setLoading(false);
      }
    };

    fetchLeaderboard();
  }, []);

  // Split podium users and remaining leaders
  const podiumUsers = users.slice(0, 3);
  const listUsers = users.slice(3);

  // Re-order podium as 2nd (Silver), 1st (Gold), 3rd (Bronze) for visual perfection!
  const getVisualPodium = () => {
    const visual = [];
    if (podiumUsers[1]) visual.push({ user: podiumUsers[1], rank: 2, style: "silver" });
    if (podiumUsers[0]) visual.push({ user: podiumUsers[0], rank: 1, style: "gold" });
    if (podiumUsers[2]) visual.push({ user: podiumUsers[2], rank: 3, style: "bronze" });
    return visual;
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto w-full space-y-8 flex-1 font-sans">
      
      {/* Title section */}
      <div className="text-center mb-6">
        <motion.h1 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl font-black tracking-tight text-slate-900 inline-flex items-center gap-3"
        >
          <Trophy className="w-10 h-10 text-amber-500 animate-bounce" />
          Community Leaderboard
        </motion.h1>
        <p className="text-slate-500 mt-2 max-w-xl mx-auto text-sm font-semibold">
          Honoring the exemplary citizens reporting issues and validating solutions to keep our cities safe.
        </p>
      </div>

      {loading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 h-64">
            <Skeleton className="rounded-3xl h-full w-full" />
            <Skeleton className="rounded-3xl h-full w-full" />
            <Skeleton className="rounded-3xl h-full w-full" />
          </div>
          <Skeleton className="h-48 rounded-3xl w-full" />
        </div>
      ) : (
        <div className="space-y-8">
          
          {/* Top 3 podium display grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-4">
            {getVisualPodium().map(({ user: u, rank, style }) => {
              const uLvl = getLevelInfo(u.points || 0);
              
              const isGold = rank === 1;
              const isSilver = rank === 2;
              
              return (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, scale: 0.9, y: 30 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ type: "spring", damping: 15, delay: rank * 0.15 }}
                  className={`relative rounded-3xl p-6 text-center border-2 shadow-lg flex flex-col justify-between overflow-hidden ${
                    isGold 
                      ? "bg-gradient-to-b from-amber-50 to-amber-100/50 border-amber-400 md:h-[320px] shadow-amber-200" 
                      : isSilver 
                        ? "bg-gradient-to-b from-slate-50 to-slate-100/50 border-slate-300 md:h-[280px] shadow-slate-200" 
                        : "bg-gradient-to-b from-orange-50 to-orange-100/50 border-orange-300 md:h-[260px] shadow-orange-200"
                  }`}
                >
                  {/* Decorative ambient spark */}
                  {isGold && (
                    <div className="absolute top-2 right-2 bg-amber-400 text-white p-1 rounded-full animate-pulse">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  )}

                  {/* Rank circle */}
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-sm mx-auto shadow-sm ${
                    isGold ? "bg-amber-400 text-amber-950" : isSilver ? "bg-slate-300 text-slate-800" : "bg-orange-300 text-orange-950"
                  }`}>
                    {rank === 1 ? "1st" : rank === 2 ? "2nd" : "3rd"}
                  </div>

                  {/* Avatar section */}
                  <div className="mt-3 relative inline-block mx-auto">
                    <Avatar className={`w-20 h-20 border-4 shadow-md bg-white ${
                      isGold ? "border-amber-400" : isSilver ? "border-slate-300" : "border-orange-300"
                    }`}>
                      <AvatarImage src={u.photoUrl || u.photoURL || ""} className="object-cover" />
                      <AvatarFallback className="text-2xl font-black text-slate-500 bg-slate-100">
                        {(u.name || u.displayName || "U").charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  </div>

                  {/* Name and Level stats */}
                  <div className="mt-3">
                    <h3 className="font-black text-slate-800 text-lg leading-snug truncate">
                      {u.name || u.displayName || "Anonymous"}
                    </h3>
                    <p className="text-[10px] uppercase font-bold tracking-wider text-slate-400 mt-0.5 flex items-center justify-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-indigo-500" />
                      Lv. {uLvl.level} - {uLvl.name}
                    </p>
                  </div>

                  {/* Score badge */}
                  <div className={`mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl mx-auto text-xs font-black shadow-md ${
                    isGold ? "bg-amber-500 text-white shadow-amber-500/20" : "bg-slate-700 text-white"
                  }`}>
                    <Star className="w-4 h-4 fill-current" />
                    <span>{u.points || 0} Points</span>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Leaderboard Table (4-10th) */}
          <Card className="shadow-md border-slate-100 rounded-3xl overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 p-5">
              <CardTitle className="text-base font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Award className="w-5 h-5 text-indigo-600" />
                Remaining Standings
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="divide-y divide-slate-100">
                {listUsers.map((u, index) => {
                  const rank = index + 4;
                  const uLvl = getLevelInfo(u.points || 0);

                  return (
                    <motion.div 
                      key={u.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      className="flex items-center gap-4 p-4 md:px-6 transition-all hover:bg-slate-50"
                    >
                      {/* Rank Column */}
                      <span className="w-8 font-black text-slate-400 text-sm text-center">
                        #{rank}
                      </span>
                      
                      {/* Avatar Column */}
                      <Avatar className="w-11 h-11 border border-slate-100 shadow-sm bg-slate-50">
                        <AvatarImage src={u.photoUrl || u.photoURL || ""} className="object-cover" />
                        <AvatarFallback className="font-black text-slate-500">
                          {(u.name || u.displayName || "U").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      
                      {/* User Info Column */}
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-800 truncate leading-snug">
                          {u.name || u.displayName}
                        </h3>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                            Lv. {uLvl.level} - {uLvl.name}
                          </span>
                          {u.badges && u.badges[0] && (
                            <Badge variant="outline" className="text-[9px] py-px px-1.5 bg-slate-50 text-slate-500 border-slate-200">
                              {u.badges[0]}
                            </Badge>
                          )}
                        </div>
                      </div>
                      
                      {/* Score Column */}
                      <div className="text-right flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-100 bg-white shadow-sm font-black text-indigo-600 text-xs shrink-0">
                        <Star className="w-3.5 h-3.5 fill-indigo-50 text-indigo-500" />
                        <span>{u.points || 0} pts</span>
                      </div>
                    </motion.div>
                  );
                })}

                {users.length === 0 && (
                  <div className="p-12 text-center text-slate-400 font-bold uppercase tracking-widest text-xs">
                    No active community records yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

        </div>
      )}
    </div>
  );
}
