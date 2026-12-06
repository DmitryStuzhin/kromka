package ru.tokenapp.kromka;

import static org.junit.Assert.*;
import android.graphics.Bitmap;
import android.os.SystemClock;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class OfflineSmokeTest {
    private MainActivity activity;

    private String js(String source) throws Exception {
        CountDownLatch done = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> activity.getBridge().getWebView().evaluateJavascript(source, value -> { result.set(value); done.countDown(); }));
        assertTrue("WebView JavaScript timed out", done.await(10, TimeUnit.SECONDS));
        return result.get();
    }
    private void until(String condition) throws Exception {
        long end = SystemClock.elapsedRealtime() + 20000;
        while (SystemClock.elapsedRealtime() < end) {
            if ("true".equals(js("Boolean(" + condition + ")"))) return;
            SystemClock.sleep(100);
        }
        fail("Condition was not met: " + condition + "; page=" + js("document.body.innerText.slice(0,400)")
            + "; navigation=" + js("JSON.stringify({url:location.href,pending:sessionStorage.getItem('kromka:push-match'),live:window.isLiveData,layer:window.openMatch?.__detailedMatchLayer})"));
    }
    private void screenshot(String filename) throws Exception {
        // DOM assertions can finish before WebView submits the painted frame.
        SystemClock.sleep(500);
        InstrumentationRegistry.getInstrumentation().waitForIdleSync();
        Bitmap bitmap = InstrumentationRegistry.getInstrumentation().getUiAutomation().takeScreenshot();
        assertNotNull(bitmap);
        String output = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir", activity.getExternalFilesDir(null).getAbsolutePath());
        File directory = new File(output);
        assertTrue(directory.isDirectory() || directory.mkdirs());
        try (FileOutputStream out = new FileOutputStream(new File(directory, filename))) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }

    @Test public void preloadsCrestsAndKeepsLineupPortraitsAfterOfflineReload() throws Exception {
        CountDownLatch startData = new CountDownLatch(1);
        SimpleDateFormat date = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        date.setTimeZone(TimeZone.getTimeZone("Europe/Moscow"));
        String season = """
            {"provider":"Flashscore","fixtures":{"data":[{"id":"cachedmatch","homeTeamId":"zenit-test",
            "awayTeamId":"dynamo-test","homeTeam":{"id":"zenit-test","name":"Зенит","badge":"https://media.goal-api.com/badges/1_zenit.png"},
            "awayTeam":{"id":"dynamo-test","name":"Динамо Москва"},"kickoffUtc":"%sT12:00:00+03:00",
            "status":"FINISHED","homeScore":1,"awayScore":0,"matchRound":17}]},"standings":{"data":[
            {"team":{"id":"zenit-test","name":"Зенит","badge":"https://media.goal-api.com/badges/1_zenit.png"},"played":17,"points":30},
            {"team":{"id":"dynamo-test","name":"Динамо Москва"},"played":17,"points":26},
            {"team":{"id":"rubin-test","name":"Рубин","badge":"https://media.goal-api.com/badges/2_rubin.png"},"played":17,"points":25}]}}
            """.formatted(date.format(new Date()));
        String lineup = """
            {"provider":"GOAL API","data":{"home":{"formation":"4-4-2","startingLineups":[
            {"name":"Иван Петров","number":"10","id":"cached-player","type":"Forwards",
            "image":"/api/player-portraits/exampleplayer/abcd1234"}]},"away":{"startingLineups":[]}}}
            """;
        Bitmap sample = Bitmap.createBitmap(8, 8, Bitmap.Config.ARGB_8888);
        sample.eraseColor(0xff194abd);
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        assertTrue(sample.compress(Bitmap.CompressFormat.PNG, 100, png));
        sample.recycle();
        byte[] image = png.toByteArray();

        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(value -> {
                activity = value;
                activity.getBridge().setWebViewClient(new BridgeWebViewClient(activity.getBridge()) {
                    @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                        if (!"tokenapp.ru".equals(request.getUrl().getHost())) return super.shouldInterceptRequest(view, request);
                        return switch (request.getUrl().getPath()) {
                            case "/api/status" -> {
                                try { startData.await(5, TimeUnit.SECONDS); }
                                catch (InterruptedException interrupted) { Thread.currentThread().interrupt(); }
                                yield jsonResponse("{\"configured\":true,\"season\":\"2026\"}");
                            }
                            case "/api/rpl" -> jsonResponse(season);
                            case "/api/fixtures/cachedmatch/lineups" -> jsonResponse(lineup);
                            case "/api/club-crests/1_zenit.png", "/api/club-crests/2_rubin.png",
                                 "/api/player-portraits/exampleplayer/abcd1234" -> cachedTestResponse("image/png", image);
                            default -> jsonResponse("{}");
                        };
                    }
                });
            });
            until("document.readyState==='complete' && window.kromkaOfflineCache");
            js("localStorage.removeItem('kromka:offline-season'); window.kromkaOfflineCache.clear().then(()=>location.reload())");
            until("document.querySelector('.matchday-startup [aria-hidden=true]') !== null");
            screenshot("smoke-first-load.png");
            startData.countDown();
            until("document.querySelector('[data-match=cachedmatch] img[data-kromka-identity=zenit]')?.naturalWidth === 8");
            js("window.kromkaWarmupDone = false;" +
                "Promise.all([caches.open('kromka-offline-crests-v1').then(c=>c.match('https://tokenapp.ru/saved-media/rubin'))," +
                "caches.open('kromka-offline-portraits-v1').then(c=>c.match('https://tokenapp.ru/saved-media/cached-player'))])" +
                ".then(values=>window.kromkaWarmupDone=values.every(Boolean))");
            long deadline = SystemClock.elapsedRealtime() + 15_000;
            while (!"true".equals(js("window.kromkaWarmupDone")) && SystemClock.elapsedRealtime() < deadline) {
                SystemClock.sleep(150);
                js("Promise.all([caches.open('kromka-offline-crests-v1').then(c=>c.match('https://tokenapp.ru/saved-media/rubin'))," +
                    "caches.open('kromka-offline-portraits-v1').then(c=>c.match('https://tokenapp.ru/saved-media/cached-player'))])" +
                    ".then(values=>window.kromkaWarmupDone=values.every(Boolean))");
            }
            assertEquals("true", js("window.kromkaWarmupDone"));
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
                activity.getBridge().setWebViewClient(new BridgeWebViewClient(activity.getBridge()));
                activity.getBridge().getWebView().getSettings().setBlockNetworkLoads(true);
            });
            js("location.reload()");
            until("window.kromkaOffline && document.querySelector('[data-match=cachedmatch] img[data-kromka-identity=zenit]')?.naturalWidth === 8");
            js("document.querySelector('[data-match=cachedmatch]').click()");
            until("document.querySelector('[data-detail-anchor=matchLineupsSection]')");
            js("document.querySelector('[data-detail-anchor=matchLineupsSection]').click()");
            until("document.querySelector('#matchLineups .lineup-cache-note') && document.querySelector('#matchLineups img[data-kromka-identity=cached-player]')?.naturalWidth === 8");
            screenshot("smoke-offline-portrait.png");
            js("location.href='/storage.html'");
            until("document.querySelector('[data-storage-start=cache]') || document.querySelector('[data-storage-action=cache] [data-storage-start]')");
            js("document.querySelector('[data-storage-action=cache] [data-storage-start]').click();" +
                "document.querySelector('[data-storage-action=cache] [data-storage-delete]').click()");
            until("document.querySelector('[data-storage-status=cache]')?.innerText.includes('очищен') || " +
                "document.querySelector('[data-storage-action=cache] [data-storage-status]')?.innerText.includes('очищен')");
            js("caches.keys().then(keys=>window.kromkaCachesCleared=!keys.some(key=>key.startsWith('kromka-offline-')))");
            until("window.kromkaCachesCleared");
        } finally {
            startData.countDown();
        }
    }

    private static WebResourceResponse jsonResponse(String body) {
        return cachedTestResponse("application/json", body.getBytes(StandardCharsets.UTF_8));
    }

    private static WebResourceResponse cachedTestResponse(String type, byte[] bytes) {
        return new WebResourceResponse(type, null, 200, "OK",
            Map.of("Access-Control-Allow-Origin", "https://localhost", "Cache-Control", "no-store"),
            new ByteArrayInputStream(bytes));
    }

    @Test public void bundledAppOfflineCacheLegalPagesAndBack() throws Exception {
        try (ActivityScenario<MainActivity> scenario = ActivityScenario.launch(MainActivity.class)) {
            scenario.onActivity(value -> activity = value);
            until("window.kromkaNative && document.readyState==='complete' && typeof window.refreshGoalData==='function'");
            assertEquals("ru.tokenapp.kromka", activity.getPackageName());
            assertEquals("\"android\"", js("window.Capacitor.getPlatform()"));
            assertEquals("\"https://tokenapp.ru/healthz\"", js("window.kromkaApiUrl('/healthz')"));

            // Block network at the actual WebView boundary, preserving Capacitor's local asset handler.
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> activity.getBridge().getWebView().getSettings().setBlockNetworkLoads(true));
            js("localStorage.clear(); location.reload()");
            until("document.querySelector('.prototype-strip')?.innerText.includes('Демо')");
            screenshot("smoke-no-cache.png");

            // A deterministic synthetic season tests the persisted cache, without depending on sports providers.
            js("localStorage.setItem('temp-rpl:favorite-matches',JSON.stringify(['smoke1']));" +
               "localStorage.setItem('kromka:offline-season',JSON.stringify({savedAt:1800000000000,payload:{" +
               "fixtures:{data:[{id:'smoke1',homeTeamId:'zenit-test',awayTeamId:'dynamo-test',homeTeam:{id:'zenit-test',name:'Зенит'},awayTeam:{id:'dynamo-test',name:'Динамо Москва'},kickoffUtc:new Date(Date.now()+86400000).toISOString(),status:'SCHEDULED'}]}," +
               "standings:{data:[{team:{id:'zenit-test',name:'Зенит'},played:14,points:31,goalsFor:32,goalsAgainst:15},{team:{id:'dynamo-test',name:'Динамо Москва'},played:14,points:30,goalsFor:23,goalsAgainst:13}]},fetchedAt:'2027-01-15T08:00:00Z'}})); location.reload()");
            until("window.kromkaOffline && window.isLiveData && document.querySelector('.prototype-strip')?.innerText.includes('Сохранено')");
            assertEquals("true", js("JSON.parse(localStorage.getItem('temp-rpl:favorite-matches')).includes('smoke1')"));
            js("document.querySelector('.nav-item[data-tab=table]').click()");
            until("document.querySelector('#screen').innerText.includes('Зенит') && document.querySelector('#screen').innerText.includes('31')");
            screenshot("smoke-saved-table.png");
            assertEquals("false", js("window.kromkaOpenPushMatch('unknown-match')"));
            assertEquals("true", js("window.kromkaOpenPushMatch('smoke1')"));
            until("document.querySelector('#screen [data-detail-back]') !== null");
            androidx.test.espresso.Espresso.pressBack();
            until("document.querySelector('#screen [data-detail-back]') === null");
            InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> activity.startActivity(
                new android.content.Intent(activity, MainActivity.class).setAction(android.content.Intent.ACTION_VIEW)
                    .setData(android.net.Uri.parse("ru.tokenapp.kromka://match/smoke1"))
                    .addFlags(android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)));
            until("document.querySelector('#screen [data-detail-back]') !== null");
            androidx.test.espresso.Espresso.pressBack();

            js("location.href='/privacy.html'");
            until("document.querySelector('h1')?.innerText.toLowerCase().includes('конфиденциальност')");
            assertEquals("true", js("document.querySelector('a[href=\"/storage.html\"]') !== null"));
            screenshot("smoke-privacy.png");
            js("location.href='/storage.html#notifications'");
            until("document.querySelector('#push-state')?.innerText.includes('пока недоступны')");
            assertEquals("true", js("document.querySelector('#push-toggle').disabled"));
            screenshot("smoke-push-unavailable.png");
            androidx.test.espresso.Espresso.pressBack();
            until("location.pathname==='/' && document.querySelector('.nav-item[data-tab=today]')!==null");
        }
    }
}
