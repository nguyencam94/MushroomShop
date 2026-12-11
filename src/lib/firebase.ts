import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, collection, addDoc, serverTimestamp, query, orderBy, onSnapshot, updateDoc, deleteDoc, setDoc, getDocs, where } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

const googleProvider = new GoogleAuthProvider();

export const loginWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Login failed:", error);
    throw error;
  }
};

export const logout = () => signOut(auth);

// Helper to test connection as required by system instructions
export async function testFirestoreConnection() {
  try {
    // We try to get a non-existent doc just to test connectivity
    await getDocFromServer(doc(db, 'system', 'health'));
    console.log("Firebase connected successfully");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration or internet connection.");
    } else {
      console.error("Firebase connection error:", error);
    }
  }
}

// Interfaces based on blueprint
export interface Product {
  id?: string;
  name: string;
  description: string;
  price: number;
  unit?: string;
  imageUrl: string;
  sellerId: string;
  sellerName: string;
  category: string;
  stock?: number;
  soldCount?: number;
  dailyHarvestQty?: number;
  harvestDate?: string;
  harvestBatch?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface CartItem {
  id?: string;
  productId: string;
  productName: string;
  price: number;
  unit?: string;
  imageUrl: string;
  quantity: number;
  sellerId: string;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}
