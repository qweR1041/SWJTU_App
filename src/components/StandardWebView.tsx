import {
  forwardRef,
  type ElementRef,
} from 'react';
import {
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  WebView,
  type WebViewProps,
} from 'react-native-webview';

export const mobileWebViewLayoutScript = `
(function () {
  if (window.__JIAODA_STANDARD_WEBVIEW_ACTIVE__) return;
  window.__JIAODA_STANDARD_WEBVIEW_ACTIVE__ = true;

  function applyLayout() {
    if (!document.head) return;

    var meta = document.querySelector('meta[name="viewport"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      'content',
      'width=device-width, initial-scale=1.0, minimum-scale=0.25, maximum-scale=5.0, user-scalable=yes, viewport-fit=cover'
    );

    var style = document.getElementById('jiaoda-standard-webview-layout');
    if (!style) {
      style = document.createElement('style');
      style.id = 'jiaoda-standard-webview-layout';
      style.textContent = [
        'html, body {',
        '  overflow-x: auto !important;',
        '  overflow-y: auto !important;',
        '  -webkit-overflow-scrolling: touch !important;',
        '  overscroll-behavior-x: auto !important;',
        '  overscroll-behavior-y: auto !important;',
        '}',
        'html, body, body * {',
        '  touch-action: auto !important;',
        '}',
        'input, textarea, select {',
        '  -webkit-user-select: text !important;',
        '  user-select: text !important;',
        '}',
        'img, video { max-width: 100%; height: auto; }'
      ].join('\\n');
      document.head.appendChild(style);
    }
  }

  function revealFocusedField() {
    var active = document.activeElement;
    if (!active || !/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
    window.setTimeout(function () {
      try {
        active.scrollIntoView({ block: 'center', inline: 'nearest' });
      } catch (_) {
        active.scrollIntoView(false);
      }
    }, 180);
  }

  applyLayout();
  document.addEventListener('DOMContentLoaded', applyLayout);
  window.addEventListener('load', applyLayout);
  window.addEventListener('pageshow', applyLayout);
  document.addEventListener('focusin', revealFocusedField);
  window.addEventListener('resize', revealFocusedField);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', revealFocusedField);
  }
})();
true;
`;

type Props = Omit<
  WebViewProps,
  | 'injectedJavaScript'
  | 'injectedJavaScriptBeforeContentLoaded'
  | 'injectedJavaScriptForMainFrameOnly'
  | 'injectedJavaScriptBeforeContentLoadedForMainFrameOnly'
  | 'scalesPageToFit'
  | 'setBuiltInZoomControls'
  | 'setDisplayZoomControls'
  | 'textZoom'
  | 'overScrollMode'
> & {
  injectedJavaScript?: string;
  injectedJavaScriptBeforeContentLoaded?: string;
  style?: StyleProp<ViewStyle>;
};

function mergeInjectedScript(script?: string) {
  return script ? `${mobileWebViewLayoutScript}\n${script}` : mobileWebViewLayoutScript;
}

export const StandardWebView = forwardRef<
  ElementRef<typeof WebView>,
  Props
>(function StandardWebView(
  {
    injectedJavaScript,
    injectedJavaScriptBeforeContentLoaded,
    style,
    ...props
  },
  ref,
) {
  return (
    <WebView
      {...props}
      ref={ref}
      injectedJavaScript={mergeInjectedScript(injectedJavaScript)}
      injectedJavaScriptBeforeContentLoaded={mergeInjectedScript(
        injectedJavaScriptBeforeContentLoaded,
      )}
      injectedJavaScriptForMainFrameOnly={false}
      injectedJavaScriptBeforeContentLoadedForMainFrameOnly={false}
      scalesPageToFit={false}
      setBuiltInZoomControls
      setDisplayZoomControls={false}
      textZoom={100}
      overScrollMode="content"
      nestedScrollEnabled
      directionalLockEnabled={false}
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
      style={[styles.webView, style]}
    />
  );
});

const styles = StyleSheet.create({
  webView: {
    flex: 1,
    minHeight: 0,
  },
});
