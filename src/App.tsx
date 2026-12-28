import React, { useState, useEffect } from 'react';
import AuthScreen from './components/AuthScreen';
import MainApp from './components/MainApp';
import InstallPromptBanner from './components/InstallPromptBanner';

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('ag_current_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed && typeof parsed === 'object') {
          const { password: _password, ...safeUser } = parsed;
          setCurrentUser(safeUser);
          if ('password' in parsed) {
            localStorage.setItem('ag_current_user', JSON.stringify(safeUser));
          }
        }
      } catch (e) {
        console.warn('Could not parse saved user from localStorage', e);
        localStorage.removeItem('ag_current_user');
      }
    }
  }, []);

  const handleLogin = (user: any) => {
    const { password: _password, ...safeUser } = user || {};
    setCurrentUser(safeUser);
    try {
      localStorage.setItem('ag_current_user', JSON.stringify(safeUser));
    } catch(e) {
      console.warn('Could not save user to localStorage', e);
      // If it fails, try to save a stripped down version or clear
      localStorage.removeItem('ag_current_user');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem('ag_current_user');
  };

  return (
    <div className="phone-wrapper">
      <div className="phone-screen">
        {!currentUser ? (
          <AuthScreen onLogin={handleLogin} />
        ) : (
          <MainApp currentUser={currentUser} onLogout={handleLogout} />
        )}
        <InstallPromptBanner />
      </div>
    </div>
  );
}
