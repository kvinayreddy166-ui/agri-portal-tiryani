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
      phone,
      otp,
    } = body;

    // Validate required fields
    if (!email || !password || !full_name || !designation || !district || !mandal || !phone) {
      return errorResponse('All required fields must be provided', 400);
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

    // Create user with email already confirmed (bypasses Supabase email confirmation)
    const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
      email: normalizedEmail,
      password: String(password),
      email_confirm: true, // Mark email as confirmed since OTP was already verified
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

    // Create officer profile in database
    const profileRow = {
      id: newUser.user.id,
      full_name: String(full_name).trim(),
      designation: String(designation).trim(),
      hrms_id: String(hrms_id || '').trim(),
      qualification: String(qualification || '').trim(),
      district: String(district).trim(),
      mandal: String(mandal).trim(),
      division: String(division || '').trim(),
      phone: String(phone).trim(),
      email: normalizedEmail,
      role: 'officer',
      status: 'active',
    };

    const { error: profileError } = await supabase
      .from('officer_profiles')
      .upsert(profileRow);

    if (profileError) {
      console.error('Failed to create officer profile:', profileError);
      // Don't fail the whole request - user is created, profile can be fixed later
    }

    return json({
      success: true,
      message: 'Officer account created successfully',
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
