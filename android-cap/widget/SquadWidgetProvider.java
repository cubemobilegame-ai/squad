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
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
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

    static Bitmap drawSmall(Context c, int wdp, int hdp, JSONObject f, long now) {
        float[] uu = new float[1];
        Bitmap bm = canvasBmp(wdp, hdp, c.getResources().getDisplayMetrics().density, uu);
        float u = uu[0], w = bm.getWidth(), h = bm.getHeight();
        Canvas cv = new Canvas(bm);
        RectF all = new RectF(0, 0, w, h);
        float rad = 26 * u;
        int c1 = f == null ? 0xFF2A3F7A : col("#" + f.optString("c1", "").replace("#", ""), 0xFF2A3F7A), c2 = f == null ? 0xFF0B0B12 : col("#" + f.optString("c2", "").replace("#", ""), 0xFF0B0B12);
        Bitmap ph = f == null ? null : photo(c, f.optString("ph"));
        fillPhoto(cv, ph, all, rad, c1, c2);
        // gradient u dołu pod tekst
        cv.save();
        Path cp = new Path();
        cp.addRoundRect(all, rad, rad, Path.Direction.CW);
        cv.clipPath(cp);
        Paint gp = new Paint(Paint.ANTI_ALIAS_FLAG);
        gp.setShader(new LinearGradient(0, h * 0.38f, 0, h, 0x00000000, 0xE6000000, Shader.TileMode.CLAMP));
        cv.drawRect(all, gp);
        cv.restore();
        // plus w szklanym kółku (prawy-górny)
        float pr = 17 * u, pcx = w - 12 * u - pr, pcy = 12 * u + pr;
        Paint cp2 = new Paint(Paint.ANTI_ALIAS_FLAG);
        cp2.setColor(0x52000000);
        cv.drawCircle(pcx, pcy, pr, cp2);
        cp2.setStyle(Paint.Style.STROKE);
        cp2.setStrokeWidth(Math.max(1f, u));
        cp2.setColor(0x40FFFFFF);
        cv.drawCircle(pcx, pcy, pr - u / 2f, cp2);
        cp2.setColor(0xFFFFFFFF);
        cp2.setStrokeWidth(2f * u);
        cp2.setStrokeCap(Paint.Cap.ROUND);
        cv.drawLine(pcx - 6 * u, pcy, pcx + 6 * u, pcy, cp2);
        cv.drawLine(pcx, pcy - 6 * u, pcx, pcy + 6 * u, cp2);
        float pad = 14 * u;
        TextPaint tt = tp(0xFFFFFFFF, 16 * u, true), ts2 = tp(0xCCFFFFFF, 12 * u, false);
        String title, sub;
        if (f == null) {
            title = c.getString(R.string.w_none);
            sub = c.getString(R.string.w_none_hint);
        } else {
            long ts = f.optLong("ts");
            boolean live = ts <= now, soon = !live && ts - now < 24 * 3600000L;
            chip(cv, chipText(c, ts, now, live, soon), pad, 12 * u, u, 12, w - pad - 12 * u - 2 * pr - 8 * u);
            title = f.optString("t");
            String pl = f.optString("pl");
            sub = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(ts)) + (pl.isEmpty() ? "" : " · " + pl);
        }
        float aw = w - 2 * pad;
        Paint.FontMetrics f2 = ts2.getFontMetrics(), f1 = tt.getFontMetrics();
        float baseSub = h - pad - f2.descent;
        cv.drawText(fit(sub, ts2, aw), pad, baseSub, ts2);
        float baseT = baseSub + f2.ascent - 3 * u - f1.descent;
        cv.drawText(fit(title, tt, aw), pad, baseT, tt);
        return bm;
    }

    static Bitmap drawMedium(Context c, int wdp, int hdp, JSONObject f, JSONObject g, long now, boolean dark) {
        float[] uu = new float[1];
        Bitmap bm = canvasBmp(wdp, hdp, c.getResources().getDisplayMetrics().density, uu);
        float u = uu[0], w = bm.getWidth(), h = bm.getHeight();
        Canvas cv = new Canvas(bm);
        RectF all = new RectF(0, 0, w, h);
        float rad = 26 * u;
        // szklane tło (półprzezroczysty tint; system nie pozwala na prawdziwy blur tapety)
        Paint bp = new Paint(Paint.ANTI_ALIAS_FLAG);
        bp.setShader(new LinearGradient(0, 0, w, h, dark ? 0xCC1E2028 : 0xE0FFFFFF, dark ? 0xCC0E0F14 : 0xCCF0F1F6, Shader.TileMode.CLAMP));
        cv.drawRoundRect(all, rad, rad, bp);
        Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
        rim.setStyle(Paint.Style.STROKE);
        rim.setStrokeWidth(Math.max(1f, 1.2f * u));
        rim.setColor(dark ? 0x30FFFFFF : 0x80FFFFFF);
        float hh = rim.getStrokeWidth() / 2f;
        cv.drawRoundRect(new RectF(hh, hh, w - hh, h - hh), rad, rad, rim);
        int fg = dark ? 0xFFFFFFFF : 0xFF111114, fg2 = dark ? 0xB3FFFFFF : 0xB3111114, sep = dark ? 0x66FFFFFF : 0x42000000;
        float m = 14 * u, tw = 112 * u, tr = 14 * u;
        RectF tile = new RectF(m, m, m + tw, h - m);
        int c1 = f == null ? 0xFF2A3F7A : col("#" + f.optString("c1", "").replace("#", ""), 0xFF2A3F7A), c2 = f == null ? 0xFF0B0B12 : col("#" + f.optString("c2", "").replace("#", ""), 0xFF0B0B12);
        fillPhoto(cv, f == null ? null : photo(c, f.optString("ph")), tile, tr, c1, c2);
        float x0 = tile.right + m, aw = w - x0 - m;
        TextPaint tl = tp(fg2, 11 * u, true), tbig = tp(fg, 32 * u, true), tt = tp(fg, 15 * u, true), ts = tp(fg2, 12 * u, false);
        String label = c.getString(R.string.w_next), big, title, sub = "";
        long t0 = 0;
        boolean live = false;
        if (f == null) {
            big = "+";
            title = c.getString(R.string.w_none);
            sub = c.getString(R.string.w_none_hint);
        } else {
            t0 = f.optLong("ts");
            live = t0 <= now;
            boolean soon = !live && t0 - now < 24 * 3600000L;
            chip(cv, chipText(c, t0, now, live, soon), tile.left + 8 * u, tile.top + 8 * u, u, 11, tw - 16 * u);
            big = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date(t0));
            title = f.optString("t");
            String pl = f.optString("pl");
            int n = f.optInt("n", 0);
            sub = pl + (n > 0 ? (pl.isEmpty() ? "" : " · ") + n + " " + c.getString(R.string.w_going) : "");
        }
        // wysokości bloków
        Paint.FontMetrics fl = tl.getFontMetrics(), fb = tbig.getFontMetrics(), ft = tt.getFontMetrics(), fs = ts.getFontMetrics();
        float hl = fl.descent - fl.ascent, hb = fb.descent - fb.ascent, htt = ft.descent - ft.ascent, hs = fs.descent - fs.ascent;
        boolean hasNext = g != null;
        float gap = 2 * u, rowH = 30 * u, sepGap = 9 * u;
        float total = hl + gap + hb + gap + htt + (sub.isEmpty() ? 0 : hs) + (hasNext ? sepGap + u + sepGap + rowH : 0);
        float y = (h - total) / 2f;
        cv.drawText(fit(label, tl, aw), x0, y - fl.ascent, tl);
        y += hl + gap;
        cv.drawText(fit(big, tbig, aw), x0, y - fb.ascent, tbig);
        y += hb + gap;
        cv.drawText(fit(title, tt, aw), x0, y - ft.ascent, tt);
        y += htt;
        if (!sub.isEmpty()) {
            cv.drawText(fit(sub, ts, aw), x0, y - fs.ascent, ts);
            y += hs;
        }
        if (hasNext) {
            y += sepGap;
            Paint sp = new Paint();
            sp.setColor(sep);
            cv.drawRect(x0, y, x0 + aw, y + Math.max(1f, u), sp);
            y += u + sepGap;
            float th = rowH;
            RectF thr = new RectF(x0, y, x0 + th, y + th);
            int g1 = col("#" + g.optString("c1", "").replace("#", ""), 0xFF2A3F7A), g2 = col("#" + g.optString("c2", "").replace("#", ""), 0xFF0B0B12);
            fillPhoto(cv, photo(c, g.optString("ph")), thr, 8 * u, g1, g2);
            TextPaint gt = tp(fg, 12 * u, true), gs = tp(fg2, 11 * u, false);
            float tx = thr.right + 8 * u, gw = x0 + aw - tx;
            Paint.FontMetrics fg1 = gt.getFontMetrics(), fg3 = gs.getFontMetrics();
            float bh = (fg1.descent - fg1.ascent) + (fg3.descent - fg3.ascent), by = thr.centerY() - bh / 2f;
            cv.drawText(fit(g.optString("t"), gt, gw), tx, by - fg1.ascent, gt);
            cv.drawText(fit(day(c, g.optLong("ts")), gs, gw), tx, by + (fg1.descent - fg1.ascent) - fg3.ascent, gs);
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
        if (mode == 1 && g != null) fetch(c, g.optString("ph"));
        boolean dark = (c.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        Bitmap bm;
        try {
            bm = mode == 0 ? drawSmall(c, wd, hd, f, now) : drawMedium(c, wd, hd, f, g, now, dark);
            v.setImageViewBitmap(R.id.bg, bm);
        } catch (Throwable e) { }
        v.setOnClickPendingIntent(R.id.root, open(c, f == null ? "/new" : "/d/" + f.optString("id"), id * 10));
        if (mode == 0) v.setOnClickPendingIntent(R.id.btnNew, open(c, "/new", id * 10 + 7));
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
