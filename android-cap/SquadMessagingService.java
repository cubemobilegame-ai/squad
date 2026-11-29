package com.cubemobilegames.squad;

import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Locale;
import java.util.Map;

/** Powiadomienie „Będziesz na czas?” z trzema przyciskami (Na czas / Spóźnię się / Nie dotrę); pozostałe wiadomości obsługuje standardowa usługa Capacitora. */
public class SquadMessagingService extends __SUPER__ {
    private PendingIntent open(String url, int rc) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.setClass(this, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, rc, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private PendingIntent act(String tok, String ep, String a, int nid, int rc) {
        Intent i = new Intent(this, SquadAskReceiver.class);
        i.setAction("squad.ask." + a + "." + nid);
        i.putExtra("tok", tok); i.putExtra("ep", ep); i.putExtra("a", a); i.putExtra("nid", nid);
        i.putExtra("url", "");
        return PendingIntent.getBroadcast(this, rc, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        if (d == null || !"ask".equals(d.get("kind")) || d.get("url") == null) { super.onMessageReceived(m); return; }
        try {
            String url = d.get("url"), base = url.replaceAll("\\?ask=.*$", "");
            int id = ((d.get("nid") != null ? d.get("nid") : base).hashCode() & 0x7fffffff) % 100000;
            int icon = getResources().getIdentifier("ic_stat_squad", "drawable", getPackageName());
            NotificationCompat.Builder b = new NotificationCompat.Builder(this, "squad")
                .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
                .setColor(0xFFFF4F86)
                .setContentTitle(d.get("title")).setContentText(d.get("body"))
                .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true)
                .setContentIntent(open(url, id));
            String tok = d.get("tok"), ep = d.get("ep"), acts = d.get("acts");
            if (tok != null && ep != null && acts != null) {
                org.json.JSONArray arr = new org.json.JSONArray(acts);
                for (int k = 0; k < arr.length() && k < 3; k++) {
                    org.json.JSONArray x = arr.getJSONArray(k);
                    if ("late".equals(x.getString(0))) b.addAction(0, x.getString(1), open(base + "?ask=late", id * 10 + k));
                    else b.addAction(0, x.getString(1), act(tok, ep, x.getString(0), id, id * 10 + k));
                }
            }
            NotificationManagerCompat.from(this).notify(id, b.build());
        } catch (Exception e) { /* brak zgody na powiadomienia albo błędne dane */ }
    }
}
