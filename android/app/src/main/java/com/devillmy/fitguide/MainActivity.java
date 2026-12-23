package com.devillmy.fitguide;

import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

/**
 * 让 Android 的返回键/侧滑手势去驱动 Web 里的历史栈，而不是直接退出 App。
 *
 * 为什么需要：Capacitor 6 的 BridgeActivity 不处理返回键，系统默认行为是
 * finish() 当前 Activity —— 用户在动作详情里按一下返回，整个 App 就没了。
 * 而这个 App 的「层栈」本来就是用 history.pushState 实现的（见 app/ui.js），
 * 只要把返回键转成「有没有上一页」，就能天然对上：
 *
 *   有上一页（webView.canGoBack()）→ 退一层，弹层/训练日页正常关闭
 *   已经在首屏                    → 交回系统，退出 App
 *
 * 注意不要用 webView.goBack() 的默认行为：那会触发整页重载，
 * 这里是 SPA 单页，靠 popstate 就够了，但 goBack 触发的正是 popstate，
 * 所以直接用 goBack 是对的。
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    // 首屏再按返回才真正退出
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });
    }
}
