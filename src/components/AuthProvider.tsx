import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { doc, setDoc, serverTimestamp, getDocFromServer, updateDoc, onSnapshot, collection } from 'firebase/firestore';
import { GUEST_CART_EVENT, getGuestCart } from '../lib/guestStore';

interface Profile {
  role?: 'buyer' | 'seller' | 'admin';
  storeName?: string;
  storeDescription?: string;
  fullName?: string;
  nickname?: string;
  phoneNumber?: string;
  address?: string;
  personalId?: string;
}

interface AuthContextType {
  user: User | null;
  profile: Profile | null;
  cartCount: number;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType>({ user: null, profile: null, cartCount: 0, loading: true });

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let profileUnsubscribe: (() => void) | undefined;
    let cartUnsubscribe: (() => void) | undefined;
    let guestCleanup: (() => void) | undefined;

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (guestCleanup) {
        guestCleanup();
        guestCleanup = undefined;
      }

      if (user) {
        const userRef = doc(db, 'users', user.uid);
        
        // Listener for profile with error handler
        profileUnsubscribe = onSnapshot(userRef, (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setProfile({
              role: data.role || 'buyer',
              storeName: data.storeName,
              storeDescription: data.storeDescription,
              fullName: data.fullName,
              nickname: data.nickname,
              phoneNumber: data.phoneNumber,
              address: data.address,
              personalId: data.personalId
            });
          }
        }, (error) => {
          handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
        });

        // Listener for cart count with error handler
        const cartRef = collection(db, 'users', user.uid, 'cart');
        cartUnsubscribe = onSnapshot(cartRef, (snap) => {
          setCartCount(snap.size);
        }, (error) => {
          handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/cart`);
        });

        // Sync logic safely handled
        try {
          const userSnap = await getDocFromServer(userRef);
          const shortId = user.uid.substring(0, 6).toUpperCase();
          const personalId = `NSV-${shortId}`;

          if (!userSnap.exists()) {
            const newProfile = {
              displayName: user.displayName,
              email: user.email,
              photoURL: user.photoURL,
              role: 'buyer',
              personalId: personalId,
              createdAt: serverTimestamp(),
              lastSeen: serverTimestamp(),
            };
            await setDoc(userRef, newProfile);
          } else {
            const data = userSnap.data();
            const updates: any = {
              displayName: user.displayName,
              email: user.email,
              photoURL: user.photoURL,
              lastSeen: serverTimestamp(),
            };
            
            // Ensure personalId exists for old users
            if (!data.personalId) {
              updates.personalId = personalId;
            }

            await updateDoc(userRef, updates);
          }
        } catch (syncError) {
          console.warn("User sync warning:", syncError);
        } finally {
          setLoading(false);
        }
      } else {
        setProfile(null);
        if (profileUnsubscribe) profileUnsubscribe();
        if (cartUnsubscribe) cartUnsubscribe();

        const syncGuestCount = () => setCartCount(getGuestCart().length);
        syncGuestCount();
        window.addEventListener(GUEST_CART_EVENT, syncGuestCount);
        window.addEventListener('storage', syncGuestCount);
        guestCleanup = () => {
          window.removeEventListener(GUEST_CART_EVENT, syncGuestCount);
          window.removeEventListener('storage', syncGuestCount);
        };
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (profileUnsubscribe) profileUnsubscribe();
      if (cartUnsubscribe) cartUnsubscribe();
      if (guestCleanup) guestCleanup();
    };
  }, []);

  return (
    <AuthContext.Provider value={{ user, profile, cartCount, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
