import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { collection, addDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { 
  MapPin, 
  Upload, 
  Camera, 
  Video, 
  Image, 
  Play, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Maximize2, 
  Loader2, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  ShieldAlert, 
  X 
} from "lucide-react";
import { toast } from "sonner";
import canvasConfetti from "canvas-confetti";

interface LocalMediaItem {
  id: string;
  type: "image" | "video";
  file: File;
  previewUrl: string;
  base64: string; // Base64 representation or extracted keyframe for Gemini analysis
}

const fetchHumanFriendlyAddress = async (lat: number, lng: number): Promise<string> => {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, {
      headers: {
        "User-Agent": "CivicConnect-App"
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.display_name) {
        return data.display_name;
      }
    }
  } catch (err) {
    console.warn("Reverse geocoding failed, falling back to simple description:", err);
  }
  return `District near ${lat.toFixed(4)}, ${lng.toFixed(4)}`;
};

export default function ReportIssue() {
  const { user, profile, awardPoints } = useAuth();
  const navigate = useNavigate();
  
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  
  // Media items list (max 3 items total)
  const [mediaItems, setMediaItems] = useState<LocalMediaItem[]>([]);
  const [fullscreenMedia, setFullscreenMedia] = useState<LocalMediaItem | null>(null);

  // Hidden file input refs
  const takePhotoInputRef = useRef<HTMLInputElement>(null);
  const selectPhotosInputRef = useRef<HTMLInputElement>(null);
  const recordVideoInputRef = useRef<HTMLInputElement>(null);
  const selectVideoInputRef = useRef<HTMLInputElement>(null);
  
  // Location coordinates
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationDescription, setLocationDescription] = useState<string>("");

  // AI-analyzed review states (Step 2)
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState("Other");
  const [severity, setSeverity] = useState(5); // slider 1-10
  const [confidence, setConfidence] = useState(95);
  const [recommendedAction, setRecommendedAction] = useState("");
  const [estimatedImpact, setEstimatedImpact] = useState("");
  const [duplicateRisk, setDuplicateRisk] = useState("Low");
  
  // Invalid Civic Issue warning screen state
  const [invalidIssue, setInvalidIssue] = useState<{ valid: boolean; reason: string } | null>(null);

  const categories = [
    "Pothole",
    "Waste Management",
    "Water Leakage",
    "Broken Streetlight",
    "Public Infrastructure Challenges",
    "Other"
  ];

  // Client-side video keyframe extraction
  const extractVideoKeyframe = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;
      const url = URL.createObjectURL(file);
      video.src = url;
      
      video.onloadeddata = () => {
        // Seek to 1 second (or 0.1s if video is very short) to get a rich keyframe
        video.currentTime = Math.min(1, video.duration || 0);
      };
      
      video.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth || 640;
          canvas.height = video.videoHeight || 480;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            // Compress heavily to avoid overloading the Gemini request size limits
            const dataUrl = canvas.toDataURL("image/jpeg", 0.6);
            resolve(dataUrl);
          } else {
            resolve("");
          }
        } catch (err) {
          console.error("Frame extraction error:", err);
          resolve("");
        } finally {
          URL.revokeObjectURL(url);
        }
      };
      
      video.onerror = () => {
        console.error("Error loading video for frame extraction");
        resolve("");
        URL.revokeObjectURL(url);
      };
    });
  };

  const handleMediaAddition = async (files: FileList | null, type: "image" | "video") => {
    if (!files) return;
    const currentCount = mediaItems.length;
    const remaining = 3 - currentCount;
    if (remaining <= 0) {
      toast.error("Media limit reached", { description: "You can select up to 3 media items total." });
      return;
    }

    const filesToAdd = Array.from(files).slice(0, remaining);
    if (Array.from(files).length > remaining) {
      toast.warning(`Only ${remaining} item(s) were added due to the 3-media limit.`);
    }

    setLoading(true);
    const addedItems: LocalMediaItem[] = [];

    for (const file of filesToAdd) {
      // Size safety limits: images < 10MB, videos < 50MB
      const sizeLimit = type === "video" ? 50 * 1024 * 1024 : 10 * 1024 * 1024;
      if (file.size > sizeLimit) {
        toast.error(`File too large: ${file.name}`, { 
          description: `Maximum file size allowed is ${type === "video" ? "50MB" : "10MB"}.` 
        });
        continue;
      }

      try {
        const previewUrl = URL.createObjectURL(file);
        let base64 = "";

        if (type === "image") {
          base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        } else {
          // Video: Extract keyframe client-side for Gemini analysis
          toast.info(`Extracting preview keyframe for ${file.name}...`);
          base64 = await extractVideoKeyframe(file);
          if (!base64) {
            toast.warning(`Could not extract keyframe. AI analysis will treat this as video file reference.`);
          }
        }

        addedItems.push({
          id: Math.random().toString(36).substring(2, 9),
          type,
          file,
          previewUrl,
          base64
        });
      } catch (err) {
        console.error("Error processing media file:", err);
        toast.error(`Failed to process ${file.name}`);
      }
    }

    if (addedItems.length > 0) {
      setMediaItems(prev => [...prev, ...addedItems]);
      setInvalidIssue(null);
      toast.success(`Added ${addedItems.length} media item(s).`);
    }
    setLoading(false);
  };

  const removeMediaItem = (id: string) => {
    setMediaItems(prev => {
      const target = prev.find(item => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter(item => item.id !== id);
    });
    setInvalidIssue(null);
  };

  const moveMediaItem = (index: number, direction: "left" | "right") => {
    const nextItems = [...mediaItems];
    if (direction === "left" && index > 0) {
      const temp = nextItems[index];
      nextItems[index] = nextItems[index - 1];
      nextItems[index - 1] = temp;
    } else if (direction === "right" && index < nextItems.length - 1) {
      const temp = nextItems[index];
      nextItems[index] = nextItems[index + 1];
      nextItems[index + 1] = temp;
    }
    setMediaItems(nextItems);
  };

  const getLocation = () => {
    if (navigator.geolocation) {
      toast.info("Acquiring GPS location coordinates...");
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          setLocation({ lat, lng });
          
          toast.loading("Resolving coordinates to human-friendly address...", { id: "geocoding" });
          const address = await fetchHumanFriendlyAddress(lat, lng);
          setLocationDescription(address);
          toast.dismiss("geocoding");
          toast.success("Coordinates and address captured successfully!");
        },
        async (error) => {
          console.error(error);
          toast.error("Failed to acquire high-accuracy location. Using fallback.");
          const lat = 40.7128;
          const lng = -74.0060;
          setLocation({ lat, lng });
          
          toast.loading("Resolving default location to human-friendly address...", { id: "geocoding" });
          const address = await fetchHumanFriendlyAddress(lat, lng);
          setLocationDescription(address);
          toast.dismiss("geocoding");
        }
      );
    } else {
      toast.error("Geolocation is not supported by your browser.");
      const lat = 40.7128;
      const lng = -74.0060;
      setLocation({ lat, lng });
      setLocationDescription("New York City, NY, USA");
    }
  };

  // Triggers single Gemini API call to analyze all selected media items
  const analyzeWithAI = async () => {
    if (mediaItems.length === 0) {
      toast.error("Please provide at least one image or video.");
      return;
    }
    if (!location) {
      toast.error("Location coordinates are required before analysis.");
      return;
    }

    setAnalyzing(true);
    setInvalidIssue(null);

    try {
      // Map all items to a simplified format for server API payload
      const analysisPayload = mediaItems.map(item => ({
        type: item.type,
        // Send base64 image or extracted video frame
        base64: item.base64 || ""
      }));

      const response = await fetch("/api/analyze-issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          mediaItems: analysisPayload,
          location: location
        })
      });

      if (!response.ok) {
        throw new Error("Analysis request failed");
      }
      
      const data = await response.json();

      // Check validation
      if (data.valid === false) {
        setInvalidIssue({
          valid: false,
          reason: data.reason || "This media does not appear to contain a genuine civic or infrastructure issue."
        });
        toast.warning("AI Validation Notice", {
          description: "This issue does not qualify for civic action. See details below."
        });
        return;
      }

      // Populate valid fields
      setTitle(data.title || "New Civic Report");
      setDescription(data.description || "");
      setSummary(data.summary || "");
      
      const matchedCat = categories.find(
        c => c.toLowerCase() === (data.category || "").toLowerCase()
      );
      setCategory(matchedCat || "Other");

      const rawSev = Number(data.severity);
      setSeverity(isNaN(rawSev) ? 5 : Math.max(1, Math.min(10, rawSev)));

      setConfidence(data.confidence || 95);
      setRecommendedAction(data.recommendedAction || "");
      setEstimatedImpact(data.estimatedImpact || "");
      setDuplicateRisk(data.duplicateRisk || "Low");
      
      toast.success("🤖 AI Analysis Complete!", {
        description: "Report details automatically generated."
      });
      setStep(2);
    } catch (error) {
      console.error(error);
      toast.error("🤖 AI Assistant Busy", {
        description: "Our AI assistant is currently helping other citizens. Please try again shortly."
      });
      // Fallback manual populate
      setTitle("Civic Issue Report");
      setDescription("");
      setSummary("");
      setCategory("Other");
      setSeverity(5);
      setStep(2);
    } finally {
      setAnalyzing(false);
    }
  };

  // Helper to read File directly as base64 for final submission
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = err => reject(err);
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async () => {
    if (!user || !profile) return;
    setLoading(true);

    try {
      const secureUrls: string[] = [];
      const secureTypes: string[] = [];

      // Sequential uploads of all media items to Cloudinary
      for (let i = 0; i < mediaItems.length; i++) {
        const item = mediaItems[i];
        setUploadProgress(`Uploading item ${i + 1} of ${mediaItems.length}...`);

        let base64ToUpload = "";
        if (item.type === "image") {
          base64ToUpload = item.base64;
        } else {
          // For video upload, we need the actual video file as base64 (not the extracted keyframe)
          base64ToUpload = await fileToBase64(item.file);
        }

        const uploadRes = await fetch("/api/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ 
            fileBase64: base64ToUpload, 
            resourceType: item.type === "video" ? "video" : "image" 
          })
        });

        if (uploadRes.ok) {
          const uploadData = await uploadRes.json();
          secureUrls.push(uploadData.url);
          secureTypes.push(item.type);
        } else {
          throw new Error("Cloudinary upload failed");
        }
      }

      setUploadProgress("Storing report in Firestore...");

      // Prepare fallback image and arrays for backwards compatibility
      const firstImageUrl = secureUrls.find((url, index) => secureTypes[index] === "image") || secureUrls[0] || "";
      const allImageUrls = secureUrls.filter((url, index) => secureTypes[index] === "image");
      const allVideoUrls = secureUrls.filter((url, index) => secureTypes[index] === "video");

      // Save report document
      await addDoc(collection(db, "reports"), {
        title,
        description,
        summary,
        category,
        severity: Number(severity),
        
        // Multi-media structural arrays
        mediaUrls: secureUrls,
        mediaTypes: secureTypes,
        
        // Backward compatibility properties
        imageUrl: firstImageUrl,
        imageUrls: allImageUrls,
        videoUrls: allVideoUrls,

        latitude: location?.lat,
        longitude: location?.lng,
        locationDescription: locationDescription,
        status: "Reported",
        validationCount: 0,
        upvotes: 0,
        upvotedBy: [],
        reporterId: user.uid,
        reporterName: profile.name || "Citizen",
        reporterPhotoUrl: profile.photoUrl || "",
        reporterEmail: user.email || "guest@example.com",
        aiConfidence: confidence,
        recommendedAction,
        estimatedImpact,
        duplicateRisk,
        pointsAwarded: 20,
        timestamp: Date.now(),
        createdAt: new Date().toISOString()
      });

      // Award points (+20)
      await awardPoints(20, "Report Submission");

      // Celebrate success!
      canvasConfetti({
        particleCount: 200,
        spread: 100,
        origin: { y: 0.5 }
      });

      toast.success("🎉 Report Published!", {
        description: "Successfully submitted! You earned +20 Civic Points."
      });

      navigate("/");
    } catch (error) {
      console.error(error);
      toast.error("📸 Upload Problem", {
        description: "We couldn't upload your media right now. Please try again."
      });
    } finally {
      setLoading(false);
      setUploadProgress("");
    }
  };

  return (
    <div className="p-4 md:p-8 max-w-3xl mx-auto w-full font-sans">
      <div className="mb-8">
        <h1 className="text-3xl font-black tracking-tight text-slate-900 flex items-center gap-2">
          <Sparkles className="w-8 h-8 text-indigo-600 animate-pulse" />
          Report Civic Issue
        </h1>
        <p className="text-slate-500 mt-1">Help improve your neighborhood with optimized multi-media AI analysis.</p>
      </div>

      {/* Progress Wizard */}
      <div className="flex justify-between mb-8 relative px-4">
        <div className="absolute top-1/2 left-0 right-0 h-1 bg-slate-200 -translate-y-1/2 z-0"></div>
        <div 
          className="absolute top-1/2 left-0 h-1 bg-indigo-600 -translate-y-1/2 z-0 transition-all duration-300" 
          style={{ width: `${((step - 1) / 1) * 100}%` }}
        ></div>
        
        {[1, 2].map((s) => (
          <div 
            key={s} 
            className={`relative z-10 flex items-center justify-center w-10 h-10 rounded-full font-black border-2 transition-all duration-300 ${
              step >= s ? "bg-indigo-600 border-indigo-600 text-white shadow-lg" : "bg-white border-slate-300 text-slate-500"
            }`}
          >
            {step > s ? <CheckCircle2 className="w-5 h-5" /> : s}
          </div>
        ))}
      </div>

      {invalidIssue && (
        <Card className="border-red-200 bg-red-50/50 mb-6 shadow-sm overflow-hidden">
          <CardHeader className="bg-red-50 border-b border-red-100 py-3 flex flex-row items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-red-600 shrink-0" />
            <CardTitle className="text-red-900 text-base font-bold">AI Validation Warning</CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-2">
            <p className="text-sm text-red-800 leading-relaxed font-semibold">
              The AI analyzer determined that this submission might not be a valid civic issue:
            </p>
            <p className="text-sm text-red-700 bg-white p-3 rounded-xl border border-red-100 shadow-sm leading-relaxed">
              &ldquo;{invalidIssue.reason}&rdquo;
            </p>
            <p className="text-xs text-red-500 font-medium">
              * Please provide clear photos or videos of neighborhood hazards, damages, or municipal issues to analyze.
            </p>
          </CardContent>
        </Card>
      )}

      <Card className="shadow-md border-slate-100 overflow-hidden">
        <CardHeader className="bg-slate-50 border-b border-slate-100">
          <CardTitle className="text-xl text-slate-800 font-black">
            {step === 1 ? "1. Media Evidence & Location" : "2. Review AI Suggested Report"}
          </CardTitle>
          <CardDescription className="text-slate-500">
            {step === 1 
              ? "Upload photos and videos showing the issue. Keep within the 3 items maximum." 
              : "Verify report details automatically extracted by Gemini multimodal AI."}
          </CardDescription>
        </CardHeader>
        
        <CardContent className="space-y-6 pt-6">
          {step === 1 && (
            <div className="space-y-6">
              {/* Media selection buttons group */}
              <div className="space-y-3">
                <Label className="text-sm font-bold text-slate-700">Add Photos & Videos (Up to 3 total items)</Label>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    className="flex flex-col items-center justify-center h-20 gap-1.5 rounded-2xl hover:border-indigo-400 hover:bg-slate-50/50"
                    onClick={() => takePhotoInputRef.current?.click()}
                    disabled={mediaItems.length >= 3 || loading}
                  >
                    <Camera className="w-5 h-5 text-indigo-600" />
                    <span className="text-[11px] font-black">📷 Take Photo</span>
                  </Button>
                  
                  <Button
                    type="button"
                    variant="outline"
                    className="flex flex-col items-center justify-center h-20 gap-1.5 rounded-2xl hover:border-indigo-400 hover:bg-slate-50/50"
                    onClick={() => selectPhotosInputRef.current?.click()}
                    disabled={mediaItems.length >= 3 || loading}
                  >
                    <Image className="w-5 h-5 text-indigo-600" />
                    <span className="text-[11px] font-black">🖼 Select Photos</span>
                  </Button>
                  
                  <Button
                    type="button"
                    variant="outline"
                    className="flex flex-col items-center justify-center h-20 gap-1.5 rounded-2xl hover:border-indigo-400 hover:bg-slate-50/50"
                    onClick={() => recordVideoInputRef.current?.click()}
                    disabled={mediaItems.length >= 3 || loading}
                  >
                    <Video className="w-5 h-5 text-indigo-600" />
                    <span className="text-[11px] font-black">🎥 Record Video</span>
                  </Button>
                  
                  <Button
                    type="button"
                    variant="outline"
                    className="flex flex-col items-center justify-center h-20 gap-1.5 rounded-2xl hover:border-indigo-400 hover:bg-slate-50/50"
                    onClick={() => selectVideoInputRef.current?.click()}
                    disabled={mediaItems.length >= 3 || loading}
                  >
                    <Upload className="w-5 h-5 text-indigo-600" />
                    <span className="text-[11px] font-black">📁 Select Video</span>
                  </Button>
                </div>

                {/* Hidden input tags */}
                <input 
                  type="file" 
                  ref={takePhotoInputRef} 
                  accept="image/*" 
                  capture="environment" 
                  className="hidden" 
                  onChange={(e) => handleMediaAddition(e.target.files, "image")} 
                />
                <input 
                  type="file" 
                  ref={selectPhotosInputRef} 
                  accept="image/*" 
                  multiple 
                  className="hidden" 
                  onChange={(e) => handleMediaAddition(e.target.files, "image")} 
                />
                <input 
                  type="file" 
                  ref={recordVideoInputRef} 
                  accept="video/*" 
                  capture="environment" 
                  className="hidden" 
                  onChange={(e) => handleMediaAddition(e.target.files, "video")} 
                />
                <input 
                  type="file" 
                  ref={selectVideoInputRef} 
                  accept="video/*" 
                  multiple 
                  className="hidden" 
                  onChange={(e) => handleMediaAddition(e.target.files, "video")} 
                />
              </div>

              {/* Local Media Gallery Preview */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <Label className="text-sm font-extrabold text-slate-800">
                    Selected Evidence Preview
                  </Label>
                  <span className={`text-xs font-black px-2.5 py-1 rounded-full ${
                    mediaItems.length === 3 ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-500"
                  }`}>
                    Selected Media: {mediaItems.length}/3
                  </span>
                </div>

                {mediaItems.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {mediaItems.map((item, idx) => (
                      <div 
                        key={item.id} 
                        className="group relative border border-slate-200 bg-slate-50/50 rounded-2xl overflow-hidden p-2 flex flex-col justify-between shadow-sm transition-all hover:shadow"
                      >
                        {/* Media display aspect ratio square */}
                        <div className="relative aspect-video md:aspect-square bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center">
                          {item.type === "image" ? (
                            <img 
                              src={item.previewUrl} 
                              alt="Preview" 
                              className="object-contain w-full h-full" 
                            />
                          ) : (
                            <div className="relative w-full h-full flex items-center justify-center">
                              {/* Video placeholder display with frame as background */}
                              {item.base64 ? (
                                <img 
                                  src={item.base64} 
                                  alt="Frame" 
                                  className="absolute inset-0 w-full h-full object-cover opacity-50 filter blur-sm" 
                                />
                              ) : null}
                              <video 
                                src={item.previewUrl} 
                                className="object-contain w-full h-full z-10"
                                preload="metadata"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/20 z-20 pointer-events-none">
                                <Play className="w-8 h-8 text-white fill-white drop-shadow" />
                              </div>
                            </div>
                          )}

                          {/* Fullscreen zoom action */}
                          <button
                            type="button"
                            className="absolute top-2 left-2 bg-black/60 text-white hover:bg-black/80 p-1.5 rounded-lg z-30 transition-colors"
                            onClick={() => setFullscreenMedia(item)}
                            title="Fullscreen Preview"
                          >
                            <Maximize2 className="w-3.5 h-3.5" />
                          </button>

                          {/* Remove button */}
                          <button
                            type="button"
                            className="absolute top-2 right-2 bg-red-600 text-white hover:bg-red-700 p-1.5 rounded-lg z-30 transition-colors shadow"
                            onClick={() => removeMediaItem(item.id)}
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {/* Order adjustment controllers */}
                        <div className="flex items-center justify-between mt-2 pt-1 border-t border-slate-100">
                          <span className="text-[10px] font-extrabold text-slate-400 capitalize">
                            {idx + 1}. {item.type} Evidence
                          </span>

                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-lg hover:bg-slate-100"
                              disabled={idx === 0}
                              onClick={() => moveMediaItem(idx, "left")}
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 rounded-lg hover:bg-slate-100"
                              disabled={idx === mediaItems.length - 1}
                              onClick={() => moveMediaItem(idx, "right")}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center text-center">
                    <Camera className="w-12 h-12 text-slate-300 mb-2 animate-bounce" />
                    <p className="text-sm text-slate-500 font-bold mb-1">Evidence Required</p>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Please use the camera options above to add up to 3 visual proofs showing the civic infrastructure hazard.
                    </p>
                  </div>
                )}
              </div>

              {/* Geolocation Section */}
              <div className="space-y-3 pt-2">
                <Label className="text-sm font-bold text-slate-700">Location Coordinates (GPS Validation)</Label>
                <div className="flex items-center gap-4">
                  <Button 
                    type="button" 
                    variant={location ? "default" : "outline"} 
                    onClick={getLocation} 
                    className={`rounded-xl h-11 px-5 font-bold transition-all ${
                      location ? "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600" : "hover:bg-slate-50"
                    }`}
                  >
                    <MapPin className="w-4 h-4 mr-2" />
                    {location ? "GPS Coordinates Captured" : "Capture GPS Coordinates"}
                  </Button>
                  {location && (
                    <span className="text-sm text-emerald-600 font-bold flex items-center">
                      <CheckCircle2 className="w-4 h-4 mr-1.5 fill-emerald-50 text-emerald-600" /> Location Set
                    </span>
                  )}
                </div>
                
                <div className="w-full bg-slate-50 p-4 rounded-xl border border-slate-100 text-slate-600 text-xs font-mono">
                  {location ? (
                    <div className="space-y-1">
                      <p className="text-slate-800 font-bold font-sans">Geotag Accuracy:</p>
                      <p className="font-sans text-slate-600 italic mb-2">{locationDescription}</p>
                      <p>Latitude: {location.lat.toFixed(6)}</p>
                      <p>Longitude: {location.lng.toFixed(6)}</p>
                    </div>
                  ) : (
                    <span className="text-slate-400">Please capture your device GPS coordinates to register exactly where the civic issue resides.</span>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              {/* AI Badge header */}
              <div className="bg-gradient-to-r from-indigo-50 via-purple-50 to-white border border-indigo-100 rounded-2xl p-5 flex gap-4 shadow-sm">
                <div className="bg-indigo-600 text-white p-2.5 rounded-2xl h-fit shadow-md">
                  <Sparkles className="w-6 h-6 animate-pulse" />
                </div>
                <div className="w-full">
                  <h4 className="font-black text-slate-800 text-lg flex items-center gap-2">
                    Gemini Multimodal Analysis
                    <span className="text-xs bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-full font-bold">
                      {confidence}% AI Confidence
                    </span>
                  </h4>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    Gemini analysed your evidence files and formulated report details. Review, refine or modify the populated parameters.
                  </p>
                  
                  {recommendedAction && (
                    <div className="mt-3 bg-white p-3 rounded-xl border border-slate-100 shadow-sm">
                      <p className="text-xs font-extrabold text-indigo-700 uppercase tracking-wide">Recommended Civic Action</p>
                      <p className="text-xs text-slate-600 mt-1 font-medium">{recommendedAction}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Form Fields */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Category dropdown */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-bold text-slate-700">Category</Label>
                    <select 
                      value={category} 
                      onChange={e => setCategory(e.target.value)} 
                      className="w-full rounded-xl border border-slate-200 h-10 px-3 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      {categories.map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>

                  {/* Duplicate risk */}
                  <div className="space-y-1.5">
                    <Label className="text-sm font-bold text-slate-700">AI Duplicate Risk Assessment</Label>
                    <div className={`h-10 px-3 rounded-xl border flex items-center text-sm font-semibold capitalize ${
                      duplicateRisk.toLowerCase() === "high" ? "bg-red-50 text-red-700 border-red-100" :
                      duplicateRisk.toLowerCase() === "medium" ? "bg-amber-50 text-amber-700 border-amber-100" :
                      "bg-emerald-50 text-emerald-700 border-emerald-100"
                    }`}>
                      <AlertTriangle className="w-4 h-4 mr-2" />
                      {duplicateRisk} Duplicate Risk
                    </div>
                  </div>
                </div>

                {/* Severity rating */}
                <div className="space-y-2 p-4 bg-slate-50 border border-slate-100 rounded-xl">
                  <div className="flex justify-between items-center">
                    <Label className="text-sm font-extrabold text-slate-800">Community Severity Rating</Label>
                    <span className={`text-xs font-black px-3 py-1 rounded-full ${
                      severity >= 8 ? "bg-red-100 text-red-700" :
                      severity >= 5 ? "bg-amber-100 text-amber-700" :
                      "bg-emerald-100 text-emerald-700"
                    }`}>
                      Severity: {severity}/10
                    </span>
                  </div>
                  <Input 
                    type="range" 
                    min="1" 
                    max="10" 
                    value={severity} 
                    onChange={e => setSeverity(Number(e.target.value))} 
                    className="w-full cursor-pointer accent-indigo-600 mt-2"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-bold px-1 uppercase tracking-wider">
                    <span>1 - Minor</span>
                    <span>5 - Moderate</span>
                    <span>10 - Critical</span>
                  </div>
                </div>

                {/* Title */}
                <div className="space-y-1.5">
                  <Label htmlFor="title" className="text-sm font-bold text-slate-700">Report Title</Label>
                  <Input 
                    id="title" 
                    value={title} 
                    onChange={e => setTitle(e.target.value)} 
                    placeholder="Short, action-oriented title"
                    className="rounded-xl border-slate-200"
                  />
                </div>

                {/* Summary */}
                <div className="space-y-1.5">
                  <Label htmlFor="summary" className="text-sm font-bold text-slate-700">Concise One-Sentence Summary</Label>
                  <Input 
                    id="summary" 
                    value={summary} 
                    onChange={e => setSummary(e.target.value)} 
                    placeholder="E.g., Large hazardous pothole blocking pedestrian crossing"
                    className="rounded-xl border-slate-200"
                  />
                </div>

                {/* Description */}
                <div className="space-y-1.5">
                  <Label htmlFor="description" className="text-sm font-bold text-slate-700">Full Description</Label>
                  <Textarea 
                    id="description" 
                    rows={4} 
                    value={description} 
                    onChange={e => setDescription(e.target.value)} 
                    placeholder="Describe size, immediate danger, and any other relevant contexts"
                    className="rounded-xl border-slate-200 leading-relaxed"
                  />
                </div>

                {estimatedImpact && (
                  <div className="space-y-1.5 p-3.5 bg-indigo-50/30 border border-indigo-100/50 rounded-xl">
                    <p className="text-xs font-extrabold text-indigo-800 uppercase tracking-wide">Predicted Community Impact</p>
                    <p className="text-xs text-slate-600 leading-relaxed font-medium mt-1">{estimatedImpact}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
        
        <CardFooter className="flex justify-between border-t p-6 bg-slate-50">
          {step === 2 ? (
            <Button variant="outline" onClick={() => setStep(1)} disabled={loading} className="rounded-xl font-bold">
              Back to Media
            </Button>
          ) : <div />}
          
          {step === 1 ? (
            <Button 
              onClick={analyzeWithAI} 
              disabled={analyzing || mediaItems.length === 0 || !location} 
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-black rounded-xl h-11 px-6 shadow-md hover:shadow-lg transition-all active:scale-95 disabled:opacity-50"
            >
              {analyzing ? (
                <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Analyzing Evidence...</>
              ) : (
                <><Sparkles className="w-5 h-5 mr-2 fill-white animate-pulse" /> Analyze with Gemini</>
              )}
            </Button>
          ) : (
            <Button 
              onClick={handleSubmit} 
              disabled={loading || !title.trim()} 
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl h-11 px-7 shadow-md hover:shadow-lg transition-all active:scale-95"
            >
               {loading ? (
                 <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> {uploadProgress || "Publishing..."}</>
               ) : (
                 "Publish & Earn +20 Points"
               )}
            </Button>
          )}
        </CardFooter>
      </Card>

      {/* Fullscreen Media Modal */}
      {fullscreenMedia && (
        <div className="fixed inset-0 bg-black/95 z-50 flex flex-col items-center justify-center p-4">
          <button
            type="button"
            className="absolute top-4 right-4 bg-white/10 hover:bg-white/20 text-white p-2 rounded-full transition-colors z-50"
            onClick={() => setFullscreenMedia(null)}
          >
            <X className="w-6 h-6" />
          </button>
          
          <div className="w-full max-w-4xl h-[80vh] flex items-center justify-center">
            {fullscreenMedia.type === "image" ? (
              <img 
                src={fullscreenMedia.previewUrl} 
                alt="Fullscreen Preview" 
                className="max-w-full max-h-full object-contain rounded-lg" 
              />
            ) : (
              <video 
                src={fullscreenMedia.previewUrl} 
                className="max-w-full max-h-full rounded-lg" 
                controls 
                autoPlay 
              />
            )}
          </div>
          
          <p className="text-white/60 text-xs font-bold font-mono mt-4 capitalize">
            {fullscreenMedia.type} Preview: {fullscreenMedia.file.name} ({(fullscreenMedia.file.size / (1024 * 1024)).toFixed(2)} MB)
          </p>
        </div>
      )}
    </div>
  );
}
