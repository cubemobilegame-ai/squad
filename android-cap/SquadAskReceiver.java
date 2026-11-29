package com.cubemobilegames.squad;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/** Przycisk w powiadomieniu „Będziesz na czas?”: odpowiedź idzie prosto na serwer, bez uruchamiania aplikacji. */
public class SquadAskReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(final Context c, Intent i) {
        final String tok = i.getStringExtra("tok"), ep = i.getStringExtra("ep"), a = i.getStringExtra("a");
        final int nid = i.getIntExtra("nid", 0);
        if (tok == null || ep == null || a == null) return;
        final PendingResult pr = goAsync();
        new Thread(() -> {
            boolean ok = false;
            for (int n = 0; n < 3 && !ok; n++) {
                try {
                    HttpURLConnection h = (HttpURLConnection) new URL(ep).openConnection();
                    h.setRequestMethod("POST"); h.setConnectTimeout(8000); h.setReadTimeout(8000); h.setDoOutput(true);
                    h.setRequestProperty("Content-Type", "application/json");
                    byte[] body = ("{\"t\":\"" + tok + "\",\"a\":\"" + a + "\"}").getBytes("UTF-8");
                    try (OutputStream o = h.getOutputStream()) { o.write(body); }
                    ok = h.getResponseCode() == 200;
                    h.disconnect();
                } catch (Exception e) { try { Thread.sleep(1500); } catch (InterruptedException x) { } }
            }
            // sukces: zdejmujemy powiadomienie (kolejny krok serwer wyśle jako nowe); błąd: zostaje, można spróbować jeszcze raz
            if (ok) { try { NotificationManagerCompat.from(c).cancel(nid); } catch (Exception e) { } }
            pr.finish();
        }).start();
    }
}
