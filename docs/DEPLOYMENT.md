# Deployment Guide - Vercel

This guide will help you deploy IWOOT to Vercel.

## Prerequisites

- ✅ Vercel account (sign up at [vercel.com](https://vercel.com))
- ✅ Vercel CLI installed (`npm i -g vercel` or already installed)
- ✅ Firebase project configured
- ✅ Environment variables ready

## Deployment Methods

### Method 1: Vercel CLI (Recommended for First Deployment)

#### Step 1: Login to Vercel

```bash
vercel login
```

This will open your browser to authenticate.

#### Step 2: Deploy to Vercel

From your project root:

```bash
vercel
```

Follow the prompts:
- **Set up and deploy?** → Yes
- **Which scope?** → Select your account/team
- **Link to existing project?** → No (for first deployment)
- **Project name?** → `iwoot` (or your preferred name)
- **Directory?** → `./` (current directory)
- **Override settings?** → No

#### Step 3: Set Environment Variables

After deployment, you need to add your Firebase environment variables:

**Option A: Via Vercel Dashboard**
1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Select your project
3. Go to **Settings** → **Environment Variables**
4. Add each variable:

```
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

5. Select **Production**, **Preview**, and **Development** environments
6. Click **Save**

**Option B: Via CLI**

```bash
vercel env add NEXT_PUBLIC_FIREBASE_API_KEY
# Paste your value when prompted
# Select: Production, Preview, Development

# Repeat for each variable:
vercel env add NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
vercel env add NEXT_PUBLIC_FIREBASE_PROJECT_ID
vercel env add NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
vercel env add NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
vercel env add NEXT_PUBLIC_FIREBASE_APP_ID
vercel env add NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID
```

#### Step 4: Redeploy with Environment Variables

After adding environment variables, redeploy:

```bash
vercel --prod
```

Or trigger a new deployment from the Vercel dashboard.

### Method 2: GitHub Integration (Recommended for Continuous Deployment)

#### Step 1: Push to GitHub

```bash
git init
git add .
git commit -m "Initial commit"
git remote add origin https://github.com/yourusername/iwoot.git
git push -u origin main
```

#### Step 2: Import Project in Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click **Add New** → **Project**
3. Import your GitHub repository
4. Configure:
   - **Framework Preset**: Next.js (auto-detected)
   - **Root Directory**: `./`
   - **Build Command**: `npm run build` (default)
   - **Output Directory**: `.next` (default)
   - **Install Command**: `npm install` (default)

#### Step 3: Add Environment Variables

Before deploying, add all environment variables in the project settings (same as Method 1, Step 3).

#### Step 4: Deploy

Click **Deploy**. Vercel will:
- Install dependencies
- Build your Next.js app
- Deploy to production

Every push to your main branch will trigger a new deployment automatically.

## Post-Deployment Checklist

- [ ] Environment variables added to Vercel
- [ ] `NEXT_PUBLIC_APP_URL=https://iwoot.vercel.app` set for MCP OAuth issuer
- [ ] `GEMINI_INPUT_USD_PER_MILLION` and `GEMINI_OUTPUT_USD_PER_MILLION` set only when the account rates are known; otherwise the UI shows cost as unavailable
- [ ] Firebase Security Rules configured (deny-all client access)
- [ ] Firebase Storage Rules configured (deny-all client access)
- [ ] Test authentication (login/signup)
- [ ] Test product creation
- [ ] Test image upload, thumbnail, and HEIC preview
- [ ] Confirm `POST /api/mcp` `tools/list` includes `search_iwoot` and `prepare_image_upload`
- [ ] Refresh the ChatGPT custom app (`docs/CHATGPT_MCP_SETUP.md`)
- [ ] Verify Firebase Analytics (if enabled)

Production data migrations and catalogue corrections are not applied by deploy. See `docs/PRODUCTION_VALIDATION_REPORT.md`.

Phase 2 production alias: https://iwoot.vercel.app. Refresh ChatGPT after each production deploy that changes MCP tools.

## Custom Domain (Optional)

1. Go to your project in Vercel Dashboard
2. Click **Settings** → **Domains**
3. Add your domain
4. Follow DNS configuration instructions

## Troubleshooting

### Build Fails

**Error: "Module not found"**
- Ensure all dependencies are in `package.json`
- Check that `npm install` completes successfully locally

**Error: "Environment variable not found"**
- Verify all `NEXT_PUBLIC_*` variables are set in Vercel
- Redeploy after adding variables

### Runtime Errors

**Error: "Firebase configuration is missing"**
- Check environment variables in Vercel dashboard
- Ensure variables are set for Production environment
- Redeploy after adding variables

**Error: "Missing or insufficient permissions"**
- Verify Firestore Security Rules are published
- Verify Storage Security Rules are published
- Check that rules allow authenticated users

### Firebase CORS Issues

If you see CORS errors:
1. Go to Firebase Console → Authentication → Settings
2. Add your Vercel domain to **Authorized domains**
3. Format: `your-app.vercel.app` or your custom domain

## Environment Variables Reference

All required environment variables:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=your_api_key_here
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
NEXT_PUBLIC_FIREBASE_APP_ID=your_app_id
NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID=your_measurement_id
NEXT_PUBLIC_APP_URL=https://iwoot.vercel.app
FIREBASE_SERVICE_ACCOUNT_JSON=...
GOOGLE_GENERATIVE_AI_API_KEY=...
GEMINI_MODEL=gemini-flash-latest
GEMINI_INPUT_USD_PER_MILLION=
GEMINI_OUTPUT_USD_PER_MILLION=
```

Leave the Gemini USD rates empty until the billed rates are known. Empty rates must not be treated as zero cost.

## Vercel CLI Commands

```bash
# Deploy to preview
vercel

# Deploy to production
vercel --prod

# View deployments
vercel ls

# View project info
vercel inspect

# Remove deployment
vercel remove [deployment-url]

# View logs
vercel logs [deployment-url]
```

## Notes and tags migration (approval required)

Applied on 28 December 2026 after owner approval and a Firestore backup.

1. Export a Firestore backup of `products` (and `notes`/`tags` if they already exist) for the signed-in user.
2. Call `GET /api/audit?notes=1` or MCP `notes_migration_dry_run`. Confirm affected product ids, proposed Legacy vs dated splits, and the single `HomeEntertainment 2027 upgrade` tag slug.
3. Confirm Sonos Sub 4 / Era 300 remain absent unless invoice evidence is supplied. Do not invent those records.
4. After explicit approval only: write `notesLegacySnapshot` as an exact copy of current `notes`, create structured notes, create the shared tag once, and assign tagged products. Keep `product.notes` until clients have moved.
5. Rollback: restore `notes` from `notesLegacySnapshot`, delete migration-sourced notes and tags created by the apply, or restore the Firestore backup.

Production result: 27 snapshots, 32 structured notes, one shared project tag assigned to 11 products. Prices, ownership, serials, and original `notes` strings were unchanged. Latest production deploy: `dpl_8rGvLyCaiv6VWoVmSoQWJwkbN4dD` at https://iwoot.vercel.app.

Local `npm run dev` uses the same Firebase project as production. Creating tags or notes in the local UI writes live data.

## Next Steps

After successful deployment:
1. Test all features on the production URL
2. Set up monitoring (Vercel Analytics)
3. Configure custom domain (optional)
4. Set up preview deployments for pull requests
5. Enable Vercel Analytics for performance monitoring
6. Refresh the ChatGPT custom app after MCP `0.7.0` is deployed so the notes, tags, and project tools appear

## Support

- [Vercel Documentation](https://vercel.com/docs)
- [Next.js Deployment](https://nextjs.org/docs/deployment)
- [Firebase Hosting](https://firebase.google.com/docs/hosting)

