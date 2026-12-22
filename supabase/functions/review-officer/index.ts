// Supabase Edge Function: review-officer
// Admin-only endpoint to approve/reject a pending officer registration AND
// unban/ban the underlying Supabase Auth user at the Auth layer.
// ---------------------------------------------------------------------

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';
import { createAdminClient, corsHeaders, json, errorResponse, verifyUser } from '../_shared/knowledge.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405);
  }

  try {
    const supabaseAdmin = createAdminClient();
    const { user, isAdmin } = await verifyUser(req, supabaseAdmin);
    if (!user) return errorResponse('Unauthorized', 401);
    if (!isAdmin) return errorResponse('Forbidden: portal administrators only', 403);

    const body = await req.json();
    const officerId = String(body?.officerId ?? '').trim();
    const decision = String(body?.decision ?? '').trim();
    const reason = body?.reason ? String(body.reason) : null;

    if (!officerId || (decision !== 'approve' && decision !== 'reject')) {
      return errorResponse('Valid officerId and decision (approve | reject) are required.', 400);
    }

    // Call RPC with the caller's JWT so is_portal_admin() and auth.uid() audit fields work natively.
    const url = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';
    const callerClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: rpcData, error: rpcError } = await callerClient.rpc('review_officer_registration', {
      p_officer_id: officerId,
      p_decision: decision,
      p_reason: reason,
    });

    if (rpcError) {
      return errorResponse(rpcError.message || 'Failed to review officer registration.', 500);
    }

    if (rpcData && typeof rpcData === 'object' && 'success' in rpcData && !rpcData.success) {
      return errorResponse(String((rpcData as { error?: string }).error || 'Review failed.'), 400);
    }

    // Sync Supabase Auth ban state with approval status so unapproved/rejected users cannot sign in via API.
    const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(officerId, {
      ban_duration: decision === 'approve' ? 'none' : '87600h',
    });

    if (banError) {
      console.error('Failed to update Auth ban state for officer:', officerId, banError);
      return errorResponse(
        `Profile updated, but failed to update Auth access state: ${banError.message}`,
        500
      );
    }

    return json({ success: true, decision, officerId });
  } catch (err) {
    console.error('Exception in review-officer:', err);
    return errorResponse((err as Error).message || 'Server error', 500);
  }
});
