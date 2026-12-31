package app.bluedeck;

import android.content.Intent;
import android.net.Uri;

import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsService;

import com.google.androidbrowserhelper.trusted.LauncherActivity;
import com.google.androidbrowserhelper.trusted.SessionStore;
import com.google.androidbrowserhelper.trusted.SharedPreferencesTokenStore;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * Opens BlueDeck in Chrome without the bars of a browser. Google calls it a Trusted Web Activity:
 * the login, photos, notifications and pages for later work as they do on the site.
 */
public final class AppActivity extends LauncherActivity {
    private static final String CHROME = "com.android.chrome";

    /** Chrome when it is there: every phone then behaves the same. */
    @Override
    protected TwaLauncher createTwaLauncher() {
        if (!isReady(CHROME)) return super.createTwaLauncher();
        return new TwaLauncher(
                this,
                CHROME,
                SessionStore.makeSessionId(getTaskId()),
                new SharedPreferencesTokenStore(this));
    }

    private boolean isReady(String browser) {
        Intent service = new Intent(CustomTabsService.ACTION_CUSTOM_TABS_CONNECTION)
                .addCategory(CustomTabsService.TRUSTED_WEB_ACTIVITY_CATEGORY)
                .setPackage(browser);
        return getPackageManager().resolveService(service, 0) != null;
    }

    /**
     * Google's own answer to a page that is missing is to crash the app. BlueDeck has pages for
     * that, also without a connection.
     */
    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback();
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri page = super.getLaunchingUrl();
        String trial = BuildConfig.DEBUG ? getIntent().getStringExtra("site") : null;
        if (trial == null) return page;
        // The trials run with a stand-in for the site on the same computer.
        Uri site = Uri.parse(trial);
        return page.buildUpon()
                .scheme(site.getScheme())
                .encodedAuthority(site.getEncodedAuthority())
                .build();
    }
}
