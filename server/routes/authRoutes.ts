import express from 'express';
import { z } from 'zod';
import { getSupabaseAdmin, getSupabaseAuthClient } from '../config/supabase.ts';
import { type AuthedRequest, requireAuth, requireSupabase } from '../middleware/auth.ts';
import { logAuditEvent } from '../services/auditService.ts';

export const authRouter = express.Router();

const bootstrapSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  employeeId: z.string().min(2).max(40).optional(),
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

/**
 * First-run Administrator bootstrap.
 * Automatically locks itself as soon as at least 1 admin profile exists in PostgreSQL.
 */
authRouter.post('/bootstrap-admin', requireSupabase, async (req, res) => {
  try {
    const parsed = bootstrapSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration fields.' });
      return;
    }

    const admin = getSupabaseAdmin()!;
    const authClient = getSupabaseAuthClient()!;

    const { count, error: countErr } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'admin');

    if (countErr) {
      res.status(500).json({ error: `Schema check failed: ${countErr.message}` });
      return;
    }

    if ((count ?? 0) > 0) {
      res.status(403).json({
        error: 'An Administrator account already exists. Please sign in or contact an existing admin.',
      });
      return;
    }

    const { fullName, email, password, employeeId } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();

    const { data: createdAuth, error: createErr } = await admin.auth.admin.createUser({
      email: normalizedEmail,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName.trim() },
    });

    if (createErr || !createdAuth.user) {
      res.status(400).json({ error: createErr?.message || 'Unable to create administrator user.' });
      return;
    }

    const userId = createdAuth.user.id;
    const { error: profErr } = await admin.from('profiles').insert({
      id: userId,
      email: normalizedEmail,
      full_name: fullName.trim(),
      role: 'admin',
      is_active: true,
    });

    if (profErr) {
      await admin.auth.admin.deleteUser(userId);
      res.status(500).json({ error: `Failed to create admin profile: ${profErr.message}` });
      return;
    }

    const { error: administratorErr } = await admin.from('administrators').insert({
      profile_id: userId,
      employee_id: employeeId?.trim() || 'MIT-ADMIN-001',
      title: 'Chief Academic Administrator',
      department: 'Academic Section, MIT Manipal',
    });

    if (administratorErr) {
      res.status(500).json({ error: `Failed to create administrator record: ${administratorErr.message}` });
      return;
    }

    // Sign in to issue a verified Supabase JWT session
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (signInErr || !signInData.session) {
      res.status(201).json({
        message: 'Administrator account created. Please sign in with your credentials.',
      });
      return;
    }

    await logAuditEvent({
      actor: {
        id: userId,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: 'admin',
        isActive: true,
        assignedSubjectIds: [],
        enrolledSubjectIds: [],
      },
      action: 'BOOTSTRAP_ADMIN',
      entityType: 'administrator',
      entityId: userId,
      summary: `Bootstrapped initial MIT Manipal Administrator (${normalizedEmail})`,
    });

    res.status(201).json({
      accessToken: signInData.session.access_token,
      user: {
        id: userId,
        email: normalizedEmail,
        fullName: fullName.trim(),
        role: 'admin',
        isActive: true,
        assignedSubjectIds: [],
        enrolledSubjectIds: [],
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Admin bootstrap failed.' });
  }
});

authRouter.post('/signup', requireSupabase, async (req, res) => {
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
    const { data: signupData, error: signupError } = await authClient.auth.signUp({
      email,
      password: parsed.data.password,
      options: { data: { full_name: fullName } },
    });

    if (signupError || !signupData.user) {
      res.status(400).json({
        error: 'Unable to create an account. If this email is already registered, sign in instead.',
      });
      return;
    }

    if (!signupData.user.identities || signupData.user.identities.length === 0) {
      res.status(202).json({
        confirmationRequired: true,
        message: 'If this email can be registered, check your inbox for the confirmation link, then sign in.',
      });
      return;
    }

    const { error: profileError } = await admin.from('profiles').insert({
      id: signupData.user.id,
      email,
      full_name: fullName,
      role: 'student',
      is_active: true,
    });

    if (profileError) {
      const { error: cleanupError } = await admin.auth.admin.deleteUser(signupData.user.id);
      if (cleanupError) {
        res.status(500).json({
          error: `Account profile creation failed and the pending Auth account could not be rolled back: ${cleanupError.message}`,
        });
        return;
      }
      res.status(500).json({ error: `Could not create student profile: ${profileError.message}` });
      return;
    }

    if (!signupData.session) {
      res.status(201).json({
        confirmationRequired: true,
        message: 'Account created. Check your email for a confirmation link, then sign in.',
      });
      return;
    }

    res.status(201).json({
      confirmationRequired: false,
      accessToken: signupData.session.access_token,
      user: {
        id: signupData.user.id,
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
        error: 'Account authenticated, but no platform role profile is assigned. Contact the Administrator.',
      });
      return;
    }

    if (!profile.is_active) {
      res.status(403).json({ error: 'Your account has been deactivated. Contact the MIT Academic Section.' });
      return;
    }

    let studentId: string | undefined;
    let registrationNumber: string | undefined;
    let teacherId: string | undefined;
    let assignedSubjectIds: string[] = [];
    let enrolledSubjectIds: string[] = [];

    if (profile.role === 'student') {
      const { data: st } = await admin
        .from('students')
        .select('id, registration_number, is_active')
        .eq('profile_id', profile.id)
        .maybeSingle();
      if (st) {
        if (!st.is_active) {
          res.status(403).json({ error: 'Student account is deactivated.' });
          return;
        }
        studentId = st.id;
        registrationNumber = st.registration_number;
        const { data: enr } = await admin
          .from('student_enrollments')
          .select('subject_id')
          .eq('student_id', st.id);
        enrolledSubjectIds = Array.from(new Set((enr ?? []).map((e) => e.subject_id)));
      }
    } else if (profile.role === 'teacher') {
      const { data: tc } = await admin
        .from('teachers')
        .select('id, is_active')
        .eq('profile_id', profile.id)
        .maybeSingle();
      if (tc) {
        if (!tc.is_active) {
          res.status(403).json({ error: 'Faculty account is deactivated.' });
          return;
        }
        teacherId = tc.id;
        const { data: asg } = await admin
          .from('teacher_assignments')
          .select('subject_id')
          .eq('teacher_id', tc.id);
        assignedSubjectIds = Array.from(new Set((asg ?? []).map((a) => a.subject_id)));
      }
    }

    res.json({
      accessToken: data.session.access_token,
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
        isActive: profile.is_active,
        studentId,
        registrationNumber,
        teacherId,
        assignedSubjectIds,
        enrolledSubjectIds,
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
