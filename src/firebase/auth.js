import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  deleteUser,
  reauthenticateWithCredential,
  EmailAuthProvider,
  onAuthStateChanged as firebaseOnAuthStateChanged,
} from 'firebase/auth'
import { auth, firebaseEnabled } from './config.js'

function requireAuth() {
  if (!firebaseEnabled || !auth) {
    throw new Error('Cloud sync is not configured for this deployment')
  }
  return auth
}

export async function signUp(email, password) {
  const { user } = await createUserWithEmailAndPassword(requireAuth(), email, password)
  return user
}

export async function signIn(email, password) {
  const { user } = await signInWithEmailAndPassword(requireAuth(), email, password)
  return user
}

export async function signOutUser() {
  await signOut(requireAuth())
}

export async function resetPassword(email) {
  await sendPasswordResetEmail(requireAuth(), email)
}

function requireUser() {
  const user = requireAuth().currentUser
  if (!user) throw new Error('Sign in first.')
  return user
}

/** Firebase only lets a sensitive change through shortly after a sign-in, so re-confirm the password first. */
export async function reauthenticate(password) {
  const user = requireUser()
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password))
}

export async function updateAccountPassword(newPassword) {
  await updatePassword(requireUser(), newPassword)
}

export async function sendVerificationEmail() {
  await sendEmailVerification(requireUser())
}

/** Re-reads the account from Firebase and returns whether its email is verified. */
export async function refreshEmailVerified() {
  const user = requireUser()
  await user.reload()
  return user.emailVerified
}

export async function deleteAuthAccount() {
  await deleteUser(requireUser())
}

/** No-ops (returns a no-op unsubscribe) when Firebase isn't configured. */
export function onAuthStateChanged(callback) {
  if (!firebaseEnabled || !auth) return () => {}
  return firebaseOnAuthStateChanged(auth, callback)
}
