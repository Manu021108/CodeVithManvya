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
   return {message:'Verification email sent. Open the newest link, then return to this form.'}
  }
  if(action==='resend')return {message:'Your email is already verified.'}
  return {idToken:await user.getIdToken(true)}
 }catch(err){
  if(err.code==='auth/email-already-in-use')throw Error('If you already started registration, enter your original password and click Resend verification email. For an existing account, sign in.')
  if(['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].includes(err.code))throw Error('Check your email and original password. Use Forgot password on the sign-in page if needed.')
  if(err.code==='auth/network-request-failed')throw Error('Could not reach Firebase. Check your connection and try again.')
  if(err.code==='auth/popup-closed-by-user')throw Error('Sign-in cancelled.')
  if(err.code==='auth/too-many-requests')throw Error('Please wait before trying again.')
  throw Error('Could not complete sign-in. Check the account, provider and email verification.')
 }finally{await signOut(auth)}
}
