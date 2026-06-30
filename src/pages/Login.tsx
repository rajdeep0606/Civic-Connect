import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Navigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import ThemeToggle from '../components/ThemeToggle';
import logo from '../../assets/logo.png';

export default function Login() {
  const { user, loginWithGoogle, loginWithEmail, registerWithEmail, loginAsGuest, loading: authLoading } = useAuth();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await loginWithGoogle();
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        toast.error('Sign-in cancelled. Please try again.');
      } else {
        toast.error('Failed to sign in with Google. Please try again.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password || (isRegistering && !name)) {
      toast.error('Please fill in all fields.');
      return;
    }
    
    setIsLoggingIn(true);
    try {
      if (isRegistering) {
        await registerWithEmail(email, password, name);
        toast.success('Account created successfully!');
      } else {
        await loginWithEmail(email, password);
        toast.success('Signed in successfully!');
      }
    } catch (error: any) {
      toast.error(error.message || 'Authentication failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGuestLogin = async () => {
    setIsLoggingIn(true);
    try {
      await loginAsGuest();
      toast.success('Logged in as guest.');
    } catch (error: any) {
      toast.error('Failed to login as guest.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  if (authLoading) return <div className="h-screen w-screen flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-emerald-600" /></div>;

  if (user) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col justify-center py-6 sm:py-12 px-4 sm:px-6 lg:px-8 font-sans text-slate-900 dark:text-slate-100 transition-colors duration-300 relative">
      {/* Absolute floating Theme Toggle in top-right */}
      <div className="absolute top-4 right-4 z-50">
        <ThemeToggle />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <div className="mx-auto w-20 h-20 bg-white dark:bg-slate-850 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-emerald-200 dark:shadow-none">
          <img src={logo} alt="CivicConnect Logo" className="w-16 h-16 object-contain" />
        </div>
        <h2 className="text-center text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          CivicConnect
        </h2>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400 font-medium">
          Engage with your community and report local issues.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="shadow-md border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-850">
          <CardHeader>
            <CardTitle className="text-center text-slate-800 dark:text-white">
              {isRegistering ? 'Create an Account' : 'Welcome Back'}
            </CardTitle>
            <CardDescription className="text-center text-slate-500 dark:text-slate-400">
              {isRegistering ? 'Sign up to start reporting issues.' : 'Sign in to continue to CivicConnect.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            
            <form onSubmit={handleEmailAuth} className="space-y-4">
              {isRegistering && (
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input 
                    id="name" 
                    placeholder="John Doe" 
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={isLoggingIn}
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email address</Label>
                <Input 
                  id="email" 
                  type="email" 
                  placeholder="name@example.com" 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isLoggingIn}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input 
                  id="password" 
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoggingIn}
                />
              </div>
              <Button type="submit" disabled={isLoggingIn} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold h-10">
                {isLoggingIn ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  isRegistering ? 'Create Account' : 'Sign in'
                )}
              </Button>
            </form>

            <div className="relative my-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white dark:bg-slate-850 px-2 text-slate-500 dark:text-slate-400 font-bold">Or continue with</span>
              </div>
            </div>

            <Button onClick={handleGoogleLogin} disabled={isLoggingIn} className="w-full bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-sm font-bold h-10">
              {isLoggingIn ? (
                <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
              ) : (
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                </svg>
              )}
              Google
            </Button>

            <Button onClick={handleGuestLogin} variant="outline" disabled={isLoggingIn} className="w-full text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 font-bold h-10 border-dashed hover:bg-slate-50 dark:hover:bg-slate-800">
              Continue as Guest
            </Button>
            
            <div className="mt-4 text-center text-sm">
              <span className="text-slate-500 dark:text-slate-400">
                {isRegistering ? 'Already have an account?' : 'Don\'t have an account?'}
              </span>{' '}
              <button 
                type="button"
                onClick={() => setIsRegistering(!isRegistering)}
                className="text-emerald-600 dark:text-emerald-400 font-bold hover:underline"
              >
                {isRegistering ? 'Sign in' : 'Sign up'}
              </button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
