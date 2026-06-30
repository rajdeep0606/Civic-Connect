import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { doc, getDoc, collection, query, where, getDocs, addDoc, updateDoc, increment, orderBy, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardFooter, CardDescription } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { SeverityBadge } from "../components/ui/SeverityBadge";
import { Button } from "../components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { Textarea } from "../components/ui/textarea";
import { formatDistanceToNow } from "date-fns";
import { MapPin, ThumbsUp, MessageSquare, AlertTriangle, ArrowLeft, ShieldCheck, Sparkles, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { toast } from "sonner";
import { Skeleton } from "../components/ui/skeleton";

export default function IssueDetail() {
  const { id } = useParams<{ id: string }>();
  const { user, profile, awardPoints } = useAuth();
  
  const [issue, setIssue] = useState<any>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [validators, setValidators] = useState<any[]>([]);
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);

  const getMediaList = () => {
    if (!issue) return [];
    if (issue.mediaUrls && issue.mediaUrls.length > 0) {
      return issue.mediaUrls.map((url: string, index: number) => ({
        url,
        type: issue.mediaTypes?.[index] || "image"
      }));
    }
    
    const items: Array<{ url: string; type: "image" | "video" }> = [];
    if (issue.imageUrls && Array.isArray(issue.imageUrls)) {
      issue.imageUrls.forEach((url: string) => items.push({ url, type: "image" }));
    }
    if (issue.videoUrls && Array.isArray(issue.videoUrls)) {
      issue.videoUrls.forEach((url: string) => items.push({ url, type: "video" }));
    }
    
    if (items.length === 0) {
      if (issue.imageUrl) {
        items.push({ url: issue.imageUrl, type: "image" });
      }
      if (issue.videoUrl) {
        items.push({ url: issue.videoUrl, type: "video" });
      }
    }
    return items;
  };

  useEffect(() => {
    if (!id) return;

    // Listen to issue updates
    const issueUnsubscribe = onSnapshot(doc(db, "reports", id), (doc) => {
      if (doc.exists()) {
        setIssue({ id: doc.id, ...doc.data() });
      } else {
        setIssue(null);
      }
      setLoading(false);
    }, (error) => {
      console.error("Error fetching report:", error);
      setLoading(false);
    });

    // Listen to comments
    const q = query(collection(db, "comments"), where("issueId", "==", id));
    const commentsUnsubscribe = onSnapshot(q, (snapshot) => {
      const commentsData = snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as any);
      // Sort client-side to bypass the Firestore composite index requirement
      commentsData.sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeA - timeB;
      });
      setComments(commentsData);
    });

    return () => {
      issueUnsubscribe();
      commentsUnsubscribe();
    };
  }, [id]);

  // Fetch validator user profile records dynamically when upvoted list changes
  useEffect(() => {
    if (!issue || !issue.upvotedBy || issue.upvotedBy.length === 0) {
      setValidators([]);
      return;
    }

    const fetchValidators = async () => {
      try {
        const upvotedIds = issue.upvotedBy.slice(0, 10); // get top 10 validators
        const q = query(collection(db, "users"), where("uid", "in", upvotedIds));
        const snap = await getDocs(q);
        const data = snap.docs.map(d => d.data());
        setValidators(data);
      } catch (e) {
        console.error("Error fetching validators list:", e);
      }
    };

    fetchValidators();
  }, [issue]);

  const handleUpvote = async () => {
    if (!user || !profile || !issue) return;
    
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

      // Record a validation document in the "validations" collection
      await addDoc(collection(db, "validations"), {
        userId: user.uid,
        issueId: issue.id,
        timestamp: new Date().toISOString()
      });
      
      // Award 2 points to reporter for receiving an upvote/validation
      if (issue.reporterId !== user.uid) {
         const reporterRef = doc(db, "users", issue.reporterId);
         await updateDoc(reporterRef, { points: increment(2) });
      }
      
      // Award +5 points to the validator using AuthContext
      await awardPoints(5, "Validation");
      
      toast.success("Issue Validated! You earned +5 Civic Points.");
    } catch (error) {
      console.error(error);
      toast.error("Failed to register validation.");
    }
  };

  const handlePostComment = async () => {
    if (!user || !profile || !issue || !newComment.trim()) return;
    setSubmitting(true);
    
    try {
      await addDoc(collection(db, "comments"), {
        issueId: issue.id,
        text: newComment.trim(),
        userId: user.uid,
        userName: profile.name || user.displayName || "Citizen",
        userPhotoUrl: profile.photoUrl || user.photoURL || "",
        createdAt: new Date().toISOString()
      });
      setNewComment("");
      toast.success("Comment posted successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to submit comment");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-[400px] w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
      </div>
    );
  }

  if (!issue) {
    return (
      <div className="p-4 md:p-8 max-w-5xl mx-auto text-center py-20">
        <AlertTriangle className="w-12 h-12 text-slate-300 mx-auto mb-4" />
        <h2 className="text-2xl font-bold text-slate-900">Issue Not Found</h2>
        <p className="text-slate-500 mt-2 mb-6">The report you are looking for does not exist or has been removed.</p>
        <Button asChild><Link to="/">Go Back to Dashboard</Link></Button>
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Resolved": return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "In Progress": return "bg-blue-100 text-blue-800 border-blue-200";
      default: return "bg-amber-100 text-amber-800 border-amber-200";
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-5xl mx-auto w-full space-y-6 pb-20 font-sans">
      <Link to="/" className="inline-flex items-center text-sm font-bold text-slate-500 hover:text-slate-800 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-1.5" /> Back to Dashboard
      </Link>
      
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Columns: Main Issue details and discussion comments */}
        <div className="lg:col-span-2 space-y-6">
          <Card className="overflow-hidden border-slate-100 shadow-sm rounded-3xl">
            {/* Multi-Media Gallery with playback support */}
            {(() => {
              const mediaList = getMediaList();
              if (mediaList.length === 0) return null;
              const activeMedia = mediaList[activeMediaIndex] || mediaList[0];

              return (
                <div className="bg-slate-900 w-full relative flex flex-col">
                  {/* Active viewport display */}
                  <div className="relative w-full h-80 md:h-[450px] flex items-center justify-center overflow-hidden">
                    {activeMedia.type === "image" ? (
                      <img 
                        src={activeMedia.url} 
                        alt={issue.title} 
                        className="object-contain w-full h-full max-h-full" 
                      />
                    ) : (
                      <video 
                        src={activeMedia.url} 
                        controls 
                        autoPlay 
                        muted 
                        className="object-contain w-full h-full max-h-full" 
                      />
                    )}

                    {/* Navigation overlay arrows if multiple items exist */}
                    {mediaList.length > 1 && (
                      <>
                        <button
                          onClick={() => setActiveMediaIndex(prev => (prev - 1 + mediaList.length) % mediaList.length)}
                          className="absolute left-4 bg-black/50 text-white hover:bg-black/70 p-2 rounded-full backdrop-blur-sm transition-colors z-20"
                        >
                          <ChevronLeft className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => setActiveMediaIndex(prev => (prev + 1) % mediaList.length)}
                          className="absolute right-4 bg-black/50 text-white hover:bg-black/70 p-2 rounded-full backdrop-blur-sm transition-colors z-20"
                        >
                          <ChevronRight className="w-5 h-5" />
                        </button>
                      </>
                    )}

                    {/* Badge indicator */}
                    <div className="absolute bottom-4 right-4 bg-black/60 text-white/90 text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-xl backdrop-blur-sm z-20">
                      Media {activeMediaIndex + 1} of {mediaList.length} &bull; {activeMedia.type}
                    </div>
                  </div>

                  {/* Thumbnail Row selector */}
                  {mediaList.length > 1 && (
                    <div className="bg-slate-950 p-4 flex gap-3 overflow-x-auto justify-center border-t border-slate-800">
                      {mediaList.map((media, idx) => (
                        <button
                          key={idx}
                          onClick={() => setActiveMediaIndex(idx)}
                          className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                            activeMediaIndex === idx ? "border-indigo-500 scale-105" : "border-slate-800 opacity-60 hover:opacity-100"
                          }`}
                        >
                          {media.type === "image" ? (
                            <img src={media.url} alt="Thumbnail" className="object-cover w-full h-full" />
                          ) : (
                            <div className="w-full h-full bg-slate-800 flex items-center justify-center relative">
                              <video src={media.url} className="object-cover w-full h-full opacity-50" preload="metadata" />
                              <Play className="w-4 h-4 text-white fill-white absolute" />
                            </div>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
            
            <CardHeader className="p-6 md:p-8">
              <div className="flex justify-between items-center flex-wrap gap-2 mb-3">
                <Badge variant="secondary" className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-100 text-xs font-black rounded-lg px-2.5 py-1">
                  {issue.category}
                </Badge>
                <Badge className={`text-xs font-black rounded-lg ${getStatusColor(issue.status)}`}>
                  {issue.status || "Pending"}
                </Badge>
              </div>
              <CardTitle className="text-3xl font-black text-slate-800 tracking-tight leading-snug">{issue.title}</CardTitle>
              
              {/* Reporter details */}
              <div className="flex items-center gap-3 mt-4 pt-4 border-t border-slate-100">
                <Avatar className="w-10 h-10 border shadow-sm">
                  <AvatarImage src={issue.reporterPhotoUrl || ""} className="object-cover" />
                  <AvatarFallback className="font-extrabold text-slate-500">{(issue.reporterName || "C").charAt(0).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="text-sm">
                  <p className="font-black text-slate-800">{issue.reporterName || "Citizen"}</p>
                  <p className="text-slate-400 font-bold text-xs">{issue.timestamp ? formatDistanceToNow(new Date(issue.timestamp), { addSuffix: true }) : ""}</p>
                </div>
              </div>
            </CardHeader>
            
            <CardContent className="px-6 md:px-8 pb-6 space-y-4">
              {issue.summary && (
                <div className="bg-indigo-50/30 p-4 rounded-2xl border border-indigo-100/40 flex gap-3">
                  <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 mt-0.5" />
                  <p className="text-sm text-slate-700 font-bold leading-relaxed italic">
                    &ldquo;{issue.summary}&rdquo;
                  </p>
                </div>
              )}
              <p className="text-slate-600 whitespace-pre-wrap leading-relaxed text-sm font-semibold">{issue.description}</p>
              
              {issue.latitude && issue.longitude && (
                <div className="mt-6 flex items-start gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <MapPin className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  <div className="text-xs">
                    <p className="font-extrabold text-slate-800">{issue.locationDescription || "Geotag coordinates recorded"}</p>
                    <p className="text-slate-400 font-semibold mt-0.5">Latitude: {issue.latitude.toFixed(6)}, Longitude: {issue.longitude.toFixed(6)}</p>
                  </div>
                </div>
              )}
            </CardContent>
            
            <CardFooter className="bg-slate-50 border-t border-slate-100 flex justify-between items-center py-4 px-6 md:px-8">
              <Button 
                variant="outline" 
                className={`rounded-xl font-bold gap-2 text-xs transition-all ${
                  issue.upvotedBy?.includes(user?.uid) 
                    ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-50" 
                    : "hover:bg-slate-100"
                }`}
                onClick={handleUpvote}
                disabled={issue.upvotedBy?.includes(user?.uid)}
              >
                <ThumbsUp className={`w-4 h-4 ${issue.upvotedBy?.includes(user?.uid) ? "fill-indigo-700" : ""}`} />
                {issue.upvotedBy?.includes(user?.uid) ? "Issue Validated" : "Validate Issue"} 
                <span className="ml-1 bg-white border text-slate-700 px-2.5 py-0.5 rounded-full font-black">
                  {issue.validationCount || issue.upvotes || 0}
                </span>
              </Button>
              
              <SeverityBadge severity={issue.severity} />
            </CardFooter>
          </Card>
          
          {/* Discussion board */}
          <div className="space-y-4">
            <h3 className="text-lg font-black text-slate-800 flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-indigo-600" />
              Community Discussion ({comments.length})
            </h3>
            
            <Card className="rounded-2xl border-slate-100">
              <CardContent className="p-4 space-y-3">
                <div className="flex gap-3">
                  <Avatar className="w-9 h-9 border shrink-0">
                    <AvatarImage src={profile?.photoUrl || user?.photoURL || ""} className="object-cover" />
                    <AvatarFallback className="font-bold text-slate-500">{(profile?.name || "U").charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 space-y-2">
                    <Textarea 
                      placeholder="Offer feedback, updates or resolutions..." 
                      className="resize-none min-h-[90px] rounded-xl border-slate-200 text-sm"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                    />
                    <div className="flex justify-end">
                      <Button 
                        onClick={handlePostComment} 
                        disabled={!newComment.trim() || submitting}
                        className="bg-indigo-600 hover:bg-indigo-700 rounded-xl font-bold text-xs px-4"
                      >
                        Publish Comment
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-4">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-3">
                  <Avatar className="w-9 h-9 border shrink-0">
                    <AvatarImage src={comment.userPhotoUrl || ""} className="object-cover" />
                    <AvatarFallback className="font-bold text-slate-500">{(comment.userName || "U").charAt(0).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1 bg-white border border-slate-100 rounded-2xl p-4 shadow-sm text-sm">
                    <div className="flex justify-between items-start mb-1.5">
                      <span className="font-extrabold text-slate-800">{comment.userName || "Citizen"}</span>
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">
                        {comment.createdAt ? formatDistanceToNow(new Date(comment.createdAt), { addSuffix: true }) : ""}
                      </span>
                    </div>
                    <p className="text-slate-600 font-medium whitespace-pre-wrap leading-relaxed">{comment.text}</p>
                  </div>
                </div>
              ))}
              
              {comments.length === 0 && (
                <div className="text-center py-10 text-slate-400 border-2 border-dashed border-slate-200 rounded-2xl text-xs font-bold uppercase tracking-wider">
                  No commentary yet. Start the conversation!
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Validation Lists (Validator avatar & name) */}
        <div className="lg:col-span-1 space-y-6">
          <Card className="border-slate-100 shadow-sm rounded-3xl overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100 py-4 px-5">
              <CardTitle className="text-sm font-black text-slate-700 uppercase tracking-wider flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Verified Validators
              </CardTitle>
              <CardDescription className="text-xs">Community members validating this occurrence</CardDescription>
            </CardHeader>
            <CardContent className="p-4">
              <div className="space-y-3.5">
                {validators.map((val) => (
                  <div key={val.uid} className="flex items-center gap-3 bg-slate-50/50 p-2.5 rounded-xl border border-slate-100">
                    <Avatar className="w-8 h-8 border shadow-sm">
                      <AvatarImage src={val.photoUrl || val.photoURL || ""} className="object-cover" />
                      <AvatarFallback className="font-extrabold text-slate-500">{(val.name || "C").charAt(0).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="overflow-hidden">
                      <p className="text-xs font-black text-slate-800 truncate">{val.name || "Citizen"}</p>
                      <p className="text-[9px] text-slate-400 font-extrabold uppercase tracking-wider">Lv. {val.level || 1} Validator</p>
                    </div>
                  </div>
                ))}
                
                {validators.length === 0 && (
                  <div className="text-center py-8 text-slate-400 font-bold text-xs uppercase tracking-wider">
                    No verifications yet.
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}
