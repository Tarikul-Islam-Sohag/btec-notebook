package bd.edu.btec.notebook;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

public class MainActivity extends Activity {
    private static final String APP_URL = "https://btec-notebook-844426524507.asia-east1.run.app/";
    private static final String KEY_BROWSER_LAUNCHED = "btec_browser_launched";

    private TwaLauncher twaLauncher;
    private boolean browserLaunched = false;
    private boolean returningFromBrowser = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (savedInstanceState != null) {
            browserLaunched = savedInstanceState.getBoolean(KEY_BROWSER_LAUNCHED, false);
        }

        // Clean, lightweight native screen (never freezes if user returns from browser)
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#FFFFFF"));
        layout.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("BTEC NOTEBOOK");
        title.setTextColor(Color.parseColor("#2563EB"));
        title.setTextSize(22f);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Academic Resource Hub · BUTEX");
        subtitle.setTextColor(Color.parseColor("#475569"));
        subtitle.setTextSize(14f);
        subtitle.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams subParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        subParams.topMargin = 12;
        subParams.bottomMargin = 48;
        layout.addView(subtitle, subParams);

        Button openBtn = new Button(this);
        openBtn.setText("Open BTEC NOTEBOOK");
        openBtn.setTextColor(Color.WHITE);
        openBtn.setBackgroundColor(Color.parseColor("#2563EB"));
        openBtn.setPadding(48, 24, 48, 24);
        openBtn.setOnClickListener(v -> launchUri(Uri.parse(APP_URL), false));
        layout.addView(openBtn);

        Button browserBtn = new Button(this);
        browserBtn.setText("Open in Chrome Browser");
        browserBtn.setTextColor(Color.parseColor("#2563EB"));
        browserBtn.setBackgroundColor(Color.parseColor("#DBEAFE"));
        browserBtn.setPadding(48, 20, 48, 20);
        LinearLayout.LayoutParams brParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        brParams.topMargin = 24;
        browserBtn.setOnClickListener(v -> openInExternalBrowser(Uri.parse(APP_URL)));
        layout.addView(browserBtn, brParams);

        setContentView(layout);

        if (!browserLaunched) {
            Uri uri = getIntent() != null && getIntent().getData() != null
                    ? getIntent().getData()
                    : Uri.parse(APP_URL);
            launchUri(uri, true);
        }
    }

    private void launchUri(Uri uri, boolean markLaunched) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme())) {
            uri = Uri.parse(APP_URL);
        }
        try {
            if (twaLauncher == null) {
                twaLauncher = new TwaLauncher(this);
            }
            TrustedWebActivityIntentBuilder builder = new TrustedWebActivityIntentBuilder(uri)
                    .setToolbarColor(Color.parseColor("#2563EB"))
                    .setNavigationBarColor(Color.parseColor("#FFFFFF"));

            if (markLaunched) {
                browserLaunched = true;
            }
            // Do NOT call finish() inside completionCallback — keep CustomTabsService bound cleanly
            twaLauncher.launch(
                    builder,
                    null,
                    null,
                    null,
                    TwaLauncher.CCT_FALLBACK_STRATEGY
            );
        } catch (Exception e) {
            openWithCustomTabOrBrowser(uri);
        }
    }

    private void openWithCustomTabOrBrowser(Uri uri) {
        try {
            CustomTabsIntent customTabsIntent = new CustomTabsIntent.Builder()
                    .setToolbarColor(Color.parseColor("#2563EB"))
                    .build();
            customTabsIntent.launchUrl(this, uri);
        } catch (Exception e) {
            openInExternalBrowser(uri);
        }
    }

    private void openInExternalBrowser(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (ActivityNotFoundException ignored) {
            // Keep screen interactive
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putBoolean(KEY_BROWSER_LAUNCHED, browserLaunched);
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (browserLaunched) {
            returningFromBrowser = true;
        }
    }

    @Override
    protected void onRestart() {
        super.onRestart();
        // When user presses Back from TWA/Chrome back to launcher activity, close cleanly
        if (returningFromBrowser) {
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        if (twaLauncher != null) {
            try {
                twaLauncher.destroy();
            } catch (Exception ignored) {
            }
            twaLauncher = null;
        }
        super.onDestroy();
    }
}
