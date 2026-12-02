// Supabase Edge Function: reset-password
// Verifies OTP code and securely resets officer password via Supabase Service Role
// ---------------------------------------------------------------------

import { createAdminClient, corsHeaders, json, errorResponse } from '../_shared/knowledge.ts';
import { verifyTurnstileToken, clientIp } from '../_shared/turnstile.ts';
import { isPasswordCompliant, PASSWORD_POLICY_MESSAGE } from '../_shared/passwordPolicy.ts';

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const body = await req.json();
    const email = String(body.email ?? '').trim().toLowerCase();
    const token = String(body.token ?? '').trim();
    const newPassword = String(body.newPassword ?? '').trim();

    if (!email || !email.includes('@')) {
      return errorResponse('Valid email address is required.', 400);
    }

    if (!token || token.length < 6) {
      return errorResponse('Valid 6-digit verification code is required.', 400);
    }

    if (!newPassword || !isPasswordCompliant(newPassword)) {
      return errorResponse(PASSWORD_POLICY_MESSAGE, 400);
    }

    const turnstile = await verifyTurnstileToken(body.captchaToken, clientIp(req));
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Security verification failed', 403);
    }

    const supabase = createAdminClient();

    // 1. Find the officer account first so we don't consume an OTP for an unregistered email.
    let targetUserId: string | null = null;

    const { data: profile, error: profileErr } = await supabase
      .from('officer_profiles')
      .select('id, email')
      .ilike('email', email)
      .limit(1)
      .maybeSingle();

    if (profileErr) {
      console.error('Failed to look up officer profile:', profileErr);
      return errorResponse('Failed to look up officer account: ' + profileErr.message, 500);
    }

    if (profile?.id) {
      targetUserId = profile.id;
    } else {
      // Fallback: search auth users page by page (listUsers is paginated)
      let page = 1;
      const perPage = 200;
      let found = false;
      while (!found) {
        const { data: userList, error: listErr } = await supabase.auth.admin.listUsers({ page, perPage });
        if (listErr) {
          console.error('Failed to list users:', listErr);
          return errorResponse('Failed to look up officer account: ' + listErr.message, 500);
        }
        const targetUser = userList.users.find((u) => u.email?.toLowerCase() === email);
        if (targetUser) {
          targetUserId = targetUser.id;
          found = true;
        } else if (userList.users.length < perPage) {
          break;
        } else {
          page += 1;
        }
      }
    }

    if (!targetUserId) {
      return errorResponse('No registered officer account found with this email address. Please sign up first.', 404);
    }

    // 2. Atomically verify and consume OTP code (prevents concurrent replay/attempt race)
    const { data: otpCheck, error: otpErr } = await supabase.rpc('consume_officer_email_otp', {
      p_email: email,
      p_otp_code: token,
      p_purpose: 'reset_password',
    });

    if (otpErr) {
      console.error('Error verifying OTP record:', otpErr);
      return errorResponse('Failed to verify OTP code. ' + otpErr.message, 500);
    }

    if (!otpCheck?.success) {
      const status = typeof otpCheck?.status === 'number' ? otpCheck.status : 400;
      return errorResponse(otpCheck?.error || 'Invalid or expired verification code.', status);
    }

    // 3. Update the user password in Supabase Auth
    const { error: updateErr } = await supabase.auth.admin.updateUserById(targetUserId, {
      password: newPassword,
    });

    if (updateErr) {
      console.error('Failed to update password:', updateErr);
      return errorResponse('Failed to update password: ' + updateErr.message, 500);
    }

    return json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.',
    });
  } catch (err) {
    console.error('Exception in reset-password function:', err);
    return errorResponse((err as Error).message || 'Server error', 500);
  }
});
