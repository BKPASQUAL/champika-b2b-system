// Server-only: send a web push notification to every subscribed Admin / Super Admin.
import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function sendPushToAdmins(payload: {
  title: string;
  body: string;
  tag?: string;
  route?: string;
}): Promise<number> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return 0; // push not configured

  try {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", publicKey, privateKey);

    const { data: admins } = await supabaseAdmin
      .from("profiles")
      .select("id")
      .in("role", ["admin", "super_admin"]);
    const adminIds = (admins || []).map((a: any) => a.id);
    if (adminIds.length === 0) return 0;

    const { data: subs } = await supabaseAdmin
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .in("user_id", adminIds);
    if (!subs || subs.length === 0) return 0;

    const message = JSON.stringify({
      title: payload.title,
      body: payload.body,
      tag: payload.tag,
      data: { route: payload.route || "/dashboard/admin" },
    });

    let sent = 0;
    const expired: string[] = [];
    for (const sub of subs) {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, message);
        sent++;
      } catch (err: any) {
        if (err?.statusCode === 410 || err?.statusCode === 404) expired.push(sub.endpoint);
        else console.error("Push send error:", err?.message);
      }
    }
    if (expired.length > 0) {
      await supabaseAdmin.from("push_subscriptions").delete().in("endpoint", expired);
    }
    return sent;
  } catch (err) {
    console.error("sendPushToAdmins failed:", err);
    return 0;
  }
}
