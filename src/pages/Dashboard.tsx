import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { BarChart3, TrendingUp, AlertTriangle, PlusCircle, CheckCircle, ThumbsUp, MapPin, Eye, Sparkles, Play } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { collection, query, orderBy, onSnapshot, updateDoc, doc, increment, addDoc } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../lib/firebase";
import { formatDistanceToNow } from "date-fns";
import { Skeleton } from "../components/ui/skeleton";
import { Badge } from "../components/ui/badge";
import { toast } from "sonner";
import { SeverityBadge } from "../components/ui/SeverityBadge";
import { Avatar, AvatarImage, AvatarFallback } from "../components/ui/avatar";
import { useAuth, getLevelInfo } from "../contexts/AuthContext";
import { motion } from "motion/react";

export default function Dashboard() {
  const navigate = useNavigate();
  const { user, profile, awardPoints } = useAuth(); // Need awardPoints
  
  const [recentIssues, setRecentIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    active: 0,
    resolved: 0
  });

  // ... (existing state)

  // Add handleUpvote
  const handleUpvote = async (e: React.MouseEvent, issue: any) => {
    e.stopPropagation();
    if (!user || !profile) {
      toast.error("Please login to validate issues.");
      return;
    }
    
    const upvotedBy = issue.upvotedBy || [];
    if (upvotedBy.includes(user.uid)) {
      toast.info("You have already validated this civic issue.");
      return;
    }

    try {
      const issueRef = doc(db, "reports", issue.id);
      await updateDoc(issueRef, {
        upvotes: increment(1),
        validationCount: increment(1),
        upvotedBy: [...upvotedBy, user.uid]
      });

      await addDoc(collection(db, "validations"), {
        userId: user.uid,
        issueId: issue.id,
        timestamp: new Date().toISOString()
      });
      
      await awardPoints(5, "Validation");
      
      toast.success("Issue Validated! You earned +5 Civic Points.");
    } catch (error) {
      console.error(error);
      toast.error("Failed to register validation.");
    }
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [reportScope, setReportScope] = useState<"all" | "mine">("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "severity" | "votes">("newest");

  const categories = [
    "Pothole",
    "Waste Management",
    "Water Leakage",
    "Broken Streetlight",
    "Public Infrastructure",
    "Other"
  ];

  useEffect(() => {
    const q = query(collection(db, "reports"), orderBy("timestamp", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const issuesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setRecentIssues(issuesData);
      
      let active = 0;
      let resolved = 0;
      issuesData.forEach((issue: any) => {
        if (issue.status === "Resolved") resolved++;
        else active++;
      });
      
      setStats({
        total: issuesData.length,
        active,
        resolved
      });
      
      setLoading(false);
    }, (error) => {
      console.error("Error subscribing to reports in Dashboard:", error);
      setLoading(false);
      handleFirestoreError(error, OperationType.GET, "reports");
    });

    return () => unsubscribe();
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Resolved": return "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900/30";
      case "In Progress": return "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-100 dark:border-amber-900/30";
      default: return "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900/30";
    }
  };

  const getCategoryColor = (category: string) => {
    switch(category) {
      case "Pothole": return "border-orange-200 bg-orange-50 text-orange-700 dark:bg-orange-950/30 dark:text-orange-400";
      case "Water Leakage": return "border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-400";
      case "Waste Management": return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400";
      case "Public Infrastructure": return "border-purple-200 bg-purple-50 text-purple-700 dark:bg-purple-950/30 dark:text-purple-400";
      case "Broken Streetlight": return "border-yellow-200 bg-yellow-50 text-yellow-700 dark:bg-yellow-950/30 dark:text-yellow-400";
      default: return "border-slate-200 bg-slate-50 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    }
  };

  const getCategoryGradient = (category: string) => {
    switch(category) {
      case "Pothole": return "from-orange-500 to-amber-500 shadow-orange-100 dark:shadow-none";
      case "Water Leakage": return "from-blue-500 to-cyan-500 shadow-blue-100 dark:shadow-none";
      case "Waste Management": return "from-emerald-500 to-teal-500 shadow-emerald-100 dark:shadow-none";
      case "Public Infrastructure": return "from-purple-500 to-indigo-500 shadow-purple-100 dark:shadow-none";
      case "Broken Streetlight": return "from-yellow-400 to-orange-400 shadow-yellow-100 dark:shadow-none";
      default: return "from-slate-500 to-slate-600 shadow-slate-100 dark:shadow-none";
    }
  };

  // Compile statistics by category
  const categoryCounts = {
    "Pothole": 0,
    "Waste Management": 0,
    "Water Leakage": 0,
    "Public Infrastructure": 0,
    "Broken Streetlight": 0,
    "Other": 0
  };

  recentIssues.forEach((issue: any) => {
    const cat = issue.category;
    if (categoryCounts[cat as keyof typeof categoryCounts] !== undefined) {
      categoryCounts[cat as keyof typeof categoryCounts]++;
    } else {
      categoryCounts["Other"]++;
    }
  });

  const maxCount = Math.max(...Object.values(categoryCounts), 1);

  // Perform search, filter, and sorting
  const filteredAndSortedIssues = recentIssues.filter(issue => {
    // 1. Scope filter
    if (reportScope === "mine" && user && issue.reporterId !== user.uid) {
      return false;
    }
    // 2. Category filter
    if (selectedCategory !== "All" && issue.category !== selectedCategory) {
      return false;
    }
    // 3. Search term filter
    if (searchTerm.trim() !== "") {
      const term = searchTerm.toLowerCase();
      const matchTitle = (issue.title || "").toLowerCase().includes(term);
      const matchDesc = (issue.description || "").toLowerCase().includes(term);
      const matchSumm = (issue.summary || "").toLowerCase().includes(term);
      const matchCat = (issue.category || "").toLowerCase().includes(term);
      const matchLoc = (issue.locationDescription || "").toLowerCase().includes(term);
      const matchRep = (issue.reporterName || "").toLowerCase().includes(term);
      
      if (!matchTitle && !matchDesc && !matchSumm && !matchCat && !matchLoc && !matchRep) {
        return false;
      }
    }
    return true;
  }).sort((a, b) => {
    if (sortBy === "newest") {
      return (b.timestamp || 0) - (a.timestamp || 0);
    }
    if (sortBy === "oldest") {
      return (a.timestamp || 0) - (b.timestamp || 0);
    }
    if (sortBy === "severity") {
      return (b.severity || 0) - (a.severity || 0);
    }
    if (sortBy === "votes") {
      const votesA = a.validationCount || a.upvotes || 0;
      const votesB = b.validationCount || b.upvotes || 0;
      return votesB - votesA;
    }
    return 0;
  });

  return (
    <div className="p-4 md:p-8 max-w-7xl mx-auto w-full space-y-8 flex-1 flex flex-col min-h-0 font-sans bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 transition-colors">
      
      {/* Header Bar */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight leading-none flex items-center gap-2">
            <Sparkles className="w-8 h-8 text-indigo-600 dark:text-indigo-400 animate-pulse" />
            Civic Connect
          </h1>
          <p className="text-sm text-slate-400 dark:text-slate-500 font-bold mt-1">Real-time smart reporting and municipal safety intelligence.</p>
          
          {user && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-3.5 flex flex-wrap items-center gap-3 bg-white dark:bg-slate-850 p-3 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-sm max-w-fit hover:scale-[1.01] transition-transform"
            >
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-700 dark:text-emerald-400 font-bold text-sm">
                  🔥
                </div>
                <div>
                  <span className="text-sm font-black text-slate-800 dark:text-slate-200">
                    Hi {profile?.name || user.displayName || "Citizen"}!
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold ml-2">
                    You're at <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">Level {profile?.level || 1}</span> ({getLevelInfo(profile?.points || 0).name})
                  </span>
                </div>
              </div>
              
              <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
              
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-bold">
                <span>Streak:</span>
                <span className="bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-lg border border-amber-500/20 font-black flex items-center gap-1">
                  ⚡ {profile?.streak || 1} Days
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                  (Best: {profile?.bestStreak || 1})
                </span>
              </div>
            </motion.div>
          )}
        </div>
        <Link to="/report" className="shrink-0">
          <Button className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white px-5 py-3 rounded-2xl font-black shadow-lg shadow-indigo-100 dark:shadow-none active:scale-[0.98] transition-all flex items-center gap-2">
            <PlusCircle className="w-5 h-5" />
            Report Civic Hazard
          </Button>
        </Link>
      </header>

      {/* Stats Widgets + Dynamic Bar Graph Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Quick Stats Grid */}
        <div className="lg:col-span-1 space-y-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-850 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between hover:scale-[1.03] transition-all duration-300">
              <span className="text-slate-400 dark:text-slate-500 text-[10px] font-black uppercase tracking-wider">Total Incidents</span>
              <p className="text-3xl font-black text-slate-800 dark:text-white mt-2">{stats.total}</p>
            </div>
            <div className="bg-indigo-50/50 dark:bg-indigo-950/20 p-5 rounded-3xl border border-indigo-100/50 dark:border-indigo-900/30 flex flex-col justify-between hover:scale-[1.03] transition-all duration-300">
              <span className="text-indigo-600 dark:text-indigo-400 text-[10px] font-black uppercase tracking-wider">Active Patrols</span>
              <p className="text-3xl font-black text-indigo-900 dark:text-indigo-200 mt-2">{stats.active}</p>
            </div>
            <div className="bg-emerald-50/50 dark:bg-emerald-950/20 p-5 rounded-3xl border border-emerald-100/50 dark:border-emerald-900/30 flex flex-col justify-between hover:scale-[1.03] transition-all duration-300">
              <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase tracking-wider">Resolved Cases</span>
              <p className="text-3xl font-black text-emerald-950 dark:text-emerald-200 mt-2">{stats.resolved}</p>
            </div>
            <div className="bg-amber-50/50 dark:bg-amber-950/20 p-5 rounded-3xl border border-amber-100/50 dark:border-amber-900/30 flex flex-col justify-between hover:scale-[1.03] transition-all duration-300">
              <span className="text-amber-700 dark:text-amber-400 text-[10px] font-black uppercase tracking-wider font-extrabold">Avg Severity</span>
              <p className="text-3xl font-black text-amber-950 dark:text-amber-200 mt-2">
                {(recentIssues.reduce((acc, issue) => acc + (issue.severity || 5), 0) / Math.max(recentIssues.length, 1)).toFixed(1)}
              </p>
            </div>
          </div>

          {/* AI Analytics Shortcut Widget */}
          <Card className="rounded-3xl border-slate-100 dark:border-slate-800 bg-gradient-to-br from-indigo-900 to-indigo-950 text-white shadow-xl shadow-indigo-100 dark:shadow-none overflow-hidden relative group hover:scale-[1.02] transition-transform duration-300">
            <div className="absolute -right-12 -bottom-12 w-40 h-40 bg-white/5 rounded-full blur-2xl group-hover:scale-125 transition-transform duration-500" />
            <CardHeader className="pb-2">
              <CardTitle className="text-lg font-black flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-indigo-400" />
                AI Dispatch Analytics
              </CardTitle>
              <CardDescription className="text-indigo-300 font-bold text-xs">Generate instant, localized city planning insights.</CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              <Link to="/insights">
                <Button className="w-full bg-white text-indigo-950 hover:bg-indigo-50 font-black rounded-2xl py-3.5 transition-all">
                  Request LLM Diagnosis &rarr;
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        {/* Dynamic Vibrant Bar Graph Column */}
        <Card className="lg:col-span-2 border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-850 shadow-sm rounded-3xl">
          <CardHeader className="border-b border-slate-100 dark:border-slate-800 py-4 px-6">
            <CardTitle className="text-sm font-black text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Hazard Count by Category
            </CardTitle>
            <CardDescription className="text-xs text-slate-400 dark:text-slate-500">Real-time hazard occurrences compiled dynamically across the municipality.</CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-4">
            {Object.entries(categoryCounts).map(([cat, count]) => {
              const widthPct = Math.max((count / maxCount) * 100, 5);
              return (
                <div key={cat} className="space-y-1.5 hover:translate-x-1 transition-transform duration-200">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full bg-gradient-to-r ${getCategoryGradient(cat)}`} />
                      {cat}
                    </span>
                    <span className="font-black text-slate-800 dark:text-slate-100">{count} reports</span>
                  </div>
                  <div className="w-full h-3.5 bg-slate-100 dark:bg-slate-900 rounded-full overflow-hidden border border-slate-200/50 dark:border-slate-800">
                    <div 
                      className={`h-full bg-gradient-to-r ${getCategoryGradient(cat)} rounded-full shadow-sm transition-all duration-700`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

      </div>

      {/* Filter and Sorting Panel */}
      <div className="bg-white dark:bg-slate-850 p-4 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
          {/* Search Input */}
          <div className="relative w-full md:max-w-md">
            <input
              type="text"
              placeholder="Search by title, details, category, address..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-sm font-semibold text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-all"
            />
            <span className="absolute left-3.5 top-3 text-slate-400 text-sm">🔍</span>
          </div>

          {/* Quick Scope Filter & Sorting */}
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-end">
            {/* Scope (All vs Reported by me) */}
            <div className="bg-slate-100 dark:bg-slate-900 p-1 rounded-xl flex items-center border border-slate-200/50 dark:border-slate-800">
              <button
                onClick={() => setReportScope("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  reportScope === "all"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                All Reports
              </button>
              <button
                onClick={() => setReportScope("mine")}
                className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all ${
                  reportScope === "mine"
                    ? "bg-white dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 shadow-sm"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                Reported by Me
              </button>
            </div>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="newest">📅 Newest First</option>
              <option value="oldest">📅 Oldest First</option>
              <option value="severity">⚠️ Highest Severity</option>
              <option value="votes">👍 Most Voted</option>
            </select>
          </div>
        </div>

        {/* Categories Pill List */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 dark:text-slate-500 mr-2">Category:</span>
          {["All", ...categories].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all hover:scale-[1.02] ${
                selectedCategory === cat
                  ? "bg-indigo-600 border-indigo-600 text-white shadow-sm shadow-indigo-100 dark:shadow-none"
                  : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-800 dark:text-white">Recent Community Reports</h2>
          <Link to="/map" className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-400 hover:bg-indigo-100 px-3.5 py-2 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30 transition-colors">
            <MapPin className="w-3.5 h-3.5" />
            View Map Canvas
          </Link>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading ? (
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="bg-white dark:bg-slate-850 p-4 rounded-3xl border border-slate-100 dark:border-slate-800 flex flex-col gap-4 shadow-sm">
                <Skeleton className="w-full h-40 rounded-2xl" />
                <div className="space-y-3">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            ))
          ) : filteredAndSortedIssues.length === 0 ? (
             <div className="col-span-full py-16 text-center border-2 border-dashed rounded-3xl bg-white dark:bg-slate-850 border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col items-center justify-center">
                <AlertTriangle className="w-12 h-12 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-slate-500 dark:text-slate-400 font-bold text-lg">No reports match your filters.</p>
                <p className="text-slate-400 dark:text-slate-500 text-xs mt-1">Try adjusting your search criteria or categories list.</p>
             </div>
          ) : (
            filteredAndSortedIssues.map(issue => (
              <Card 
                key={issue.id} 
                onClick={() => navigate(`/issue/${issue.id}`)}
                className="bg-white dark:bg-slate-850 p-4 rounded-3xl border border-slate-100 dark:border-slate-800 flex flex-col gap-4 shadow-sm hover:border-indigo-200 dark:hover:border-indigo-900/50 hover:shadow-md transition-all duration-300 cursor-pointer overflow-hidden group hover:scale-[1.02]"
              >
                {/* Image Section */}
                <div className="w-full h-44 bg-slate-50 dark:bg-slate-900 rounded-2xl overflow-hidden relative border dark:border-slate-800 shrink-0">
                  {issue.imageUrl ? (
                    <div className="w-full h-full relative">
                      <img src={issue.imageUrl} alt={issue.title} className="object-cover w-full h-full group-hover:scale-105 transition-all duration-500" />
                      {(issue.mediaTypes?.[0] === "video" || (issue.videoUrls && issue.videoUrls.length > 0)) && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <div className="bg-black/50 text-white p-2 rounded-full backdrop-blur-sm shadow-md">
                            <Play className="w-5 h-5 fill-white text-white" />
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="w-full h-full bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
                      <AlertTriangle className="w-12 h-12 text-slate-300 dark:text-slate-600 animate-pulse" />
                    </div>
                  )}
                  <div className="absolute top-3 left-3">
                    <Badge variant="outline" className={`${getCategoryColor(issue.category)} font-black border-none shadow-md text-[9px] uppercase tracking-wider rounded-lg px-2.5 py-1`}>
                      {issue.category || "Other"}
                    </Badge>
                  </div>
                  <div className="absolute top-3 right-3">
                    <SeverityBadge severity={issue.severity} />
                  </div>
                </div>

                {/* Content Section */}
                <div className="flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <h3 className="font-extrabold text-slate-800 dark:text-white text-base leading-snug line-clamp-1 flex-1">
                        {issue.title}
                      </h3>
                      <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md whitespace-nowrap ${getStatusColor(issue.status)}`}>
                        {issue.status || "Pending"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2 leading-relaxed font-semibold">
                      {issue.summary || issue.description}
                    </p>
                    
                    {/* Reverse geocoded Address display */}
                    {issue.locationDescription && (
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-600 dark:text-blue-200 font-bold bg-slate-50/80 dark:bg-slate-900/60 px-2 py-1.5 rounded-lg border border-slate-100/50 dark:border-slate-800 mt-2">
                        <MapPin className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400 shrink-0" />
                        <span className="truncate">{issue.locationDescription}</span>
                      </div>
                    )}
                  </div>
                  
                  {/* Reporter details */}
                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 pt-3 border-t border-slate-100/60 dark:border-slate-800">
                    <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-black">
                      <ThumbsUp className="w-3.5 h-3.5 fill-indigo-50 dark:fill-indigo-950/20" /> {issue.validationCount || issue.upvotes || 0} Votes
                    </span>
                    
                    {/* Reporter display */}
                    <div className="flex items-center gap-1.5 min-w-0 max-w-[120px]">
                      <Avatar className="w-4.5 h-4.5 border dark:border-slate-800 shadow-sm shrink-0">
                        <AvatarImage src={issue.reporterPhotoUrl || ""} className="object-cover" />
                        <AvatarFallback className="text-[7px] font-black bg-emerald-600 text-white flex items-center justify-center">
                          {(issue.reporterName || "C").charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate text-slate-500 dark:text-slate-400 font-extrabold">
                        {issue.reporterName || "Citizen"}
                      </span>
                    </div>

                    <span className="shrink-0 text-slate-400 dark:text-slate-500">
                      {issue.timestamp ? formatDistanceToNow(new Date(issue.timestamp), { addSuffix: true }) : "Now"}
                    </span>
                  </div>
                  
                  {/* Action Bar */}
                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100/60 dark:border-slate-800">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="h-7 text-[10px] font-bold rounded-lg border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      onClick={(e) => handleUpvote(e, issue)}
                    >
                      Validate
                    </Button>
                    <Button variant="outline" size="sm" className="h-7 text-[10px] font-bold rounded-lg border-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200" onClick={(e) => { e.stopPropagation(); navigate(`/issue/${issue.id}`); }}>Comment</Button>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

    </div>
  );
}
