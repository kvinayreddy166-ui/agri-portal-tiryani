// Supabase Edge Function: register-officer
// Creates an officer account with email already confirmed (OTP verified via Resend)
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
    const {
      email,
      password,
      full_name,
      designation,
      hrms_id,
      qualification,
      district,
      mandal,
      division,
      assigned_cluster,
      phone,
      otp,
    } = body;

    // Validate required fields
    if (!email || !password || !full_name || !designation || !district || !mandal || !phone) {
      return errorResponse('All required fields must be provided', 400);
    }

    const cleanDesignation = String(designation).trim().toUpperCase();
    const cleanCluster = String(assigned_cluster || '').trim();
    if (cleanDesignation === 'AEO' && !cleanCluster) {
      return errorResponse('Assigned Cluster is required for AEO registration.', 400);
    }

    const otpCode = String(otp ?? '').trim();
    if (!otpCode || otpCode.length < 6) {
      return errorResponse('Email verification OTP is required.', 400);
    }

    const normalizedEmail = String(email).trim().toLowerCase();

    if (!normalizedEmail.includes('@')) {
      return errorResponse('Valid email address is required', 400);
    }

    if (!isPasswordCompliant(String(password))) {
      return errorResponse(PASSWORD_POLICY_MESSAGE, 400);
    }

    const turnstile = await verifyTurnstileToken(body.captchaToken, clientIp(req));
    if (!turnstile.success) {
      return errorResponse(turnstile.error || 'Security verification failed', 403);
    }

    // Create admin client with service role key
    const supabase = createAdminClient();

    // Check if an officer profile already exists for this email before consuming the OTP
    const { data: existingProfile, error: existingProfileError } = await supabase
      .from('officer_profiles')
      .select('id')
      .ilike('email', normalizedEmail)
      .limit(1)
      .maybeSingle();

    if (existingProfileError) {
      console.error('Failed to check existing officer profile:', existingProfileError);
      return errorResponse('Failed to check existing registration.', 500);
    }

    if (existingProfile?.id) {
      return errorResponse('This email is already registered. Please sign in instead.', 409);
    }

    // Server-side jurisdiction duplicate check before consuming OTP
    const { data: dupRows, error: dupErr } = await supabase.rpc('check_officer_jurisdiction_duplicate', {
      p_district: String(district).trim(),
      p_division: String(division || '').trim(),
      p_mandal: String(mandal).trim(),
      p_designation: cleanDesignation,
      p_cluster: cleanCluster,
    });
    if (dupErr) {
      console.error('Failed to check jurisdiction duplicate:', dupErr);
      return errorResponse('Failed to validate jurisdiction availability.', 500);
    }
    const dup = Array.isArray(dupRows) ? dupRows[0] : dupRows;
    if (dup?.is_duplicate) {
      return errorResponse(
        dup.message || 'An officer is already registered for this designation and jurisdiction. Please contact the AGRONIX Administrator.',
        409
      );
    }

    // Atomically verify & consume the registration OTP
    const { data: otpCheck, error: otpErr } = await supabase.rpc('consume_officer_email_otp', {
      p_email: normalizedEmail,
      p_otp_code: otpCode,
      p_purpose: 'registration',
    });

    if (otpErr) {
      console.error('Failed to verify registration OTP:', otpErr);
      return errorResponse('Failed to verify OTP code. ' + otpErr.message, 500);
    }

    if (!otpCheck?.success) {
      const status = typeof otpCheck?.status === 'number' ? otpCheck.status : 400;
      return errorResponse(otpCheck?.error || 'Invalid or expired verification code.', status);
    }

    // Create user with email already confirmed (OTP verified), but banned at Auth layer until admin approves
    const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: String(password),
      email_confirm: true, // Mark email as confirmed since OTP was already verified
      ban_duration: '87600h', // ~10 years; cleared by review-officer Edge Function on admin approval
      app_metadata: {
        role: 'officer',
      },
      user_metadata: {
        role: 'officer',
        full_name: String(full_name).trim(),
        designation: String(designation).trim(),
        hrms_id: String(hrms_id || '').trim(),
        qualification: String(qualification || '').trim(),
        district: String(district).trim(),
        mandal: String(mandal).trim(),
        division: String(division || '').trim(),
        assigned_cluster: cleanCluster,
        phone: String(phone).trim(),
      },
    });

    if (createError) {
      console.error('Failed to create user:', createError);
      if (/already/i.test(createError.message || '')) {
        return errorResponse('This email is already registered. Please sign in instead.', 409);
      }
      return errorResponse(createError.message || 'Failed to create account', 500);
    }

    if (!newUser.user) {
      return errorResponse('Failed to create user account', 500);
    }

    // Create officer profile in database with Pending Admin Approval status
    const profileRow = {
      id: newUser.user.id,
      full_name: String(full_name).trim(),
      designation: cleanDesignation,
      hrms_id: String(hrms_id || '').trim(),
      qualification: String(qualification || '').trim(),
      district: String(district).trim(),
      mandal: String(mandal).trim(),
      division: String(division || '').trim(),
      assigned_cluster: cleanCluster,
      phone: String(phone).trim(),
      email: normalizedEmail,
      role: 'officer',
      status: 'pending',
    };

    const { error: profileError } = await supabase
      .from('officer_profiles')
      .insert(profileRow);

    if (profileError) {
      console.error('Failed to create officer profile:', profileError);
      // Roll back auth user on jurisdiction/trigger conflict so no orphan auth account remains
      await supabase.auth.admin.deleteUser(newUser.user.id);
      const isConflict = profileError.code === 'P0001' || /already registered/i.test(profileError.message || '');
      return errorResponse(
        isConflict
          ? profileError.message
          : 'Failed to create officer profile. Please try again.',
        isConflict ? 409 : 500
      );
    }

    // Record initial registration event in audit history
    await supabase.from('officer_registration_history').insert({
      officer_id: newUser.user.id,
      action: 'registered',
      new_district: profileRow.district,
      new_division: profileRow.division,
      new_mandal: profileRow.mandal,
      new_designation: profileRow.designation,
      new_cluster: profileRow.assigned_cluster,
      new_status: 'pending',
      reason: 'Officer self-registration submitted (pending admin approval)',
    });

    return json({
      success: true,
      pendingApproval: true,
      message: 'Registration submitted and is pending AGRONIX Administrator approval.',
      user: {
        id: newUser.user.id,
        email: normalizedEmail,
      },
    });
  } catch (err) {
    console.error('Exception in register-officer:', err);
    return errorResponse((err as Error).message || 'Server error', 500);
  }
});
