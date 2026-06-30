import React, { createContext, useContext, useEffect, useState } from "react";
import { User, onAuthStateChanged, signInWithPopup, signOut, signInWithEmailAndPassword, createUserWithEmailAndPassword, signInAnonymously } from "firebase/auth";
import { auth, db, googleProvider, handleFirestoreError, OperationType } from "../lib/firebase";
import { doc, getDoc, setDoc, updateDoc, increment, collection, query, where, getDocs, orderBy, limit } from "firebase/firestore";
import canvasConfetti from "canvas-confetti";

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoUrl: string;
  points: number;
  level: number;
  streak: number;
  bestStreak: number;
  lastActiveDate: string; // YYYY-MM-DD
  badges: string[];
  joinedAt: number;
}

export interface Achievement {
  name: string;
  description: string;
  points: number;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  unlockedAchievement: Achievement | null;
  setUnlockedAchievement: (achievement: Achievement | null) => void;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, name: string) => Promise<void>;
  loginAsGuest: () => Promise<void>;
  logout: () => Promise<void>;
  awardPoints: (amount: number, reason: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  loading: true,
  unlockedAchievement: null,
  setUnlockedAchievement: () => {},
  loginWithGoogle: async () => {},
  loginWithEmail: async () => {},
  registerWithEmail: async () => {},
  loginAsGuest: async () => {},
  logout: async () => {},
  awardPoints: async () => {},
  refreshProfile: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function getLevelInfo(points: number) {
  if (points >= 5000) return { level: 8, name: "Civic Legend", next: -1, prev: 5000 };
  if (points >= 3500) return { level: 7, name: "Civic Champion", next: 5000, prev: 3500 };
  if (points >= 2000) return { level: 6, name: "Community Hero", next: 3500, prev: 2000 };
  if (points >= 1000) return { level: 5, name: "City Contributor", next: 2000, prev: 1000 };
  if (points >= 500) return { level: 4, name: "Neighborhood Protector", next: 1000, prev: 500 };
  if (points >= 250) return { level: 3, name: "Civic Guardian", next: 500, prev: 250 };
  if (points >= 100) return { level: 2, name: "Community Reporter", next: 250, prev: 100 };
  return { level: 1, name: "Citizen", next: 100, prev: 0 };
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlockedAchievement, setUnlockedAchievement] = useState<Achievement | null>(null);

  const checkBadgeEligibility = async (uid: string, currentProfile: UserProfile): Promise<UserProfile> => {
    let badgesUpdated = [...(currentProfile.badges || [])];
    const triggerNewBadge = (name: string, description: string, bonusPoints: number) => {
      if (!badgesUpdated.includes(name)) {
        badgesUpdated.push(name);
        currentProfile.points += bonusPoints;
        // Trigger celebration
        setTimeout(() => {
          canvasConfetti({
            particleCount: 150,
            spread: 80,
            origin: { y: 0.6 }
          });
          setUnlockedAchievement({
            name,
            description,
            points: bonusPoints
          });
        }, 800);
      }
    };

    try {
      // 1. First Report Badge
      const reportCountQuery = query(collection(db, "reports"), where("reporterId", "==", uid));
      const reportSnapshot = await getDocs(reportCountQuery);
      const reportsCount = reportSnapshot.size;

      if (reportsCount >= 1) {
        triggerNewBadge("🌱 First Report", "Submit your first civic report.", 20);
      }
      if (reportsCount >= 10) {
        triggerNewBadge("📸 Active Reporter", "Submit 10 civic reports.", 50);
      }

      // 2. Community Validator Badge
      const validationCountQuery = query(collection(db, "validations"), where("userId", "==", uid));
      const validationSnapshot = await getDocs(validationCountQuery);
      const validationsCount = validationSnapshot.size;

      if (validationsCount >= 25) {
        triggerNewBadge("🛡 Community Validator", "Validate 25 civic reports.", 100);
      }

      // 3. Streak Badges
      if (currentProfile.streak >= 7) {
        triggerNewBadge("🔥 Dedicated Citizen", "Maintain a 7-day activity streak.", 50);
      }

      // 4. Level Badges
      const lvlInfo = getLevelInfo(currentProfile.points);
      currentProfile.level = lvlInfo.level;

      if (lvlInfo.level >= 3) {
        triggerNewBadge("🚀 Rising Star", "Reach Level 3 (Civic Guardian).", 30);
      }
      if (lvlInfo.level >= 7) {
        triggerNewBadge("💎 Civic Champion", "Reach Level 7 (Civic Champion).", 150);
      }
      if (lvlInfo.level >= 8) {
        triggerNewBadge("👑 Civic Legend", "Reach Level 8 (Civic Legend).", 300);
      }

      // 5. Top Contributor Badge
      const topUsersQuery = query(collection(db, "users"), orderBy("points", "desc"), limit(10));
      const topUsersSnapshot = await getDocs(topUsersQuery);
      const isTop10 = topUsersSnapshot.docs.some(doc => doc.id === uid);
      if (isTop10 && currentProfile.points > 0) {
        triggerNewBadge("🏆 Top Contributor", "Reach the Top 10 leaderboard.", 100);
      }

      // 6. Multi-Media & Rich Report Badges
      let hasMultiMedia = false;
      let hasThreeMedia = false;
      reportSnapshot.forEach(doc => {
        const data = doc.data();
        const mediaUrls = data.mediaUrls || [];
        const mediaTypes = data.mediaTypes || [];
        const hasImg = mediaTypes.includes("image") || !!data.imageUrl || (data.imageUrls && data.imageUrls.length > 0);
        const hasVid = mediaTypes.includes("video") || !!data.videoUrl || (data.videoUrls && data.videoUrls.length > 0);
        if (hasImg && hasVid) {
          hasMultiMedia = true;
        }
        if (mediaUrls.length >= 3 || ((data.imageUrls?.length || 0) + (data.videoUrls?.length || 0)) >= 3) {
          hasThreeMedia = true;
        }
      });

      if (hasMultiMedia) {
        triggerNewBadge("🎥 Multi-Media Historian", "Upload a report containing both images and videos.", 30);
      }
      if (hasThreeMedia) {
        triggerNewBadge("🌟 Civic Eyewitness", "Submit a report with 3 media items.", 40);
      }

      // Save badges and level if changed
      if (JSON.stringify(badgesUpdated) !== JSON.stringify(currentProfile.badges)) {
        currentProfile.badges = badgesUpdated;
        const userDocRef = doc(db, "users", uid);
        await updateDoc(userDocRef, {
          badges: badgesUpdated,
          points: currentProfile.points,
          level: currentProfile.level
        });
      }
    } catch (e) {
      console.error("Error evaluating badges:", e);
    }

    return currentProfile;
  };

  const syncDailyStreak = async (uid: string, currentProfile: UserProfile): Promise<UserProfile> => {
    const todayStr = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    const lastActive = currentProfile.lastActiveDate;

    if (lastActive === todayStr) {
      return currentProfile; // Already active today
    }

    const updatedProfile = { ...currentProfile };
    let streakIncrement = 0;

    if (lastActive) {
      const lastActiveDate = new Date(lastActive);
      const todayDate = new Date(todayStr);
      const diffTime = Math.abs(todayDate.getTime() - lastActiveDate.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      if (diffDays === 1) {
        // Consecutive active day
        updatedProfile.streak += 1;
        streakIncrement = updatedProfile.streak;
      } else {
        // Streak broken
        updatedProfile.streak = 1;
        streakIncrement = 1;
      }
    } else {
      // First active day ever
      updatedProfile.streak = 1;
      streakIncrement = 1;
    }

    // Daily Login reward
    const dailyPoints = 2;
    // Consecutive login bonus (up to +10 additional points)
    const bonusPoints = Math.min(streakIncrement, 10);
    const totalLoginPoints = dailyPoints + bonusPoints;

    updatedProfile.points += totalLoginPoints;
    updatedProfile.lastActiveDate = todayStr;
    if (updatedProfile.streak > (updatedProfile.bestStreak || 0)) {
      updatedProfile.bestStreak = updatedProfile.streak;
    }

    const lvlInfo = getLevelInfo(updatedProfile.points);
    updatedProfile.level = lvlInfo.level;

    // Persist streak and points
    const userDocRef = doc(db, "users", uid);
    await updateDoc(userDocRef, {
      streak: updatedProfile.streak,
      bestStreak: updatedProfile.bestStreak || updatedProfile.streak,
      lastActiveDate: todayStr,
      points: updatedProfile.points,
      level: updatedProfile.level
    });

    return updatedProfile;
  };

  const setupProfile = async (currentUser: User) => {
    try {
      const userDocRef = doc(db, "users", currentUser.uid);
      const userDoc = await getDoc(userDocRef);
      
      let baseProfile: UserProfile;

      if (userDoc.exists()) {
        const data = userDoc.data();
        baseProfile = {
          uid: currentUser.uid,
          name: data.name || data.displayName || currentUser.displayName || "Citizen",
          email: data.email || currentUser.email || "",
          photoUrl: data.photoUrl || data.photoURL || currentUser.photoURL || "",
          points: data.points || 0,
          level: data.level || 1,
          streak: data.streak || 0,
          bestStreak: data.bestStreak || 0,
          lastActiveDate: data.lastActiveDate || "",
          badges: data.badges || [],
          joinedAt: data.joinedAt || Date.now()
        };
      } else {
        baseProfile = {
          uid: currentUser.uid,
          name: currentUser.displayName || "Citizen",
          email: currentUser.email || "",
          photoUrl: currentUser.photoURL || "",
          points: 0,
          level: 1,
          streak: 0,
          bestStreak: 0,
          lastActiveDate: "",
          badges: ["Community Seed"],
          joinedAt: Date.now()
        };

        await setDoc(userDocRef, {
          uid: baseProfile.uid,
          name: baseProfile.name,
          email: baseProfile.email,
          photoUrl: baseProfile.photoUrl,
          points: baseProfile.points,
          level: baseProfile.level,
          streak: baseProfile.streak,
          bestStreak: baseProfile.bestStreak,
          lastActiveDate: baseProfile.lastActiveDate,
          badges: baseProfile.badges,
          joinedAt: baseProfile.joinedAt
        });
      }

      // Sync streak first, then check badges
      let finalProfile = await syncDailyStreak(currentUser.uid, baseProfile);
      finalProfile = await checkBadgeEligibility(currentUser.uid, finalProfile);
      setProfile(finalProfile);
    } catch (error) {
      console.error("Error setting up user profile:", error);
      handleFirestoreError(error, OperationType.GET, "users/" + currentUser.uid);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        await setupProfile(currentUser);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const refreshProfile = async () => {
    if (user) {
      try {
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          const data = userDoc.data();
          let current = {
            uid: user.uid,
            name: data.name || data.displayName || user.displayName || "Citizen",
            email: data.email || user.email || "",
            photoUrl: data.photoUrl || data.photoURL || user.photoURL || "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150",
            points: data.points || 0,
            level: data.level || 1,
            streak: data.streak || 0,
            bestStreak: data.bestStreak || 0,
            lastActiveDate: data.lastActiveDate || "",
            badges: data.badges || [],
            joinedAt: data.joinedAt || Date.now()
          };
          current = await checkBadgeEligibility(user.uid, current);
          setProfile(current);
        }
      } catch (error) {
        console.error("Error refreshing profile:", error);
        handleFirestoreError(error, OperationType.GET, "users/" + user.uid);
      }
    }
  };

  const awardPoints = async (amount: number, reason: string) => {
    if (!user || !profile) return;

    try {
      const userDocRef = doc(db, "users", user.uid);
      const newPoints = profile.points + amount;
      const lvlInfo = getLevelInfo(newPoints);

      await updateDoc(userDocRef, {
        points: increment(amount),
        level: lvlInfo.level
      });

      // Update local profile state
      const updated = {
        ...profile,
        points: newPoints,
        level: lvlInfo.level
      };
      
      const badgeUpdated = await checkBadgeEligibility(user.uid, updated);
      setProfile(badgeUpdated);
    } catch (e) {
      console.error("Error awarding points:", e);
    }
  };

  const loginWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error.code !== "auth/popup-closed-by-user") {
        console.error("Error signing in with Google:", error);
      }
      throw error;
    }
  };

  const loginWithEmail = async (email: string, pass: string) => {
    await signInWithEmailAndPassword(auth, email, pass);
  };

  const registerWithEmail = async (email: string, pass: string, name: string) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
    const userDocRef = doc(db, "users", userCredential.user.uid);
    const initialProfile = {
      uid: userCredential.user.uid,
      name,
      email: userCredential.user.email,
      photoUrl: null,
      points: 0,
      level: 1,
      streak: 1,
      bestStreak: 1,
      lastActiveDate: new Date().toISOString().split("T")[0],
      badges: ["Community Seed"],
      joinedAt: Date.now()
    };
    await setDoc(userDocRef, initialProfile);
  };

  const loginAsGuest = async () => {
    await signInAnonymously(auth);
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      loading,
      unlockedAchievement,
      setUnlockedAchievement,
      loginWithGoogle,
      loginWithEmail,
      registerWithEmail,
      loginAsGuest,
      logout,
      awardPoints,
      refreshProfile
    }}>
      {children}
    </AuthContext.Provider>
  );
};
