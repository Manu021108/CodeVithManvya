# CodeVthManvya identity setup

Start on the no-cost Firebase Spark plan. Current published daily Spark limits include 1,000 verification emails and 150 password resets. Quotas and anti-abuse controls can change. Check [Firebase limits](https://firebase.google.com/docs/auth/limits) and [pricing](https://firebase.google.com/pricing) before a pilot. This build does not require SMS, phone sign-in, Firestore, Functions or an Identity Platform MFA upgrade. TOTP is enforced by the app, not by Firebase across other apps.

## 1. Protect local settings
1. Stop any older app instance. Run from C:\Code with Manvya using Start.cmd or npm start. Use Node 24.12 or later for the installed Firebase browser build tooling. Run npm ci and npm run build:auth on a clean checkout.
2. Open the ignored .env locally in an editor. MFA_KEY is already generated on this machine. Do not change, share, commit or print it. Store a separate protected backup. On a fresh machine with no existing key, use a secret manager to generate 32 random bytes encoded as Base64. Losing the key affects enrolled users. Do not use the development key for deployment.
3. Keep the Firebase lines commented until the whole project is configured. Use a separate DB for provider validation, for example DB=firebase-pilot.sqlite. A database that has entered Firebase mode rejects a silent fallback to password-only sign-in. Never attach pilot project credentials to a production database. The project ID becomes pinned.
4. Without Firebase or SMTP the local app supports unverified development accounts only. This is not deployment mode. Do not collect real personal data there. Never paste credentials into chat.

## 2. Create a Firebase project
1. Open [Firebase Console](https://console.firebase.google.com/), create a dedicated project, choose Spark and skip optional Analytics. Avoid reusing other products' authentication users.
2. From Project overview choose Add app, Web, register CodeVthManvya. Hosting is optional. Copy apiKey, authDomain, projectId and appId from Project settings > General > Your apps > SDK setup into the corresponding four local fields below. Firebase Web config is public. Never put the service-account JSON, Google client secret, GitHub client secret or MFA key in browser code.
3. Under Authentication > Get started > Sign-in method, enable Email/Password. Keep email-link-only login off. Enable Google, set a support email and save. For an ordinary Firebase-hosted flow you do not need a separate Google secret in Node.
4. Under Authentication > Settings > Authorized domains, explicitly add 127.0.0.1 for development, localhost if used and the chosen deployment hostname. Do not include paths or ports in this list. Remove local domains from the live project. Test on the exact numeric loopback URL printed by Start.cmd.
5. Under Authentication > Templates, review the verification and password-reset messages, sender name and reply-to. Use the default Firebase email action handler unless you implement your own verified handler. In the password policy settings enforce a minimum length of 12 or more. Enable email enumeration protection where available.
6. Review the Google Auth Platform branding and audience in the associated Google Cloud project. If the app is in Testing, add your test accounts. Verify the Web OAuth client permits the handler displayed in Firebase. For the default domain it is https://PROJECT_ID.firebaseapp.com/__/auth/handler. No app-server OAuth client secret is needed.

## 3. Connect GitHub
1. In Firebase Authentication > Sign-in method, add GitHub and copy the exact callback URL shown.
2. Visit [GitHub Developer settings](https://github.com/settings/developers) > OAuth Apps > New OAuth App. Name it CodeVthManvya. Use http://127.0.0.1:3170 for local homepage if that is the selected port, or the public HTTPS site for a production app. Paste Firebase's callback, normally https://PROJECT_ID.firebaseapp.com/__/auth/handler, into Authorization callback URL.
3. Register the app, copy its Client ID and generate a client secret. Enter both directly in the Firebase GitHub provider panel. Save. Never store that client secret in this project. Use separate OAuth apps for separate Firebase projects.
4. Use a GitHub account with a verified email. Identities without a verified email cannot enter the workspace. Keep Google and GitHub disabled at the project level until registered, and finish both before enabling the app's Firebase UI.

## 4. Configure server credentials
1. Prefer a managed runtime identity and Google Application Default Credentials. Only the server needs permission to read Firebase Auth users and manage token revocation and deletion. Constrain permissions to the selected project.
2. For local development if managed credentials are unavailable, open Project settings > Service accounts > Firebase Admin SDK > Generate new private key. Protect the downloaded file with user-only permissions in a location outside the repository, e.g. C:/Users/manis/.config/codevthmanvya/admin.json. Prefer a dedicated least-privileged service account and rotate any exported key. Never store its contents in .env.
3. Uncomment the following values in the ignored .env with your actual settings. Do not use the example text as credentials.

    FIREBASE_PROJECT_ID=PROJECT_ID
    FIREBASE_API_KEY=WEB_API_KEY
    FIREBASE_AUTH_DOMAIN=PROJECT_ID.firebaseapp.com
    FIREBASE_APP_ID=WEB_APP_ID
    GOOGLE_APPLICATION_CREDENTIALS=C:/Users/manis/.config/codevthmanvya/admin.json

4. Leave APP_ORIGIN unset on local loopback. For an HTTPS reverse proxy pilot, set APP_ORIGIN to your exact canonical HTTPS origin without a trailing slash. Forward the original Host and Origin, force TLS at the edge, restrict direct backend access and set HSTS at the proxy. Use platform secret injection instead of copying .env into images. On Docker, pass the variables at runtime and mount any credential file read-only outside the image, with a matching container path. The supplied default Compose configuration is local only.
5. The existing NODE_ENV=production refusal remains. This is a private pilot pending release requirements. Do not remove this guard to expose the application.

## 5. Verify and migrate
1. Back up the database before switching providers. Restart the app. Open the root page and check that Google and GitHub options appear. Complete registration and use the Firebase email link in the same account. Return to the registration form and select Finish registration to preserve the role and invitation. For an existing account sign in and use Workspace to redeem invitations.
2. For an existing local user, authenticate with a verified Firebase identity with the same email and expand Link an existing local account. Enter the original local password and any required second factor. A Firebase reset cannot replace this local linking proof. Plan a separately authorized identity review if a legacy password has been lost.
3. Test Google and GitHub from separate browser profiles. Validate lost-password email delivery, expired links, wrong providers, cancelled popups, repeated second factors and account collision. Disable a disposable account in Firebase and verify the next protected API operation rejects it. Re-enable and sign in again. Do not rely on a provider popup alone as evidence of API authorization.
4. Use Workspace to enroll TOTP and save the eight recovery codes offline. Test a fresh code and one recovery code. A successful login consumes the current time step. Wait for a new code before a sensitive action.
5. A Firebase user is deleted after the seven-day grace period only when the service runs its cleanup and Firebase permits deletion. Test solely with disposable users. Never test on an operator account.
6. Verify provider quotas and Admin API latency with expected assessment load. This version checks the remote user on every protected Firebase request. There is no cross-instance session store.

## Optional delivery
Firebase handles verification and password-reset emails. Custom application notices use optional SMTP. Security activity is available in Workspace without SMTP. For private local SMTP testing use [Mailpit](https://mailpit.axllent.org/docs/install/docker/) with SMTP bound to 127.0.0.1:1025 and the web inbox bound to 127.0.0.1:8025. Set SMTP_HOST=127.0.0.1, SMTP_PORT=1025 and MAIL_FROM to a test sender. Mailpit catches messages locally and cannot verify real ownership. Never expose it. For a real relay configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS and MAIL_FROM from your provider's SMTP settings. Use TLS port 465 or STARTTLS port 587. Supply passwords through secret storage. An SMTP-only DB requires SMTP on subsequent launches. No SMTP secret is required for Firebase's own verification and reset flows.

## Official references
- [Firebase Web setup](https://firebase.google.com/docs/web/setup)
- [Google sign-in](https://firebase.google.com/docs/auth/web/google-signin)
- [GitHub sign-in](https://firebase.google.com/docs/auth/web/github-auth)
- [Email verification and reset](https://firebase.google.com/docs/auth/web/manage-users)
- [Admin initialization](https://firebase.google.com/docs/admin/setup)
- [Verify ID tokens](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [Manage Firebase sessions](https://firebase.google.com/docs/auth/admin/manage-sessions)
