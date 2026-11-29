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
    private static String[] labels() {
        switch (Locale.getDefault().getLanguage()) {
            case "pl": return new String[]{"Na czas", "Spóźnię się", "Nie dotrę"};
            case "es": return new String[]{"A tiempo", "Llegaré tarde", "No llego"};
            case "de": return new String[]{"Pünktlich", "Komme später", "Schaffe es nicht"};
            case "fr": return new String[]{"À l’heure", "En retard", "Je ne viens pas"};
            case "it": return new String[]{"In orario", "Farò tardi", "Non ce la faccio"};
            case "cs": return new String[]{"Včas", "Zpozdím se", "Nedorazím"};
            case "uk": return new String[]{"Вчасно", "Запізнюся", "Не прийду"};
            default: return new String[]{"On time", "Running late", "Can’t make it"};
        }
    }

    private PendingIntent open(String url, int rc) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.setClass(this, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(this, rc, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override
    public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        if (d == null || !"ask".equals(d.get("kind")) || d.get("url") == null) { super.onMessageReceived(m); return; }
        try {
            String url = d.get("url"), base = url.replaceAll("[?&]ask=1.*$", "");
            String[] lb = labels();
            int id = (base.hashCode() & 0x7fffffff) % 100000;
            int icon = getResources().getIdentifier("ic_stat_squad", "drawable", getPackageName());
            NotificationCompat.Builder b = new NotificationCompat.Builder(this, "squad")
                .setSmallIcon(icon != 0 ? icon : android.R.drawable.ic_dialog_info)
                .setColor(0xFFFF4F86)
                .setContentTitle(d.get("title")).setContentText(d.get("body"))
                .setPriority(NotificationCompat.PRIORITY_HIGH).setAutoCancel(true)
                .setContentIntent(open(base + "?ask=1", id))
                .addAction(0, lb[0], open(base + "?ask=in", id + 1))
                .addAction(0, lb[1], open(base + "?ask=late", id + 2))
                .addAction(0, lb[2], open(base + "?ask=out", id + 3));
            NotificationManagerCompat.from(this).notify(id, b.build());
        } catch (SecurityException e) { /* brak zgody na powiadomienia */ }
    }
}
