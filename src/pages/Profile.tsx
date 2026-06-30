import React, { useEffect, useState } from "react";
import { useAuth, getLevelInfo } from "../contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { collection, query, where, getDocs, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { formatDistanceToNow } from "date-fns";
import { Trophy, Shield, MapPin, Trash2, Camera, Star, Flame, Calendar, Award, BookOpen, Scale, HelpCircle, ChevronDown, ChevronUp, Loader2, Eye, Sparkles, Settings, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import FullscreenAvatarViewer from "../components/FullscreenAvatarViewer";
import { useNavigate } from "react-router-dom";

export default function Profile() {
  const { user, profile, logout, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"profile" | "levels" | "terms" | "settings">("profile");
  const [myIssues, setMyIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);

  // Profile editing state
  const [editingName, setEditingName] = useState(profile?.name || "");
  const [savingName, setSavingName] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (profile?.name) {
      setEditingName(profile.name);
    }
  }, [profile]);

  // Expandable state for terms & conditions accordion
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    terms: true,
    privacy: false,
    ai: false,
    prototype: false
  });

  const toggleSection = (section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  useEffect(() => {
    if (!user) return;
    
    const fetchMyIssues = async () => {
      try {
        const q = query(collection(db, "reports"), where("reporterId", "==", user.uid));
        const snapshot = await getDocs(q);
        const issuesData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        issuesData.sort((a: any, b: any) => (b.timestamp || 0) - (a.timestamp || 0));
        setMyIssues(issuesData);
      } catch (error) {
        console.error("Error fetching my reports:", error);
        handleFirestoreError(error, OperationType.GET, "reports");
      } finally {
        setLoading(false);
      }
    };

    fetchMyIssues();
  }, [user]);

  const handleProfilePicChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = reader.result as string;
        toast.info("Uploading your profile avatar to Cloudinary...");
        
        const res = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileBase64: base64, resourceType: "image" })
        });

        if (!res.ok) {
          throw new Error("Media storage upload failed");
        }
        
        const data = await res.json();
        
        // Save to Firestore
        const userRef = doc(db, "users", user.uid);
        await updateDoc(userRef, {
          photoUrl: data.url
        });

        toast.success("Avatar updated in Firestore database!");
        await refreshProfile();
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error(error);
      toast.error("Profile picture upload failed. Using fallback.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteIssue = async (id: string) => {
    if (!confirm("Are you sure you want to delete this report?")) return;
    
    try {
      await deleteDoc(doc(db, "reports", id));
      setMyIssues(myIssues.filter(i => i.id !== id));
      toast.success("Report deleted successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete report");
    }
  };

  const handleSaveName = async () => {
    if (!editingName.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    setSavingName(true);
    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, { name: editingName.trim() });
      toast.success("Display name updated successfully!");
      await refreshProfile();
    } catch (err) {
      console.error(err);
      toast.error("Failed to update display name");
    } finally {
      setSavingName(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!confirm("Are you sure you want to remove your profile picture?")) return;
    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, { photoUrl: null });
      toast.success("Profile picture removed successfully!");
      await refreshProfile();
    } catch (err) {
      console.error(err);
      toast.error("Failed to remove profile picture");
    }
  };

  const handleDeleteAccount = async () => {
    const confirmation = prompt("To confirm deletion, please type DELETE below:");
    if (confirmation !== "DELETE") {
      toast.error("Account deletion cancelled or verification phrase incorrect.");
      return;
    }
    
    setDeletingAccount(true);
    toast.loading("Deleting your civic data and media files from database...", { id: "deletion" });
    
    try {
      // 1. Delete all reports of this user
      const reportsQ = query(collection(db, "reports"), where("reporterId", "==", user.uid));
      const reportsSnap = await getDocs(reportsQ);
      for (const d of reportsSnap.docs) {
        await deleteDoc(doc(db, "reports", d.id));
      }

      // 2. Delete user's comments if collection exists
      try {
        const commentsQ = query(collection(db, "comments"), where("userId", "==", user.uid));
        const commentsSnap = await getDocs(commentsQ);
        for (const d of commentsSnap.docs) {
          await deleteDoc(doc(db, "comments", d.id));
        }
      } catch (e) {
        console.log("No comments collection, skipping deletion.");
      }

      // 3. Delete user's validations if collection exists
      try {
        const validationsQ = query(collection(db, "validations"), where("userId", "==", user.uid));
        const validationsSnap = await getDocs(validationsQ);
        for (const d of validationsSnap.docs) {
          await deleteDoc(doc(db, "validations", d.id));
        }
      } catch (e) {
        console.log("No validations collection, skipping deletion.");
      }

      // 4. Delete user's notifications if collection exists
      try {
        const notifsQ = query(collection(db, "notifications"), where("userId", "==", user.uid));
        const notifsSnap = await getDocs(notifsQ);
        for (const d of notifsSnap.docs) {
          await deleteDoc(doc(db, "notifications", d.id));
        }
      } catch (e) {
        console.log("No notifications collection, skipping deletion.");
      }

      // 5. Delete Firestore profile
      await deleteDoc(doc(db, "users", user.uid));

      // 6. Delete auth user
      try {
        await user.delete();
        toast.dismiss("deletion");
        toast.success("Account and all related civic records deleted completely.");
        logout();
        navigate("/login");
      } catch (authErr: any) {
        console.warn("Auth deletion failed, user might need to re-login first:", authErr);
        toast.dismiss("deletion");
        toast.warning("Civic databases wiped, but Auth server requested fresh login. Logged out.");
        logout();
        navigate("/login");
      }
    } catch (error) {
      console.error("Failed to delete account completely:", error);
      toast.dismiss("deletion");
      toast.error("Failed to delete account data fully.");
    } finally {
      setDeletingAccount(false);
    }
  };

  if (!user || !profile) return null;

  const lvlInfo = getLevelInfo(profile.points);
  const nextLevelPoints = lvlInfo.next;
  const prevLevelPoints = lvlInfo.prev;
  const progressPercent = nextLevelPoints === -1 
    ? 100 
    : Math.min(100, Math.max(0, ((profile.points - prevLevelPoints) / (nextLevelPoints - prevLevelPoints)) * 100));

  const levelsList = [
    { lvl: 1, name: "Citizen", pts: "0 Points", rewards: "Access to submit basic civic hazard reports." },
    { lvl: 2, name: "Community Reporter", pts: "100 Points", rewards: "Unlock validated civic feed access." },
    { lvl: 3, name: "Civic Guardian", pts: "250 Points", rewards: "Gain AI verification duplicate-risk insights." },
    { lvl: 4, name: "Neighborhood Protector", pts: "500 Points", rewards: "Multiplied upvote scoring weight." },
    { lvl: 5, name: "City Contributor", pts: "1000 Points", rewards: "Earn high-priority dispatch validation approval." },
    { lvl: 6, name: "Community Hero", pts: "2000 Points", rewards: "Access fast-track authority reporting channel." },
    { lvl: 7, name: "Civic Champion", pts: "3500 Points", rewards: "Custom moderations, exclusive badges & achievements." },
    { lvl: 8, name: "Civic Legend", pts: "5000 Points", rewards: "Hall of fame entry, special moderator visual credentials." },
  ];

  return (
    <div className="p-4 md:p-8 max-w-6xl mx-auto w-full space-y-8 font-sans">
      
      {/* Tab Nav Menu */}
      <div className="flex border-b border-slate-200 gap-2 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab("profile")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all ${
            activeTab === "profile" 
              ? "border-indigo-600 text-indigo-600 font-extrabold" 
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Award className="w-4 h-4" />
          My Profile & Badges
        </button>
        <button
          onClick={() => setActiveTab("levels")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all ${
            activeTab === "levels" 
              ? "border-indigo-600 text-indigo-600 font-extrabold" 
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          Levels & Rewards Guide
        </button>
        <button
          onClick={() => setActiveTab("terms")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all ${
            activeTab === "terms" 
              ? "border-indigo-600 text-indigo-600 font-extrabold" 
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Scale className="w-4 h-4" />
          Terms & Guidelines
        </button>
        <button
          onClick={() => setActiveTab("settings")}
          className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all ${
            activeTab === "settings" 
              ? "border-indigo-600 text-indigo-600 font-extrabold" 
              : "border-transparent text-slate-500 hover:text-slate-800"
          }`}
        >
          <Settings className="w-4 h-4" />
          Settings & Privacy
        </button>
      </div>

      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Left Panel: Avatar Upload & Gamification Summary */}
          <div className="space-y-6 lg:col-span-1">
            <Card className="overflow-hidden border-slate-100 shadow-sm relative">
              <div className="h-28 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500" />
              <CardContent className="px-6 pt-0 pb-6 relative text-center">
                
                {/* Photo with Edit Overlay & Click Fullscreen View */}
                <div className="relative w-28 h-28 mx-auto -mt-14 mb-4 group">
                  <Avatar className="w-full h-full border-4 border-white shadow-md bg-slate-100 cursor-pointer overflow-hidden rounded-full">
                    <AvatarImage src={profile.photoUrl} className="object-cover" />
                    <AvatarFallback className="text-3xl font-black bg-indigo-50 text-indigo-600">
                      {profile.name?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  
                  {/* Edit Photo Overlay */}
                  <label 
                    htmlFor="profile-pic-upload" 
                    className="absolute inset-0 bg-black/50 rounded-full flex flex-col items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-[10px] font-bold"
                  >
                    <Camera className="w-5 h-5 mb-0.5" />
                    Upload
                  </label>
                  <input 
                    id="profile-pic-upload" 
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    onChange={handleProfilePicChange} 
                    disabled={uploading}
                  />

                  {/* View Full Option button */}
                  <button 
                    onClick={() => setAvatarViewerOpen(true)}
                    className="absolute -bottom-1 -right-1 bg-indigo-600 hover:bg-indigo-700 text-white p-2 rounded-full shadow-lg border border-white"
                    title="View Fullscreen"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                </div>

                {uploading && (
                  <p className="text-xs font-bold text-indigo-600 flex items-center justify-center gap-1.5 mb-2">
                    <Loader2 className="w-3 h-3 animate-spin" /> Saving URL to database...
                  </p>
                )}

                <h2 className="text-xl font-black text-slate-800 tracking-tight leading-snug">{profile.name}</h2>
                <p className="text-slate-400 text-xs font-medium mb-4">{profile.email}</p>
                
                <div className="inline-flex items-center gap-1.5 bg-indigo-50 text-indigo-700 border border-indigo-100 font-black text-xs px-3 py-1.5 rounded-xl mb-4">
                  <Shield className="w-3.5 h-3.5" />
                  Lv. {profile.level} - {lvlInfo.name}
                </div>

                {/* Level Progress Bar display */}
                <div className="mt-2 text-left space-y-1">
                  <div className="flex justify-between text-xs font-bold text-slate-600">
                    <span>{profile.points} Points</span>
                    <span>{nextLevelPoints === -1 ? "Max Level reached" : `${nextLevelPoints} Points`}</span>
                  </div>
                  
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden border border-slate-200/50">
                    <div 
                      className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full transition-all duration-500"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>

                  {nextLevelPoints !== -1 && (
                    <p className="text-[10px] text-slate-400 font-medium text-center">
                      Need <span className="text-indigo-600 font-bold">{nextLevelPoints - profile.points} more points</span> to level up
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Streak Tracker Card */}
            <Card className="border-slate-100 shadow-sm">
              <CardHeader className="py-4 border-b border-slate-100">
                <CardTitle className="text-sm font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                  <Flame className="w-4 h-4 text-orange-500" />
                  Streak Statistics
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-4 space-y-4">
                <div className="grid grid-cols-2 gap-4 text-center">
                  <div className="bg-orange-50/50 border border-orange-100 rounded-2xl p-3">
                    <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Current Streak</span>
                    <p className="text-2xl font-black text-orange-600 flex items-center justify-center gap-1 mt-0.5">
                      {profile.streak || 0}
                      <span className="text-sm font-semibold">Days</span>
                    </p>
                  </div>
                  <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-3">
                    <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Best Streak</span>
                    <p className="text-2xl font-black text-amber-600 flex items-center justify-center gap-1 mt-0.5">
                      {profile.bestStreak || profile.streak || 0}
                      <span className="text-sm font-semibold">Days</span>
                    </p>
                  </div>
                </div>
                <div className="flex justify-between items-center text-xs text-slate-500 font-medium bg-slate-50 p-2.5 rounded-xl border">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" /> Last Active:
                  </span>
                  <span className="font-bold text-slate-700">{profile.lastActiveDate || "Today"}</span>
                </div>
              </CardContent>
            </Card>

            {/* Badge Card */}
            <Card className="border-slate-100 shadow-sm">
              <CardHeader className="py-4 border-b border-slate-100 bg-slate-50/50">
                <CardTitle className="text-sm font-black text-slate-700 uppercase tracking-wider flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500 animate-bounce" />
                    Civic Achievements ({profile.badges?.length || 0} Unlocked)
                  </span>
                  <span className="text-[10px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-lg border border-indigo-100 font-extrabold">
                    {profile.badges?.length || 0}/10 Badges
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-4">
                {/* Active user badges grid list */}
                <div className="grid grid-cols-1 gap-2.5">
                  {[
                    { name: "Community Seed", condition: "Default starter badge for registered citizens", pts: "0 Points", icon: "🌱" },
                    { name: "🌱 First Report", condition: "Submit your first civic report", pts: "+20 Points", icon: "🌱" },
                    { name: "📸 Active Reporter", condition: "Submit 10 civic reports", pts: "+50 Points", icon: "📸" },
                    { name: "🛡 Community Validator", condition: "Validate 25 civic reports", pts: "+100 Points", icon: "🛡" },
                    { name: "🔥 Dedicated Citizen", condition: "Maintain a 7-day activity streak", pts: "+50 Points", icon: "🔥" },
                    { name: "🚀 Rising Star", condition: "Reach Level 3 (Civic Guardian)", pts: "+30 Points", icon: "🚀" },
                    { name: "💎 Civic Champion", condition: "Reach Level 7 (Civic Champion)", pts: "+150 Points", icon: "💎" },
                    { name: "👑 Civic Legend", condition: "Reach Level 8 (Civic Legend)", pts: "+300 Points", icon: "👑" },
                    { name: "🏆 Top Contributor", condition: "Reach the Top 10 leaderboard", pts: "+100 Points", icon: "🏆" },
                    { name: "🎥 Multi-Media Historian", condition: "Upload a report containing both images and videos", pts: "+30 Points", icon: "🎥" },
                    { name: "🌟 Civic Eyewitness", condition: "Submit a report with 3 media items", pts: "+40 Points", icon: "🌟" }
                  ].map((badge) => {
                    // Check if current user has this badge unlocked
                    // Handle comparison with and without emoji prefix safely
                    const isUnlocked = profile.badges?.some(b => 
                      b.toLowerCase() === badge.name.toLowerCase() ||
                      b.replace(/^[^\s]+\s+/, "").toLowerCase() === badge.name.replace(/^[^\s]+\s+/, "").toLowerCase()
                    );

                    return (
                      <div 
                        key={badge.name} 
                        className={`p-3 rounded-2xl border transition-all flex items-center gap-3 ${
                          isUnlocked 
                            ? "bg-gradient-to-r from-indigo-50/50 to-white border-indigo-100 shadow-sm" 
                            : "bg-slate-50/50 border-slate-100 opacity-60"
                        }`}
                      >
                        <div className={`text-2xl w-10 h-10 flex items-center justify-center rounded-xl shrink-0 ${
                          isUnlocked ? "bg-indigo-50 border border-indigo-100 shadow-inner" : "bg-slate-100"
                        }`}>
                          {badge.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className={`text-xs font-black truncate ${isUnlocked ? "text-slate-800" : "text-slate-500"}`}>
                              {badge.name}
                            </h4>
                            <span className={`text-[9px] font-black shrink-0 px-2 py-0.5 rounded-md ${
                              isUnlocked ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-500"
                            }`}>
                              {isUnlocked ? "Unlocked" : "Locked"}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-500 font-semibold line-clamp-1 mt-0.5">
                            {badge.condition}
                          </p>
                          <span className="text-[9px] text-indigo-600 font-black">
                            Reward: {badge.pts}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Panel: Reporting History list */}
          <div className="space-y-6 lg:col-span-2">
            <Card className="shadow-sm border-slate-100">
              <CardHeader className="border-b border-slate-100">
                <CardTitle className="text-lg font-black text-slate-800">My Reports History</CardTitle>
                <CardDescription>Review, monitor, and delete reports you have published.</CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                {loading ? (
                  <div className="p-12 text-center text-slate-400 flex flex-col items-center gap-2">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
                    <span>Loading report records...</span>
                  </div>
                ) : myIssues.length === 0 ? (
                  <div className="p-16 text-center flex flex-col items-center justify-center">
                    <MapPin className="w-14 h-14 text-slate-200 mb-4" />
                    <p className="text-slate-500 text-lg font-bold">You haven&rsquo;t reported any issues yet.</p>
                    <p className="text-sm text-slate-400 mt-1 mb-4">Be the first to keep your block safe and earn rewards.</p>
                    <Button onClick={() => window.location.href="/report"} className="bg-indigo-600 hover:bg-indigo-700 rounded-xl font-bold">
                      Report First Issue
                    </Button>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {myIssues.map(issue => (
                      <div key={issue.id} className="p-5 hover:bg-slate-50/50 transition-all flex flex-col sm:flex-row gap-5">
                        {issue.imageUrl ? (
                          <img src={issue.imageUrl} alt={issue.title} className="w-full sm:w-32 h-24 object-cover rounded-2xl border border-slate-100 shadow-sm shrink-0" />
                        ) : (
                          <div className="w-full sm:w-32 h-24 bg-slate-50 border rounded-2xl flex items-center justify-center shrink-0">
                            <MapPin className="w-8 h-8 text-slate-300" />
                          </div>
                        )}
                        
                        <div className="flex-1 min-w-0 flex flex-col justify-between">
                          <div>
                            <div className="flex justify-between items-start mb-1.5 gap-2">
                              <h4 className="font-extrabold text-slate-800 text-base leading-snug truncate pr-3">{issue.title}</h4>
                              <Badge variant={issue.status === "Resolved" ? "default" : "secondary"} className={`text-[10px] font-extrabold rounded-lg ${
                                issue.status === "Resolved" ? "bg-emerald-600" : ""
                              }`}>
                                {issue.status || "Reported"}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{issue.summary || issue.description}</p>
                          </div>
                          
                          <div className="flex items-center justify-between mt-3">
                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                              {issue.timestamp ? formatDistanceToNow(new Date(issue.timestamp), { addSuffix: true }) : ""}
                            </span>
                            <div className="flex gap-2">
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 h-8 px-2 rounded-lg font-bold text-xs"
                                onClick={() => window.location.href=`/issue/${issue.id}`}
                              >
                                View Detailed
                              </Button>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="text-red-500 hover:text-red-600 hover:bg-red-50 h-8 px-2 rounded-lg" 
                                onClick={() => handleDeleteIssue(issue.id)}
                              >
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === "levels" && (
        <div className="max-w-4xl mx-auto space-y-8">
          <Card className="border-slate-100 shadow-sm">
            <CardHeader className="bg-slate-50 border-b border-slate-100">
              <CardTitle className="text-2xl font-black text-slate-800">Civic Level & Rewards Timeline</CardTitle>
              <CardDescription>Unlock advanced neighborhood permissions and multiply validations by earning points.</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              
              {/* Level progress timeline list */}
              <div className="relative border-l border-slate-200 ml-3.5 space-y-8 pb-4">
                {levelsList.map((l) => {
                  const isCurrent = profile.level === l.lvl;
                  const isUnlocked = profile.level >= l.lvl;

                  return (
                    <div key={l.lvl} className="relative pl-8">
                      {/* Timeline dot */}
                      <div className={`absolute -left-3.5 top-1.5 w-7 h-7 rounded-full border-2 flex items-center justify-center font-black text-xs transition-all ${
                        isCurrent ? "bg-indigo-600 border-indigo-600 text-white scale-125 shadow-lg shadow-indigo-500/20" :
                        isUnlocked ? "bg-indigo-50 border-indigo-500 text-indigo-700" :
                        "bg-white border-slate-300 text-slate-400"
                      }`}>
                        {l.lvl}
                      </div>

                      <div className={`p-4 rounded-2xl border transition-all ${
                        isCurrent ? "bg-indigo-50/40 border-indigo-200 shadow-sm" :
                        isUnlocked ? "bg-slate-50/50 border-slate-200/50" :
                        "bg-white border-slate-100 opacity-65"
                      }`}>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                          <h4 className="font-extrabold text-slate-800 text-base flex items-center gap-2">
                            {l.name}
                            {isCurrent && (
                              <span className="text-[9px] uppercase tracking-wider bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-black">
                                Current Level
                              </span>
                            )}
                          </h4>
                          <span className="text-xs font-black text-slate-500 uppercase tracking-wide bg-slate-100 px-2.5 py-0.5 rounded-lg">
                            {l.pts}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 font-semibold leading-relaxed">
                          <span className="text-slate-400 mr-1 uppercase text-[9px] tracking-wider font-extrabold block sm:inline">Permission Rewards:</span>
                          {l.rewards}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

            </CardContent>
          </Card>
        </div>
      )}

      {activeTab === "terms" && (
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="mb-4">
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Terms, Privacy & Notices</h2>
            <p className="text-sm text-slate-500">Read our guidelines to maintain a trusted, high-fidelity neighborhood platform.</p>
          </div>

          {/* Expandable Cards (Accordion) */}
          <div className="space-y-4">
            
            {/* Terms of Use */}
            <Card className="border-slate-100 shadow-sm overflow-hidden">
              <button 
                onClick={() => toggleSection("terms")}
                className="w-full flex items-center justify-between p-5 bg-slate-50 hover:bg-slate-100/50 transition-colors text-left font-black text-slate-800 text-base"
              >
                <span className="flex items-center gap-2.5">
                  <Scale className="w-5 h-5 text-indigo-600" />
                  1. Genuine Reporting & Anti-Spam Terms
                </span>
                {expandedSections.terms ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
              </button>
              
              {expandedSections.terms && (
                <CardContent className="p-5 border-t border-slate-100 space-y-3 text-sm text-slate-600 leading-relaxed font-semibold">
                  <p>In order to protect community trust, all registered users are subject to these conditions:</p>
                  <ul className="list-disc list-inside space-y-2 text-slate-500 font-medium">
                    <li><strong className="text-slate-700">Genuine Reports Only:</strong> Submissions must portray real, physical community hazards or municipal infrastructure challenges.</li>
                    <li><strong className="text-slate-700">No Spamming:</strong> Repeated reporting of duplicate occurrences is prohibited and flagged by our AI validation checks.</li>
                    <li><strong className="text-slate-700">Factual Integrity:</strong> Presenting fake imagery, simulated failures, or deceptive commentary results in badge removal or loss of levels.</li>
                    <li><strong className="text-slate-700">Community Respect:</strong> Follow standard non-hostile neighborhood safety rules in discussion comments.</li>
                    <li><strong className="text-slate-700">Accuracy:</strong> Users are responsible for the accuracy of their reports. Wilful misinformation may lead to account suspension.</li>
                    <li><strong className="text-slate-700">Prohibited Content:</strong> Do not upload content that is illegal, hateful, or violates personal privacy rights of third parties.</li>
                  </ul>
                </CardContent>
              )}
            </Card>

            {/* Privacy */}
            <Card className="border-slate-100 shadow-sm overflow-hidden">
              <button 
                onClick={() => toggleSection("privacy")}
                className="w-full flex items-center justify-between p-5 bg-slate-50 hover:bg-slate-100/50 transition-colors text-left font-black text-slate-800 text-base"
              >
                <span className="flex items-center gap-2.5">
                  <Shield className="w-5 h-5 text-emerald-600" />
                  2. Privacy Shield & Location Protocol
                </span>
                {expandedSections.privacy ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
              </button>
              
              {expandedSections.privacy && (
                <CardContent className="p-5 border-t border-slate-100 space-y-3 text-sm text-slate-600 leading-relaxed font-semibold">
                  <p>We hold your private metadata to the highest standard of security:</p>
                  <ul className="list-disc list-inside space-y-2 text-slate-500 font-medium">
                    <li><strong className="text-slate-700">Reporting Geolocation:</strong> GPS location coordinates are only captured and recorded during report creation to map hazard markers correctly.</li>
                    <li><strong className="text-slate-700">Secure Media Storage:</strong> Evidence photos and video uploads are stored safely on Cloudinary CDN and are accessible only to app members.</li>
                    <li><strong className="text-slate-700">No Advertising Sales:</strong> Your personal account, email, and historical data will never be traded, leased, or sold to third-party ad brokers.</li>
                    <li><strong className="text-slate-700">Data Retention:</strong> Account data is retained as long as the account is active. Users may trigger full deletion via settings.</li>
                    <li><strong className="text-slate-700">Analytics:</strong> Aggregated, anonymized data may be used to improve civic service delivery and infrastructure planning.</li>
                  </ul>
                </CardContent>
              )}
            </Card>

            {/* AI Disclaimer */}
            <Card className="border-slate-100 shadow-sm overflow-hidden">
              <button 
                onClick={() => toggleSection("ai")}
                className="w-full flex items-center justify-between p-5 bg-slate-50 hover:bg-slate-100/50 transition-colors text-left font-black text-slate-800 text-base"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-purple-600" />
                  3. AI Autofill & Insights Disclaimer
                </span>
                {expandedSections.ai ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
              </button>
              
              {expandedSections.ai && (
                <CardContent className="p-5 border-t border-slate-100 space-y-3 text-sm text-slate-600 leading-relaxed font-semibold">
                  <p>Our platform uses advanced Gemini multimodal AI structures for automated classification:</p>
                  <p className="text-slate-500 font-medium">
                    AI analysis suggestions, duplicate assessments, severity indexing (1-10), and overall dashboard summaries are generated using large language model abstractions. They are designed as supportive references and may contain minor inaccuracies. Final municipal responses are authorized by human community dispatch experts.
                  </p>
                </CardContent>
              )}
            </Card>

            {/* Prototype Notice */}
            <Card className="border-slate-100 shadow-sm overflow-hidden">
              <button 
                onClick={() => toggleSection("prototype")}
                className="w-full flex items-center justify-between p-5 bg-slate-50 hover:bg-slate-100/50 transition-colors text-left font-black text-slate-800 text-base"
              >
                <span className="flex items-center gap-2.5">
                  <HelpCircle className="w-5 h-5 text-orange-600" />
                  4. CivicConnect Prototype Status
                </span>
                {expandedSections.prototype ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
              </button>
              
              {expandedSections.prototype && (
                <CardContent className="p-5 border-t border-slate-100 space-y-3 text-sm text-slate-600 leading-relaxed font-semibold">
                  <p className="text-slate-500 font-medium">
                    CivicConnect is currently operating in a pilot/prototype state. Simulated municipal dispatch centers may be integrated into final production deployments. Database entries may undergo regular maintenance cycles during testing.
                  </p>
                </CardContent>
              )}
            </Card>

          </div>
        </div>
      )}

      {activeTab === "settings" && (
        <div className="max-w-2xl mx-auto space-y-8">
          {/* Section 1: User Account Profile */}
          <Card className="border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-850 shadow-sm rounded-3xl overflow-hidden">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800 py-5 px-6">
              <CardTitle className="text-lg font-black text-slate-800 dark:text-white flex items-center gap-2">
                <Settings className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
                Profile Settings
              </CardTitle>
              <CardDescription className="text-xs text-slate-400 dark:text-slate-500">Update your public identity details on the municipal registry.</CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-6 bg-white dark:bg-slate-850">
              {/* Display Name Input */}
              <div className="space-y-2">
                <label className="text-xs font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Display Name</label>
                <div className="flex gap-3">
                  <input
                    type="text"
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    placeholder="Enter display name"
                    className="flex-1 px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-sm font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  <Button 
                    onClick={handleSaveName}
                    disabled={savingName}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold rounded-2xl px-5 py-2.5 shadow-md shadow-indigo-100 dark:shadow-none shrink-0"
                  >
                    {savingName ? "Saving..." : "Save Changes"}
                  </Button>
                </div>
              </div>

              {/* Profile Picture Option */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <label className="text-xs font-extrabold text-slate-400 dark:text-slate-500 uppercase tracking-wider block">Avatar Management</label>
                <div className="flex items-center justify-between bg-slate-50/55 dark:bg-slate-900/30 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <Avatar className="w-12 h-12 border dark:border-slate-800 shadow-sm bg-slate-100 shrink-0">
                      <AvatarImage src={profile.photoUrl || ""} className="object-cover" />
                      <AvatarFallback className="text-lg font-black bg-indigo-50 text-indigo-600 flex items-center justify-center">
                        {profile.name?.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <h4 className="text-sm font-extrabold text-slate-700 dark:text-slate-300">Profile Picture</h4>
                      <p className="text-xs text-slate-400 dark:text-slate-500 font-medium">
                        {profile.photoUrl ? "Custom profile picture is active" : "Default letter avatar in use"}
                      </p>
                    </div>
                  </div>
                  {profile.photoUrl && (
                    <Button
                      variant="outline"
                      onClick={handleRemoveAvatar}
                      className="text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:border-rose-900/30 dark:hover:bg-rose-950/35 font-extrabold text-xs px-4 py-2 rounded-xl transition-all"
                    >
                      <Trash2 className="w-4 h-4 mr-1.5 shrink-0" />
                      Remove Photo
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Account Danger Zone */}
          <Card className="border-rose-100 dark:border-rose-950/40 bg-white dark:bg-slate-850 shadow-sm rounded-3xl overflow-hidden">
            <CardHeader className="border-b border-rose-50/50 dark:border-rose-950/20 py-5 px-6 bg-rose-50/20 dark:bg-rose-950/10">
              <CardTitle className="text-lg font-black text-rose-800 dark:text-rose-400 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                Danger Zone
              </CardTitle>
              <CardDescription className="text-xs text-rose-600/70 dark:text-rose-400/60">Irreversible security and data operations.</CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-4 bg-white dark:bg-slate-850">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="text-sm font-extrabold text-slate-700 dark:text-slate-300">Delete CivicConnect Account</h4>
                  <p className="text-xs text-slate-400 dark:text-slate-500 font-semibold leading-relaxed max-w-md">
                    Wipe out your registration identity. This will permanently delete your user document, your entire reported issues log history, related validations, upvotes, comments, notifications, and municipal records. This action cannot be undone.
                  </p>
                </div>
                <Button
                  onClick={handleDeleteAccount}
                  disabled={deletingAccount}
                  className="bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-700 text-white font-extrabold rounded-2xl px-5 py-3 shadow-md shadow-rose-100 dark:shadow-none active:scale-[0.98] transition-all shrink-0"
                >
                  {deletingAccount ? "Deleting..." : "Delete Account"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Fullscreen profile photo viewer */}
      <FullscreenAvatarViewer 
        src={profile.photoUrl} 
        isOpen={avatarViewerOpen} 
        onClose={() => setAvatarViewerOpen(false)} 
      />

    </div>
  );
}
