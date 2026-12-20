import {initializeApp} from 'firebase/app'
import {initializeAuth,inMemoryPersistence,browserPopupRedirectResolver,GoogleAuthProvider,GithubAuthProvider,signInWithPopup,createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut} from 'firebase/auth'
let auth
export async function authenticate(config,action,form,provider){
 auth??=initializeAuth(initializeApp(config),{persistence:inMemoryPersistence,popupRedirectResolver:browserPopupRedirectResolver})
 try{
  if(action==='forgot'){
   try{await sendPasswordResetEmail(auth,form.email)}catch(err){if(err.code!=='auth/user-not-found')throw err}
   return {message:'If an account exists, check your email for a reset link.'}
  }
  const {user}=provider?await signInWithPopup(auth,provider==='google'?new GoogleAuthProvider():new GithubAuthProvider()):
   action==='register'?await createUserWithEmailAndPassword(auth,form.email,form.pass):await signInWithEmailAndPassword(auth,form.email,form.pass)
  if(!user.emailVerified){
   await sendEmailVerification(user)
   return {message:'Verification email sent. Follow the link, then sign in here.'}
  }
  return {idToken:await user.getIdToken(true)}
 }catch(err){
  if(err.code==='auth/popup-closed-by-user')throw Error('Sign-in cancelled.')
  if(err.code==='auth/too-many-requests')throw Error('Please wait before trying again.')
  throw Error('Could not complete sign-in. Check the account, provider and email verification.')
 }finally{await signOut(auth)}
}
