package com.cubemobilegames.squad;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.RadialGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.util.Base64;
import android.os.Bundle;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class SquadWidgetProvider extends AppWidgetProvider {
    static final String SITE = "https://squad-64cd5.web.app";
    static final java.util.Set<String> TRIED = java.util.Collections.synchronizedSet(new java.util.HashSet<String>());

    /** 0 = mały, 1 = średni */
    protected int mode() { return 0; }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id, mode());
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        draw(c, m, id, mode());
    }

    static int col(String s, int def) {
        try { return Color.parseColor(s); } catch (Exception e) { return def; }
    }

    static String day(Context c, long ts) {
        Calendar a = Calendar.getInstance(), b = Calendar.getInstance();
        b.setTimeInMillis(ts);
        String time = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(ts));
        if (a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)) return c.getString(R.string.w_today) + " " + time;
        a.add(Calendar.DAY_OF_YEAR, 1);
        if (a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)) return c.getString(R.string.w_tomorrow) + " " + time;
        return new SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(new Date(ts)) + " · " + time;
    }

    static PendingIntent open(Context c, String path, int req) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(SITE + path));
        i.setPackage(c.getPackageName());
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static String rel(Context c, long ms) {
        long mn = Math.max(1, (ms + 59999) / 60000);
        String pre = c.getString(R.string.w_pre), post = c.getString(R.string.w_post);
        String body;
        if (mn < 60) body = mn + " min";
        else {
            long h = mn / 60, r = mn % 60;
            body = h + " h" + (r >= 5 ? " " + r + " min" : "");
        }
        return (pre + " " + body + " " + post).trim();
    }

    static String cap(String s) { return s.isEmpty() ? s : s.substring(0, 1).toUpperCase() + s.substring(1); }

    static boolean sameDay(long a, long b) {
        Calendar x = Calendar.getInstance(), y = Calendar.getInstance();
        x.setTimeInMillis(a); y.setTimeInMillis(b);
        return x.get(Calendar.YEAR) == y.get(Calendar.YEAR) && x.get(Calendar.DAY_OF_YEAR) == y.get(Calendar.DAY_OF_YEAR);
    }

    /* ---------- zdjęcia dropów: pobranie do cache + dekodowanie ---------- */

    static File pfile(Context c, String ph) {
        return new File(c.getCacheDir(), "swp_" + Integer.toHexString(ph.hashCode()) + ".img");
    }

    static Bitmap photo(Context c, String ph) {
        if (ph == null || ph.isEmpty()) return null;
        File f = pfile(c, ph);
        if (!f.exists() || f.length() < 100) return null;
        try {
            BitmapFactory.Options o = new BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(f.getAbsolutePath(), o);
            int s = 1;
            while (o.outWidth / (s * 2) >= 640 && o.outHeight / (s * 2) >= 640) s *= 2;
            BitmapFactory.Options o2 = new BitmapFactory.Options();
            o2.inSampleSize = s;
            return BitmapFactory.decodeFile(f.getAbsolutePath(), o2);
        } catch (Throwable e) { return null; }
    }

    static void fetch(Context c0, final String ph) {
        if (ph == null || ph.isEmpty()) return;
        final Context c = c0.getApplicationContext();
        final File f = pfile(c, ph);
        if (f.exists() && f.length() > 100) return;
        if (!TRIED.add(ph)) return;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    HttpURLConnection u = (HttpURLConnection) new URL(SITE + ph).openConnection();
                    u.setConnectTimeout(8000);
                    u.setReadTimeout(12000);
                    if (u.getResponseCode() != 200) { TRIED.remove(ph); return; }
                    InputStream in = u.getInputStream();
                    File t = new File(f.getPath() + ".tmp");
                    FileOutputStream out = new FileOutputStream(t);
                    byte[] b = new byte[8192];
                    int n;
                    while ((n = in.read(b)) > 0) out.write(b, 0, n);
                    out.close();
                    in.close();
                    if (t.renameTo(f)) redrawAll(c);
                    else TRIED.remove(ph);
                } catch (Throwable e) { TRIED.remove(ph); }
            }
        }).start();
    }

    static void redrawAll(Context c) {
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            Class<?>[] ks = {SquadWidgetProvider.class, SquadWidgetMedium.class};
            for (int q = 0; q < ks.length; q++) {
                int[] ids = m.getAppWidgetIds(new ComponentName(c, ks[q]));
                for (int id : ids) draw(c, m, id, q);
            }
        } catch (Throwable e) { }
    }

    /* ---------- rysowanie ---------- */

    static TextPaint tp(int color, float px, boolean bold) {
        TextPaint t = new TextPaint(Paint.ANTI_ALIAS_FLAG);
        t.setColor(color);
        t.setTextSize(px);
        t.setTypeface(bold ? Typeface.DEFAULT_BOLD : Typeface.DEFAULT);
        return t;
    }

    static String fit(String s, TextPaint t, float w) {
        if (s == null) return "";
        if (w <= 0) return "";
        return TextUtils.ellipsize(s, t, w, TextUtils.TruncateAt.END).toString();
    }

    /** zdjęcie (lub gradient zapasowy) wypełniające prostokąt, przycięte do zaokrąglonych rogów */
    static void fillPhoto(Canvas cv, Bitmap b, RectF dst, float rad, int c1, int c2) {
        cv.save();
        Path p = new Path();
        p.addRoundRect(dst, rad, rad, Path.Direction.CW);
        cv.clipPath(p);
        Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        if (b != null) {
            float sc = Math.max(dst.width() / b.getWidth(), dst.height() / b.getHeight());
            float sw = dst.width() / sc, sh = dst.height() / sc;
            int sx = Math.max(0, Math.round((b.getWidth() - sw) / 2f)), sy = Math.max(0, Math.round((b.getHeight() - sh) / 2f));
            int ex = Math.min(b.getWidth(), Math.round(sx + sw)), ey = Math.min(b.getHeight(), Math.round(sy + sh));
            cv.drawBitmap(b, new Rect(sx, sy, ex, ey), dst, pt);
        } else {
            pt.setShader(new LinearGradient(dst.left, dst.top, dst.right, dst.bottom, c1, c2, Shader.TileMode.CLAMP));
            cv.drawRect(dst, pt);
        }
        cv.restore();
    }

    static void glass(Canvas cv, RectF r, float rad, int fill, int stroke, float u) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(fill);
        cv.drawRoundRect(r, rad, rad, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(Math.max(1f, u));
        p.setColor(stroke);
        float h = p.getStrokeWidth() / 2f;
        cv.drawRoundRect(new RectF(r.left + h, r.top + h, r.right - h, r.bottom - h), rad, rad, p);
    }

    /** pigułka z tekstem, lewy-górny róg w (x,y); zwraca szerokość */
    static float chip(Canvas cv, String s, float x, float y, float u, float sizeDp, float maxW) {
        TextPaint t = tp(0xFFFFFFFF, sizeDp * u, true);
        float padX = 10 * u, h = (sizeDp + 12) * u;
        String q = fit(s, t, maxW - 2 * padX);
        float w = t.measureText(q) + 2 * padX;
        glass(cv, new RectF(x, y, x + w, y + h), h / 2f, 0x52000000, 0x40FFFFFF, u);
        Paint.FontMetrics fm = t.getFontMetrics();
        cv.drawText(q, x + padX, y + h / 2f - (fm.ascent + fm.descent) / 2f, t);
        return w;
    }

    static Bitmap canvasBmp(int wdp, int hdp, float d, float[] uOut) {
        float w = wdp * d, h = hdp * d, k = Math.min(1f, 720f / Math.max(w, h));
        uOut[0] = d * k;
        return Bitmap.createBitmap(Math.max(40, Math.round(w * k)), Math.max(40, Math.round(h * k)), Bitmap.Config.ARGB_8888);
    }

    static String chipText(Context c, long ts, long now, boolean live, boolean soon) {
        if (live) return c.getString(R.string.w_live);
        if (soon) return rel(c, ts - now);
        return day(c, ts);
    }

    /** krótka nazwa miejsca: bez adresu po przecinku, max 18 znaków (ucięcie na granicy słowa) */
    static String shortPlace(String raw) {
        String s = raw == null ? "" : raw.trim();
        int i = s.indexOf(',');
        if (i >= 0) s = s.substring(0, i).trim();
        int max = 18;
        if (s.length() <= max) return s;
        String cut = s.substring(0, max);
        int sp = cut.lastIndexOf(' ');
        if (sp >= 8) return cut.substring(0, sp) + "\u2026";
        return cut.trim() + "\u2026";
    }

    static String dateOnly(long ts) {
        try {
            String pat = android.text.format.DateFormat.getBestDateTimePattern(Locale.getDefault(), "EEEd MMM");
            return new SimpleDateFormat(pat, Locale.getDefault()).format(new Date(ts));
        } catch (Throwable e) {
            return new SimpleDateFormat("EEE d MMM", Locale.getDefault()).format(new Date(ts));
        }
    }

    static float lineH(TextPaint t) {
        Paint.FontMetrics m = t.getFontMetrics();
        return m.descent - m.ascent;
    }

    /** tekst wyśrodkowany w poziomie; y = górna krawędź linii */
    static void ctext(Canvas cv, String s, TextPaint t, float cx, float y, float maxW) {
        t.setTextAlign(Paint.Align.CENTER);
        cv.drawText(fit(s, t, maxW), cx, y - t.getFontMetrics().ascent, t);
    }

    /** grupa twarzy (IN + LATE razem), nachodzą na siebie; „+N” gdy jest ich więcej. Zwraca wysokość (0 gdy brak twarzy). */
    static float faces(Canvas cv, JSONObject f, float cx, float top, float size, boolean draw) {
        JSONArray fa = f == null ? null : f.optJSONArray("f");
        if (fa == null || fa.length() == 0) return 0;
        java.util.ArrayList<Bitmap> bl = new java.util.ArrayList<>();
        for (int i = 0; i < fa.length(); i++) {
            try {
                byte[] d = Base64.decode(fa.optString(i), Base64.DEFAULT);
                Bitmap b = BitmapFactory.decodeByteArray(d, 0, d.length);
                if (b != null) bl.add(b);
            } catch (Throwable e) { }
        }
        if (bl.isEmpty()) return 0;
        if (!draw) return size;
        int n = bl.size();
        int more = Math.max(0, f.optInt("fc", n) - n);
        int cnt = n + (more > 0 ? 1 : 0);
        float ov = size * 0.276f, ring = size * 0.06f;
        float totalW = size * cnt - ov * (cnt - 1), x = cx - totalW / 2f;
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
        Paint rp = new Paint(Paint.ANTI_ALIAS_FLAG);
        rp.setStyle(Paint.Style.STROKE);
        rp.setStrokeWidth(ring);
        rp.setColor(0xD9141420);
        for (int i = 0; i < cnt; i++) {
            float cxx = x + size / 2f, cyy = top + size / 2f;
            if (i < n) {
                Bitmap b = bl.get(i);
                cv.save();
                Path cp = new Path();
                cp.addCircle(cxx, cyy, size / 2f, Path.Direction.CW);
                cv.clipPath(cp);
                cv.drawBitmap(b, null, new RectF(x, top, x + size, top + size), bp);
                cv.restore();
            } else {
                Paint fp = new Paint(Paint.ANTI_ALIAS_FLAG);
                fp.setColor(0xD9282832);
                cv.drawCircle(cxx, cyy, size / 2f, fp);
                TextPaint mt = tp(0xFFFFFFFF, size * 0.41f, true);
                mt.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
                mt.setTextAlign(Paint.Align.CENTER);
                Paint.FontMetrics fm = mt.getFontMetrics();
                cv.drawText("+" + more, cxx, cyy - (fm.ascent + fm.descent) / 2f, mt);
            }
            cv.drawCircle(cxx, cyy, size / 2f - ring / 2f, rp);
            x += size - ov;
        }
        return size;
    }

    /** Wspólny wygląd małego i średniego widżetu (1:1 z iOS): zdjęcie w tle, zwarta wyśrodkowana kolumna. Wymiary w „pt” z makiety × s. */
    static Bitmap drawCard(Context c, int wdp, int hdp, JSONObject f, long now, boolean small) {
        float[] uu = new float[1];
        Bitmap bm = canvasBmp(wdp, hdp, c.getResources().getDisplayMetrics().density, uu);
        float w = bm.getWidth(), h = bm.getHeight();
        float s = Math.min(w / (small ? 158f : 345f), h / (small ? 158f : 163f));
        Canvas cv = new Canvas(bm);
        RectF all = new RectF(0, 0, w, h);
        float rad = 28 * s;
        int c1 = f == null ? 0xFF2A3F7A : col("#" + f.optString("c1", "").replace("#", ""), 0xFF2A3F7A), c2 = f == null ? 0xFF0B0B12 : col("#" + f.optString("c2", "").replace("#", ""), 0xFF0B0B12);
        fillPhoto(cv, f == null ? null : photo(c, f.optString("ph")), all, rad, c1, c2);
        // ciemny środek pod napisy + ciemniejszy dół
        cv.save();
        Path clip = new Path();
        clip.addRoundRect(all, rad, rad, Path.Direction.CW);
        cv.clipPath(clip);
        float cx = w * 0.5f, cy = h * 0.46f, rr = (float) Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
        Paint rp = new Paint(Paint.ANTI_ALIAS_FLAG);
        rp.setShader(new RadialGradient(cx, cy, rr, 0xB806060C, 0x4006060C, Shader.TileMode.CLAMP));
        cv.drawRect(all, rp);
        Paint gp = new Paint(Paint.ANTI_ALIAS_FLAG);
        gp.setShader(new LinearGradient(0, h * 0.45f, 0, h, 0x00000000, 0x80000000, Shader.TileMode.CLAMP));
        cv.drawRect(all, gp);
        cv.restore();

        float maxW = w - 2 * 10 * s;
        Typeface heavy = Typeface.create("sans-serif-black", Typeface.NORMAL), semi = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        if (f == null) {
            TextPaint t1 = tp(0xFFFFFFFF, 15 * s, true), t2 = tp(0xCCFFFFFF, (small ? 11 : 12) * s, false);
            t1.setTextAlign(Paint.Align.CENTER);
            t2.setTextAlign(Paint.Align.CENTER);
            int lw = Math.round(maxW);
            StaticLayout l1 = new StaticLayout(c.getString(R.string.w_none), t1, lw, Layout.Alignment.ALIGN_CENTER, 1f, 0f, false);
            StaticLayout l2 = new StaticLayout(c.getString(R.string.w_none_hint), t2, lw, Layout.Alignment.ALIGN_CENTER, 1f, 0f, false);
            float tot = l1.getHeight() + 3 * s + l2.getHeight(), y0 = (h - tot) / 2f;
            cv.save();
            cv.translate(w / 2f - lw / 2f, y0);
            l1.draw(cv);
            cv.restore();
            cv.save();
            cv.translate(w / 2f - lw / 2f, y0 + l1.getHeight() + 3 * s);
            l2.draw(cv);
            cv.restore();
            return bm;
        }
        long ts = f.optLong("ts");
        boolean live = ts <= now, soon = !live && ts - now < 24 * 3600000L;
        String chipS = live || soon ? chipText(c, ts, now, live, soon) : (small ? dateOnly(ts) : day(c, ts));
        String title = f.optString("t"), time = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(ts)), place = shortPlace(f.optString("pl"));
        float chipSz = (small ? 10.3f : 11.3f) * s, chipPx = (small ? 6.7f : 9.3f) * s, chipPy = (small ? 2f : 2.7f) * s;
        float titleSz = (small ? 15f : 16f) * s, titleGap = (small ? 4f : 5.3f) * s, timeSz = 33.3f * s;
        float placeSz = (small ? 11.3f : 12.3f) * s, placeGap = 0.7f * s, faceSz = (small ? 18f : 19.3f) * s, faceGap = (small ? 4.7f : 6f) * s;
        TextPaint tchip = tp(0xFFFFFFFF, chipSz, true), ttl = tp(0xFFFFFFFF, titleSz, true), ttm = tp(0xFFFFFFFF, timeSz, true), tpl = tp(0xD9FFFFFF, placeSz, false);
        ttl.setTypeface(heavy);
        ttm.setTypeface(heavy);
        tpl.setTypeface(semi);
        float chipH = lineH(tchip) + 2 * chipPy, hTitle = lineH(ttl), hTime = lineH(ttm), hPlace = place.isEmpty() ? 0 : lineH(tpl);
        float hFaces = faces(cv, f, 0, 0, faceSz, false);
        float total = chipH + titleGap + hTitle + hTime + (hPlace > 0 ? placeGap + hPlace : 0) + (hFaces > 0 ? faceGap + hFaces : 0);
        float y = (h - total) / 2f;
        // pigułka dopasowana do tekstu, wyśrodkowana
        String cs = fit(chipS, tchip, maxW - 2 * chipPx);
        float cw = tchip.measureText(cs) + 2 * chipPx;
        glass(cv, new RectF(cx - cw / 2f, y, cx + cw / 2f, y + chipH), chipH / 2f, 0x52000000, 0x40FFFFFF, s);
        tchip.setTextAlign(Paint.Align.CENTER);
        cv.drawText(cs, cx, y + chipPy - tchip.getFontMetrics().ascent, tchip);
        y += chipH + titleGap;
        ctext(cv, title, ttl, cx, y, maxW);
        y += hTitle;
        ctext(cv, time, ttm, cx, y, maxW);
        y += hTime;
        if (hPlace > 0) {
            y += placeGap;
            ctext(cv, place, tpl, cx, y, maxW);
            y += hPlace;
        }
        if (hFaces > 0) {
            y += faceGap;
            faces(cv, f, cx, y, faceSz, true);
        }
        return bm;
    }

    static void draw(Context c, AppWidgetManager m, int id, int mode) {
        RemoteViews v = new RemoteViews(c.getPackageName(), mode == 0 ? R.layout.squad_widget : R.layout.squad_widget_m);
        Bundle o = m.getAppWidgetOptions(id);
        int wd = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), hd = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (wd < 60) wd = mode == 0 ? 110 : 250;
        if (hd < 60) hd = mode == 0 ? 110 : 130;
        JSONArray arr = new JSONArray();
        try { arr = new JSONArray(c.getSharedPreferences("squad_widget", Context.MODE_PRIVATE).getString("drops", "[]")); } catch (Exception e) { }
        long now = System.currentTimeMillis();
        java.util.ArrayList<JSONObject> L = new java.util.ArrayList<>();
        for (int i = 0; i < arr.length(); i++) { JSONObject d = arr.optJSONObject(i); if (d != null && d.optLong("ts") + 2 * 3600000L > now) L.add(d); }
        JSONObject f = L.isEmpty() ? null : L.get(0), g = L.size() > 1 ? L.get(1) : null;
        if (f != null) fetch(c, f.optString("ph"));
        boolean dark = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        Bitmap bm;
        try {
            bm = drawCard(c, wd, hd, f, now, mode == 0);
            v.setImageViewBitmap(R.id.bg, bm);
        } catch (Throwable e) { }
        v.setOnClickPendingIntent(R.id.root, open(c, f == null ? "/new" : "/d/" + f.optString("id"), id * 10));
        long ts = f == null ? 0 : f.optLong("ts");
        boolean live = f != null && ts <= now;
        m.updateAppWidget(id, v);
        // odliczanie "za X min" odświeżamy co kilka minut, gdy start jest blisko
        try {
            android.app.AlarmManager am = (android.app.AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
            Class<?> k = mode == 0 ? SquadWidgetProvider.class : SquadWidgetMedium.class;
            Intent i = new Intent(c, k);
            i.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, new int[]{id});
            PendingIntent pi = PendingIntent.getBroadcast(c, 900 + id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            if (am != null && f != null && !live && ts - now < 24 * 3600000L) am.set(android.app.AlarmManager.RTC, now + (ts - now < 3600000L ? 60000L : 10 * 60000L), pi);
            else if (am != null) am.cancel(pi);
        } catch (Exception e) { }
    }
}
