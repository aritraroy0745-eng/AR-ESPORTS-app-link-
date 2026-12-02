import fs from "fs";
import path from "path";

const mode = process.argv.includes("--post") ? "post" : "pre";
const root = process.cwd();

if (mode === "pre") {
  const wwwDir = path.join(root, "www");
  fs.rmSync(wwwDir, { recursive: true, force: true });
  fs.mkdirSync(wwwDir, { recursive: true });
  fs.copyFileSync(path.join(root, "index.html"), path.join(wwwDir, "index.html"));
  const publicDir = path.join(root, "public");
  if (fs.existsSync(publicDir)) {
    for (const entry of fs.readdirSync(publicDir)) {
      if (entry === "ar-esports-user-app.html") continue;
      const srcPath = path.join(publicDir, entry);
      if (entry === "assets") {
        const subEntries = fs.readdirSync(srcPath);
        for (const sub of subEntries) {
          if (sub === "aistudio") continue;
          fs.cpSync(path.join(srcPath, sub), path.join(wwwDir, "assets", sub), { recursive: true, force: true });
        }
        continue;
      }
      fs.cpSync(srcPath, path.join(wwwDir, entry), { recursive: true, force: true });
    }
  }
  console.log("Prepared www/ from index.html");
  process.exit(0);
}

const manifestPath = path.join(root, "android/app/src/main/AndroidManifest.xml");
let manifest = fs.readFileSync(manifestPath, "utf8");

if (!manifest.includes("android:usesCleartextTraffic")) {
  manifest = manifest.replace("<application", "<application\n        android:usesCleartextTraffic=\"true\"");
}
const extraPerms = [
  "<uses-permission android:name=\"android.permission.ACCESS_NETWORK_STATE\" />",
  "<uses-permission android:name=\"android.permission.VIBRATE\" />"
];
for (const perm of extraPerms) {
  const permName = perm.match(/name=\"([^\"]+)\"/)?.[1];
  if (permName && !manifest.includes(permName)) {
    manifest = manifest.replace("<application", `    ${perm}\n\n    <application`);
  }
}
if (!manifest.includes("<queries>")) {
  const queriesBlock = `    <queries>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="upi" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="tez" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="phonepe" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="paytmmp" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="whatsapp" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="tg" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="vnd.youtube" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>
        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="http" /></intent>
        <package android:name="com.google.android.apps.nbu.paisa.user" />
        <package android:name="com.phonepe.app" />
        <package android:name="net.one97.paytm" />
        <package android:name="in.org.npci.upiapp" />
        <package android:name="com.fampay.in" />
        <package android:name="com.whatsapp" />
        <package android:name="org.telegram.messenger" />
    </queries>`;
  manifest = manifest.replace("</manifest>", `${queriesBlock}\n</manifest>`);
}
fs.writeFileSync(manifestPath, manifest);

const mainActPath = path.join(root, "android/app/src/main/java/com/aresports/app/MainActivity.java");
const mainActCode = `package com.aresports.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private boolean isExternalSchemeOrHost(String url) {
        if (url == null || url.isEmpty()) return false;
        Uri uri = Uri.parse(url);
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
        if (!scheme.equals("http") && !scheme.equals("https") && !scheme.equals("file")
                && !scheme.equals("capacitor") && !scheme.equals("about") && !scheme.equals("data") && !scheme.equals("blob")) {
            return true;
        }
        String host = uri.getHost() != null ? uri.getHost().toLowerCase() : "";
        if (host.equals("localhost") || host.equals("127.0.0.1")) return false;
        return host.endsWith("wa.me") || host.endsWith("whatsapp.com")
                || host.endsWith("t.me") || host.endsWith("telegram.me") || host.endsWith("telegram.dog")
                || host.endsWith("youtube.com") || host.endsWith("youtu.be")
                || url.toLowerCase().contains(".apk");
    }

    private boolean launchExternalUrl(String url) {
        try {
            Intent intent;
            if (url.startsWith("intent://")) {
                intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                if (intent.getPackage() != null && getPackageManager().resolveActivity(intent, 0) == null) {
                    String fallback = intent.getStringExtra("browser_fallback_url");
                    if (fallback != null && !fallback.isEmpty()) {
                        return launchExternalUrl(fallback);
                    }
                }
            } else {
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
            return true;
        } catch (ActivityNotFoundException e) {
            runOnUiThread(() -> Toast.makeText(this, "No app installed to handle this action", Toast.LENGTH_SHORT).show());
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public class NativeJsBridge {
        @JavascriptInterface
        public void openExternalUrl(String url) {
            runOnUiThread(() -> launchExternalUrl(url));
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            WebSettings ws = wv.getSettings();
            ws.setJavaScriptEnabled(true);
            ws.setDomStorageEnabled(true);
            ws.setDatabaseEnabled(true);
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            wv.addJavascriptInterface(new NativeJsBridge(), "AndroidInterface");
            wv.setWebViewClient(new BridgeWebViewClient(this.bridge) {
                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    String url = request != null && request.getUrl() != null ? request.getUrl().toString() : "";
                    if (isExternalSchemeOrHost(url)) {
                        return launchExternalUrl(url);
                    }
                    return super.shouldOverrideUrlLoading(view, request);
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, String url) {
                    if (isExternalSchemeOrHost(url)) {
                        return launchExternalUrl(url);
                    }
                    return super.shouldOverrideUrlLoading(view, url);
                }
            });
        }
    }
}
`;
fs.writeFileSync(mainActPath, mainActCode);

const stylesPath = path.join(root, "android/app/src/main/res/values/styles.xml");
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, "utf8");
  if (!styles.includes("android:statusBarColor")) {
    styles = styles.replace(
      "</style>",
      `    <item name="android:statusBarColor">#090014</item>\n        <item name="android:navigationBarColor">#090014</item>\n    </style>`
    );
    fs.writeFileSync(stylesPath, styles);
  }
}

const gradlePath = path.join(root, "android/app/build.gradle");
if (fs.existsSync(gradlePath)) {
  let gradle = fs.readFileSync(gradlePath, "utf8");
  gradle = gradle.replace(/versionName\s+"[^"]+"/, "versionName \"2.1.0\"");
  fs.writeFileSync(gradlePath, gradle);
}

console.log("Patched AndroidManifest.xml, MainActivity.java, styles.xml, build.gradle");
