import type { NextFunction, Request, Response } from 'express';
import { getSupabaseAdmin } from '../config/supabase.ts';

export type AppUserRole = 'admin' | 'teacher' | 'student';

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: AppUserRole;
  isActive: boolean;
  studentId?: string;
  registrationNumber?: string;
  teacherId?: string;
  assignedSubjectIds: string[];
  enrolledSubjectIds: string[];
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
  accessToken?: string;
}

export function requireSupabase(_req: Request, res: Response, next: NextFunction) {
  const admin = getSupabaseAdmin();
  if (!admin) {
    res.status(503).json({
      error: 'Supabase is not configured on the server. Complete the configuration steps first.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }
  next();
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const admin = getSupabaseAdmin();
  if (!admin) {
    res.status(503).json({
      error: 'Supabase is not configured on the server.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  try {
    const { data: authData, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !authData.user) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const userId = authData.user.id;
    const { data: profile, error: profErr } = await admin
      .from('profiles')
      .select('id, email, full_name, role, is_active')
      .eq('id', userId)
      .maybeSingle();

    if (profErr || !profile) {
      res.status(403).json({ error: 'No active platform profile found for this account.' });
      return;
    }

    if (!profile.is_active) {
      res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
      return;
    }

    const user: AuthenticatedUser = {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role as AppUserRole,
      isActive: profile.is_active,
      assignedSubjectIds: [],
      enrolledSubjectIds: [],
    };

    if (user.role === 'student') {
      const { data: student } = await admin
        .from('students')
        .select('id, registration_number, is_active')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (student) {
        if (!student.is_active) {
          res.status(403).json({ error: 'Student account is deactivated.' });
          return;
        }
        user.studentId = student.id;
        user.registrationNumber = student.registration_number;

        const { data: enrollments } = await admin
          .from('student_enrollments')
          .select('subject_id')
          .eq('student_id', student.id);

        user.enrolledSubjectIds = Array.from(
          new Set((enrollments ?? []).map((e) => e.subject_id))
        );
      }
    } else if (user.role === 'teacher') {
      const { data: teacher } = await admin
        .from('teachers')
        .select('id, is_active')
        .eq('profile_id', user.id)
        .maybeSingle();

      if (teacher) {
        if (!teacher.is_active) {
          res.status(403).json({ error: 'Faculty account is deactivated.' });
          return;
        }
        user.teacherId = teacher.id;

        const { data: assignments } = await admin
          .from('teacher_assignments')
          .select('subject_id')
          .eq('teacher_id', teacher.id);

        user.assignedSubjectIds = Array.from(
          new Set((assignments ?? []).map((a) => a.subject_id))
        );
      }
    }

    req.user = user;
    req.accessToken = token;
    next();
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Authentication verification failed.',
    });
  }
}

export function requireRole(...roles: AppUserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}

export function canManageSubject(user: AuthenticatedUser, subjectId: string): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return user.assignedSubjectIds.includes(subjectId);
  return false;
}

export function canAccessSubject(user: AuthenticatedUser, subjectId: string): boolean {
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return user.assignedSubjectIds.includes(subjectId);
  return user.enrolledSubjectIds.includes(subjectId);
}

export function isSelfRegisteredStudent(user: AuthenticatedUser): boolean {
  return user.role === 'student' && !user.studentId;
}

export function canAccessLearningLibrarySubject(
  user: AuthenticatedUser,
  subjectId: string
): boolean {
  return isSelfRegisteredStudent(user) || canAccessSubject(user, subjectId);
}
