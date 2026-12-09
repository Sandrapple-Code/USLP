import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { getSupabaseAdmin, getSupabaseAuthClient } from '../config/supabase.ts';
import { type AuthedRequest, requireAuth, requireSupabase } from '../middleware/auth.ts';

export const authRouter = express.Router();

const signupRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many account creation attempts. Please try again later.' },
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const studentSignupSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(8).max(128),
});

authRouter.post('/signup', signupRateLimit, requireSupabase, async (req, res) => {
  const parsed = studentSignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Enter your name, a valid email, and a password of at least 8 characters.',
    });
    return;
  }

  const admin = getSupabaseAdmin()!;
  const authClient = getSupabaseAuthClient()!;
  const fullName = parsed.data.fullName.trim();
  const email = parsed.data.email.trim().toLowerCase();

  try {
    const { data: createdAuth, error: createError } = await admin.auth.admin.createUser({
      email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });

    if (createError || !createdAuth.user) {
      res.status(400).json({
        error: 'Unable to create an account. If this email is already registered, sign in instead.',
      });
      return;
    }

    const { error: profileError } = await admin.from('profiles').insert({
      id: createdAuth.user.id,
      email,
      full_name: fullName,
      role: 'student',
      is_active: true,
    });

    if (profileError) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(createdAuth.user.id);
      if (cleanupError) {
        res.status(500).json({
          error: `Account profile creation failed and the Auth account could not be removed: ${cleanupError.message}`,
        });
        return;
      }
      res.status(500).json({ error: `Could not create student profile: ${profileError.message}` });
      return;
    }

    const { data: signInData, error: signInError } = await authClient.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    if (signInError || !signInData.session) {
      res.status(500).json({
        error: 'Your account was created, but automatic sign-in failed. Please sign in with your new credentials.',
      });
      return;
    }

    res.status(201).json({
      accessToken: signInData.session.access_token,
      user: {
        id: createdAuth.user.id,
        email,
        fullName,
        role: 'student',
        isActive: true,
        assignedSubjectIds: [],
        enrolledSubjectIds: [],
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Student account registration failed.',
    });
  }
});

authRouter.post('/login', requireSupabase, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid email address and password.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const authClient = getSupabaseAuthClient()!;
    const email = parsed.data.email.trim().toLowerCase();

    const { data, error } = await authClient.auth.signInWithPassword({
      email,
      password: parsed.data.password,
    });

    if (error || !data.session || !data.user) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('id, email, full_name, role, is_active')
      .eq('id', data.user.id)
      .maybeSingle();

    if (profErr || !profile) {
      res.status(403).json({
        error: 'This account is not registered as a student study account.',
      });
      return;
    }

    if (!profile.is_active) {
      res.status(403).json({ error: 'Your student account has been deactivated.' });
      return;
    }

    if (profile.role !== 'student') {
      res.status(403).json({ error: 'This is a student study workspace. Use a student account to continue.' });
      return;
    }

    res.json({
      accessToken: data.session.access_token,
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: 'student',
        isActive: profile.is_active,
        assignedSubjectIds: [],
        enrolledSubjectIds: [],
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Login failed.' });
  }
});

authRouter.get('/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

authRouter.post('/logout', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const admin = getSupabaseAdmin();
    if (admin && req.user) {
      await admin.auth.admin.signOut(req.accessToken ?? '');
    }
  } catch {
    // Ignore revoke errors on sign-out
  }
  res.json({ ok: true });
});
